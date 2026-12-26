import { endpointName, type Endpoint, type SymbolNode } from '../model'
import { joinPath } from '../routes'
import {
  asNode,
  chain,
  label,
  literal,
  location,
  members,
  qualify,
  shortName,
  type PHP,
  type Unit,
} from './ast'
import type { ClassMap } from './classes'
import { linkBody } from './links'

const verbs = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head']
const actions = [
  ['GET', 'index', ''],
  ['GET', 'create', 'create'],
  ['POST', 'store', ''],
  ['GET', 'show', '{}'],
  ['GET', 'edit', '{}/edit'],
  ['PUT', 'update', '{}'],
  ['PATCH', 'update', '{}'],
  ['DELETE', 'destroy', '{}'],
]
const entries = (array?: PHP) => (array?.items ?? []).map((item) => asNode(item.value))
const classRef = (node?: PHP) =>
  node?.kind === 'staticlookup' && label(node.offset) === 'class' ? label(node.what) : literal(node)

function action(node?: PHP, groupController?: string): [string, string] {
  if (node?.kind === 'array') {
    const [ref, handler] = entries(node)
    return [classRef(ref), literal(handler)]
  }
  const name = classRef(node)
  if (name.includes('@')) {
    const [controller, handler] = name.split('@')
    return [controller, handler]
  }
  return groupController ? [groupController, name] : [name, '__invoke']
}

export function linkRoutes(classes: ClassMap, unit: Unit) {
  const { file } = unit
  const index = classes.index
  function register(
    method: string,
    url: string,
    source: PHP,
    controller: string,
    handler: string,
    closure?: PHP,
  ) {
    const at = location(file, source)
    const name = endpointName(method, url)
    const route = index.add<Endpoint>({
      id: 'route:' + name + ':' + file + ':' + at.line,
      kind: 'route',
      name,
      method,
      url,
      ...at,
    })
    let target: SymbolNode | undefined
    if (closure) {
      target = index.add({
        id: route.id + ':handler',
        name: 'Route closure',
        kind: 'function',
        ...location(file, closure),
      })
      linkBody(classes, unit, closure, target)
    } else if (controller && handler) {
      const info =
        classes.resolve(unit, controller) ??
        classes.classes.get('App\\Http\\Controllers\\' + controller)
      target = info?.methods.get(handler)?.symbol
    }
    if (!target) {
      index.warn(file, 'Handler unresolved for ' + name, at.line)
      return
    }
    route.detail = target.name
    route.fields = target.fields
    route.unknown = target.unknown
    index.edge(route, target, 'handles', at)
  }

  function visit(statements: PHP[], prefix: string, groupController?: string) {
    for (const statement of statements) {
      if (statement.kind !== 'expressionstatement') continue
      const calls = chain(statement.expression)
      if (!calls.length || shortName(qualify(unit, label(calls[0].target))) !== 'Route') continue
      let base = prefix
      let owner = groupController
      for (const invocation of calls) {
        const name = invocation.method.toLowerCase()
        const { args, source } = invocation
        const [first, second] = args
        if (name === 'prefix') {
          if (first?.kind !== 'string') {
            index.warn(file, 'Dynamic route prefix', source.loc?.start.line)
            break
          }
          base = joinPath(base, literal(first))
        } else if (name === 'controller') owner = classRef(first)
        else if (name === 'group') {
          if (first?.kind === 'array') {
            const key = first.items?.find((item) => literal(item.key) === 'prefix')
            if (key) base = joinPath(base, literal(asNode(key.value)))
          }
          const group = args.at(-1)
          if (group?.kind === 'closure') visit(members(group), base, owner)
          break
        } else if (name === 'apiresource' || name === 'resource') {
          const path = literal(first)
          if (!path || path.includes('.')) {
            index.warn(file, 'Dynamic or nested resource route', source.loc?.start.line)
            break
          }
          const last = path.split('/').at(-1)!
          const param = last.replace(/ies$/, 'y').replace(/s$/, '').replaceAll('-', '_')
          const filter = calls.find((c) => c.method === 'only' || c.method === 'except')
          const names = (
            filter?.args[0]?.kind === 'array' ? entries(filter.args[0]) : (filter?.args ?? [])
          ).map(literal)
          for (const [verb, handler, fragment] of actions) {
            if (name === 'apiresource' && ['create', 'edit'].includes(handler)) continue
            if (filter && (filter.method === 'only') !== names.includes(handler)) continue
            const url = joinPath(joinPath(base, path), fragment.replace('{}', '{' + param + '}'))
            register(verb, url, source, classRef(second), handler)
          }
          break
        } else if (verbs.includes(name) || name === 'match' || name === 'any') {
          const [path, callback] = name === 'match' ? args.slice(1) : args
          if (path?.kind !== 'string') {
            index.warn(file, 'Dynamic route path', source.loc?.start.line)
            break
          }
          const methods =
            name === 'match' ? entries(first).map(literal) : name === 'any' ? verbs : [name]
          const url = joinPath(base, literal(path))
          const [controller, handler] = action(callback, owner)
          for (const verb of methods) {
            register(
              verb.toUpperCase(),
              url,
              source,
              controller,
              handler,
              callback?.kind === 'closure' ? callback : undefined,
            )
          }
          break
        }
      }
    }
  }
  visit(unit.body, /(^|\/)routes\/api\.php$/.test(file) ? '/api' : '')
}
