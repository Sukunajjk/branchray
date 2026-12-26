export const kinds = {
  component: 'Component',
  function: 'Function',
  route: 'Route',
  controller: 'Controller',
  request: 'Request',
  resource: 'Resource',
  service: 'Service',
  model: 'Model',
  table: 'Table',
  class: 'Class',
  module: 'Module',
  method: 'Method',
} as const

export type Kind = keyof typeof kinds
export type Location = { file: string; line: number }
export type Definition = Location & { end: number }
export interface SymbolNode extends Definition {
  id: string
  kind: Kind
  name: string
  detail?: string
  /** Paths in the serialized JSON response. Absent for unknown shapes. */
  fields?: Field[]
  /** Subtrees with dynamic values whose children cannot be checked. */
  unknown?: string[]
}
export interface Field extends Location {
  path: string
}
export interface Endpoint extends SymbolNode {
  kind: 'route'
  method: string
  url: string
}
export type Relation =
  | 'calls'
  | 'renders'
  | 'imports'
  | 'requests'
  | 'handles'
  | 'validates'
  | 'returns'
  | 'uses'
  | 'reads'
  | 'writes'
  | 'maps to'
  | 'extends'
export interface Connection extends Location {
  from: string
  to: string
  relation: Relation
  /** If an edge needs a convention, this explains how it was matched. */
  inferred?: string
}
export interface FieldRead extends Field {
  consumer: string
  route: string
}
export interface HttpCall extends Location {
  method: string
  url: string
  caller: string
  route?: string
}
export interface Diagnostic {
  file: string
  line?: number
  reason: string
}
export interface Source {
  path: string
  text: string
}
export interface Snapshot {
  name: string
  ref: string
  files: Source[]
  skipped?: Diagnostic[]
}
export interface Project {
  head: Snapshot
  base?: Snapshot
}
export interface CodeGraph {
  nodes: Map<string, SymbolNode>
  routes: Endpoint[]
  edges: Connection[]
  calls: HttpCall[]
  reads: FieldRead[]
  diagnostics: Diagnostic[]
}

export interface Finding {
  kind: 'field' | 'endpoint'
  endpoint: string
  path?: string
  /** Producer location in the base version. */
  before: Location
  /** New producer, if it is still defined. */
  after?: Location
  /** Retained read or request sites in the head version. */
  uses: (Location & { consumer: string })[]
}

export interface Review {
  graph: CodeGraph
  findings: Finding[]
  filesChanged: string[]
  baseDiagnostics: Diagnostic[]
  fieldsChecked: number
  routesChecked: number
}

export function fileName(path: string) {
  return path.split('/').at(-1) ?? path
}

export function directory(path: string) {
  return path.split('/').slice(0, -1).join('/')
}

export function endpointName(method: string, url: string) {
  return method + ' ' + url
}

export function isRoute(node: SymbolNode): node is Endpoint {
  return node.kind === 'route'
}

export class Index {
  readonly graph: CodeGraph = {
    nodes: new Map(),
    routes: [],
    edges: [],
    calls: [],
    reads: [],
    diagnostics: [],
  }
  private connections = new Set<string>()
  private sites = new Set<string>()
  private issues = new Set<string>()

  add<T extends SymbolNode>(node: T): T {
    this.graph.nodes.set(node.id, node)
    if (isRoute(node)) this.graph.routes.push(node)
    return node
  }

  edge(from: SymbolNode, to: SymbolNode, relation: Relation, at: Location, inferred?: string) {
    const key = JSON.stringify([from.id, to.id, relation, at.file, at.line])
    if (this.connections.has(key) || from.id === to.id) return
    this.connections.add(key)
    this.graph.edges.push({
      from: from.id,
      to: to.id,
      relation,
      file: at.file,
      line: at.line,
      inferred,
    })
  }

  read(read: FieldRead) {
    const key = JSON.stringify([read.consumer, read.route, read.line, read.path])
    if (!this.sites.has(key)) {
      this.sites.add(key)
      this.graph.reads.push(read)
    }
  }

  warn(file: string, reason: string, line?: number) {
    const key = JSON.stringify([file, reason, line])
    if (this.issues.has(key)) return
    this.issues.add(key)
    this.graph.diagnostics.push({ file, reason, line })
  }
}
