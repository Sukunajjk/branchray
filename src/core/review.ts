import {
  Index,
  type CodeGraph,
  type Endpoint,
  type Finding,
  type Project,
  type Review,
  type Snapshot,
} from './model'
import { indexJS } from './js'
import { indexPHP } from './php'
import { matchRoute, routeKey } from './routes'
import { diffLines } from 'diff'

export function analyze(snapshot: Snapshot): CodeGraph {
  const index = new Index()
  index.graph.diagnostics.push(...(snapshot.skipped ?? []))
  indexPHP(index, snapshot.files)
  indexJS(index, snapshot.files)
  return index.graph
}

function changed(base: Snapshot, head: Snapshot) {
  const files = new Map(base.files.map((file) => [file.path, file.text]))
  const paths = new Set<string>()
  for (const file of head.files) {
    if (files.get(file.path) !== file.text) paths.add(file.path)
    files.delete(file.path)
  }
  return [...paths, ...files.keys()].sort()
}

function groupRoutes(routes: Endpoint[]) {
  const map = new Map<string, Endpoint[]>()
  for (const route of routes) {
    const group = map.get(routeKey(route)) ?? []
    group.push(route)
    map.set(routeKey(route), group)
  }
  return map
}

function removedFields(before: Endpoint, after: Endpoint) {
  const known = new Set(after.fields?.map((field) => field.path))
  const gone = new Set<string>()
  return (before.fields ?? []).filter((field) => {
    if (known.has(field.path) || gone.has(field.path)) return false
    if (after.unknown?.some((key) => field.path.startsWith(key + '.'))) return false
    if ([...gone].some((key) => field.path.startsWith(key + '.'))) return false
    gone.add(field.path)
    return true
  })
}

// Only pair source lines that were replaced in the same diff hunk. Adjacent
// surviving fields are not additions, even if they moved onto the old line.
function replacements(base: Snapshot, head: Snapshot) {
  const cache = new Map<string, Map<number, number>>()
  return (file: string, line: number) => {
    let lines = cache.get(file)
    if (lines) return lines.get(line)
    lines = new Map()
    cache.set(file, lines)
    const previous = base.files.find((f) => f.path === file)
    const current = head.files.find((f) => f.path === file)
    if (!previous || !current) return
    const chunks = diffLines(previous.text, current.text, { maxEditLength: 1600, timeout: 250 })
    if (!chunks) return
    let old = 1
    let next = 1
    for (const [index, chunk] of chunks.entries()) {
      const added = chunks[index + 1]
      if (chunk.removed && added?.added && chunk.count === added.count) {
        for (let i = 0; i < chunk.count; i++) lines.set(old + i, next + i)
      }
      if (!chunk.added) old += chunk.count
      if (!chunk.removed) next += chunk.count
    }
    return lines.get(line)
  }
}

function compareFields(
  result: Review,
  before: Endpoint,
  after: Endpoint,
  replacement: ReturnType<typeof replacements>,
) {
  const { graph, findings } = result
  if (!before.fields || !after.fields) return
  result.fieldsChecked += before.fields.length
  for (const field of removedFields(before, after)) {
    const uses = graph.reads.filter((read) => read.route === after.id && read.path === field.path)
    if (!uses.length) continue
    const line = replacement(field.file, field.line)
    const changed = line && after.fields.some((f) => f.file === field.file && f.line === line)
    findings.push({
      kind: 'field',
      endpoint: after.id,
      path: field.path,
      before: { file: field.file, line: field.line },
      after: changed ? { file: field.file, line } : undefined,
      uses: uses.map(({ consumer, file, line }) => ({ consumer, file, line })),
    })
  }
}

export function review({ base, head }: Project): Review {
  const graph = analyze(head)
  const result: Review = {
    graph,
    findings: [],
    filesChanged: [],
    baseDiagnostics: [],
    fieldsChecked: 0,
    routesChecked: 0,
  }
  if (!base) return result
  const previous = analyze(base)
  result.baseDiagnostics = previous.diagnostics
  result.filesChanged = changed(base, head)
  const replacement = replacements(base, head)
  const current = groupRoutes(graph.routes)
  for (const [key, oldRoutes] of groupRoutes(previous.routes)) {
    const candidates = current.get(key) ?? []
    if (oldRoutes.length !== 1 || candidates.length > 1) continue
    const before = oldRoutes[0]
    result.routesChecked++
    if (candidates.length) compareFields(result, before, candidates[0], replacement)
    else if (!graph.diagnostics.some((d) => d.file === before.file)) {
      const uses = graph.calls
        .filter(
          (request) =>
            !request.route &&
            matchRoute(previous.routes, request.method, request.url)?.id === before.id,
        )
        .map(({ caller, file, line }) => ({ consumer: caller, file, line }))
      if (uses.length) {
        const finding: Finding = {
          kind: 'endpoint',
          endpoint: before.name,
          before: { file: before.file, line: before.line },
          uses,
        }
        result.findings.push(finding)
      }
    }
  }
  return result
}
