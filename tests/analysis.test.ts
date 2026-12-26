import test from 'node:test'
import assert from 'node:assert/strict'
import { fromDirectory } from '../src/cli/snapshots'
import type { Snapshot } from '../src/core/model'
import { analyze, review } from '../src/core/review'
import { matchRoute } from '../src/core/routes'
import { adjacent, defaults, layout } from '../src/graph/layout'
import { first } from '../src/ui/navigation'

function snapshot(files: Record<string, string>): Snapshot {
  return {
    name: 'fixture',
    ref: 'HEAD',
    files: Object.entries(files).map(([path, text]) => ({ path, text })),
  }
}

const meridian = fromDirectory('examples/meridian')

test('Meridian links the React callers, API client, Laravel handler, service, model and schema', () => {
  const base = {
    ...meridian,
    files: meridian.files.map((file) => ({
      ...file,
      text: file.text.replace(
        "'reference' => $order->reference",
        "'order_number' => $order->reference",
      ),
    })),
  }
  const result = review({ base, head: meridian })
  const { graph, findings } = result
  assert.equal(graph.nodes.size, 63)
  assert.equal(graph.routes.length, 12)
  assert.equal(graph.edges.length, 52)
  assert.deepEqual(graph.diagnostics, [])
  assert.equal(result.routesChecked, 12)
  assert.equal(result.fieldsChecked, 29)
  assert.equal(findings.length, 1)
  const [issue] = findings
  assert.equal(issue.path, 'order_number')
  assert.equal(issue.after?.line, 28)
  assert.deepEqual(
    issue.uses.map((u) => [graph.nodes.get(u.consumer)?.name, u.line]),
    [
      ['CheckoutForm', 11],
      ['QuickBuyButton', 8],
    ],
  )
  const start = first(result)
  assert.equal(graph.nodes.get(start.selected)?.name, 'OrderController.store')
  assert.equal(start.root, issue.endpoint)
  for (const bounds of [
    { width: 700, height: 766 },
    { width: 390, height: 696 },
  ]) {
    const diagram = layout(graph, start.root, defaults, adjacent(graph), bounds)
    assert.equal(diagram.nodes.length, 9)
    assert.equal(diagram.links.length, 8)
    assert.ok(diagram.width <= bounds.width)
    assert.ok(diagram.height <= bounds.height)
    assert.ok(diagram.links.some((link) => link.edge.relation === 'maps to' && link.edge.inferred))
    for (const tile of diagram.nodes) {
      assert.ok(tile.x >= tile.w / 2 && tile.y >= tile.h / 2)
      assert.ok(tile.x + tile.w / 2 <= diagram.width && tile.y + tile.h / 2 <= diagram.height)
      assert.ok(
        !diagram.nodes.some(
          (other) =>
            other !== tile &&
            Math.abs(other.x - tile.x) < (other.w + tile.w) / 2 &&
            Math.abs(other.y - tile.y) < (other.h + tile.h) / 2,
        ),
      )
    }
  }
  const outgoing = layout(
    graph,
    start.root,
    { depth: 1, direction: 'outgoing', inferred: false },
    adjacent(graph),
    { width: 600, height: 600 },
  )
  assert.deepEqual(
    outgoing.nodes.map((n) => n.symbol.name),
    ['POST /api/orders', 'OrderController.store'],
  )
})

test('matching prefers literals, excludes external URLs, handles query strings, optional parameters and ties', () => {
  const { routes } = analyze(
    snapshot({
      'routes/api.php': `<?php
    Route::get('orders/{id}', function(){});
    Route::get('orders/me', function(){});
    Route::get('tags/{slug?}', function(){});
    Route::get('mixed/{key}', function(){});
    Route::get('mixed/{id}', function(){});`,
    }),
  )
  const lookup = (url: string) => matchRoute(routes, 'GET', url)?.url
  assert.equal(lookup('/api/orders/me?tab=2'), '/api/orders/me')
  assert.equal(lookup('/api/orders/{}/'), '/api/orders/{id}')
  assert.equal(lookup('/api/tags'), '/api/tags/{slug?}')
  assert.equal(lookup('/api/mixed/5'), undefined)
  assert.equal(lookup('https://example.org/api/tags'), undefined)
  assert.equal(lookup('//example.org/api/tags'), undefined)
  assert.equal(matchRoute(routes, 'POST', '/api/tags'), undefined)
})

test('prefixed resources, filters and aliases resolve imported controllers', () => {
  const { routes, diagnostics } = analyze(
    snapshot({
      'routes/api.php': `<?php
      use App\\Http\\Controllers\\ItemController as Items;
      Route::prefix('v1')->group(function(){
        Route::apiResource('items', Items::class)->only(['index','show']);
      });`,
      'app/Http/Controllers/ItemController.php': `<?php namespace App\\Http\\Controllers;
      class ItemController {
        public function index(){ return response()->json(['items'=>[]]); }
        public function show(){ return ['id'=>1]; }
      }`,
    }),
  )
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(
    routes.map((r) => r.name),
    ['GET /api/v1/items', 'GET /api/v1/items/{item}'],
  )
  assert.equal(routes[1].detail, 'ItemController.show')
  assert.equal(routes[1].fields?.[0].path, 'id')
})

const route = (body: string) => '<?php Route::get("item", function(){ ' + body + ' });'
const client =
  'export async function load(){ const res=await fetch("/api/item"); const obj=await res.json(); return obj.user?.name }'
const version = (body: string, source = client) =>
  snapshot({ 'routes/api.php': route(body), 'src/load.ts': source })
const original = version("return ['user'=>['name'=>'A', 'id'=>2]];")

test('nested removals report live reads and handle dynamic shapes conservatively', () => {
  const compare = (body: string, source?: string) =>
    review({ base: original, head: version(body, source) }).findings.map((f) => f.path)
  assert.deepEqual(compare("return ['user'=>['id'=>2]];"), ['user.name'])
  assert.deepEqual(compare("return ['id'=>2];"), ['user'])
  assert.deepEqual(compare("return ['user'=>$obj];"), [])
  assert.deepEqual(compare("if ($x) return []; return ['id'=>2];"), [])
  assert.deepEqual(compare("return ['id'=>2];", client.replace('user?.name', 'id')), [])
  assert.deepEqual(review({ base: original, head: original }).findings, [])
})

test('deleting a line does not show an adjacent unchanged field as added', () => {
  const base = version("return [\n'user'=>['name'=>'A'],\n'id'=>2,\n];")
  const head = version("return [\n'id'=>2,\n];")
  const [issue] = review({ base, head }).findings
  assert.equal(issue.path, 'user')
  assert.equal(issue.before.line, 2)
  assert.equal(issue.after, undefined)
})

test('only retained requests to uniquely removed endpoints are flagged', () => {
  const result = review({ base: original, head: snapshot({ 'src/load.ts': client }) })
  assert.equal(result.findings[0].endpoint, 'GET /api/item')
  assert.equal(result.findings[0].kind, 'endpoint')
  assert.equal(result.findings[0].uses[0].file, 'src/load.ts')
  assert.equal(first(result).selected, result.findings[0].uses[0].consumer)
  assert.deepEqual(result.filesChanged, ['routes/api.php'])
  const broken = review({ base: original, head: version('return [;') })
  assert.ok(broken.graph.diagnostics.length)
  assert.deepEqual(broken.findings, [])
})

test('tracks a configured Axios client through a re-export and JSX props', () => {
  const graph = analyze(
    snapshot({
      'routes/api.php': route("return ['title'=>'Hi'];"),
      'src/api/client.ts': "import axios from 'axios'; export const api=axios.create({baseURL:'/api'})",
      'src/api/get.ts':
        "import { api } from './client'; export async function get(){const {data}=await api.get('/item'); return data}",
      'src/api/index.ts': "export { get as load } from './get'",
      'src/Show.tsx': `import {load} from '@/api'
      function Title({item}){ return <h1>{item.title}</h1> }
      export async function Show(){ const item=await load(); return <Title item={item}/> }`,
    }),
  )
  assert.deepEqual(graph.diagnostics, [])
  assert.equal(graph.reads[0].path, 'title')
  assert.equal(graph.nodes.get(graph.reads[0].consumer)?.name, 'Title')
  assert.ok(graph.edges.some((edge) => edge.relation === 'renders'))
})

test('separates named Axios helpers from clients and resolves resources/scripts aliases', () => {
  const graph = analyze(
    snapshot({
      'routes/api.php': route("return ['id'=>1];"),
      'resources/scripts/api.ts': `import client, { isAxiosError as axios } from 'axios'
        export const api = client.create({baseURL:'/api'})
        export function check(error) { return axios(error) }`,
      'resources/scripts/components/Item.tsx': `import { api } from '@/api'
        import * as http from 'axios'
        import { isAxiosError } from 'axios'
        export function load(error) {
          if (isAxiosError(error)) return http.get('/api/item')
          return api.get('/item')
        }`,
    }),
  )
  assert.deepEqual(graph.diagnostics, [])
  assert.deepEqual(
    graph.calls.map((call) => call.route),
    [graph.routes[0].id, graph.routes[0].id],
  )
})

test('handles callback chains, state and array item reads', () => {
  const head = version(
    "return ['name'=>'A'];",
    `export function List(){
    const [rows,setRows]=useState([])
    fetch('/api/item').then(r=>r.json()).then(items=>setRows(items))
    return rows.map(row=>row.name)
  }`,
  )
  assert.deepEqual(
    analyze(head).reads.map((r) => r.path),
    ['name'],
  )
})

test('skips invalid syntax with file diagnostics and keeps other symbols', () => {
  const graph = analyze(
    snapshot({
      'bad.ts': 'function {',
      'bad.php': '<?php class {',
      'good.js': 'export function ok() {}',
    }),
  )
  assert.deepEqual(graph.diagnostics.map((d) => d.file).sort(), ['bad.php', 'bad.ts'])
  assert.ok(graph.nodes.has('js:good.js#ok'))
})
