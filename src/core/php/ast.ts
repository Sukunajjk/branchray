import { Engine } from 'php-parser'
import type { Source, Definition } from '../model'

// A narrow structural view of the php-parser AST. Property names in the
// published declarations vary for identifiers, strings and named arguments.
export interface PHP {
  kind: string
  loc?: { start: { line: number }; end: { line: number } }
  name?: string | PHP
  type?: string | PHP
  value?: string | number | PHP
  alias?: PHP
  what?: PHP
  offset?: PHP
  key?: PHP
  expr?: PHP
  extends?: PHP
  body?: PHP | PHP[]
  children?: PHP[]
  arguments?: PHP[]
  items?: PHP[]
  properties?: PHP[]
  left?: PHP
  right?: PHP
  expression?: PHP
  resolution?: string
  unpack?: boolean
  flags?: number
}

export const asNode = (value: unknown): PHP | undefined =>
  value && typeof value === 'object' && 'kind' in value ? (value as PHP) : undefined

export function label(node?: PHP | string): string {
  if (typeof node === 'string') return node
  if (node?.kind === 'string' && typeof node.value === 'string') return node.value
  return node && typeof node.name === 'string' ? node.name : ''
}

export function literal(node?: PHP): string {
  if (node?.kind === 'namedargument') return literal(asNode(node.value))
  return node?.kind === 'string' ? label(node) : ''
}

export function location(file: string, node: PHP): Definition {
  return { file, line: node.loc?.start.line ?? 1, end: node.loc?.end.line ?? 1 }
}

export function members(node: PHP) {
  return Array.isArray(node.body) ? node.body : (node.body?.children ?? node.children ?? [])
}

export function walk(root: PHP | PHP[], visit: (node: PHP) => boolean | void) {
  const stack = Array.isArray(root) ? root.slice().reverse() : [root]
  while (stack.length) {
    const node = stack.pop()!
    if (visit(node) === false) continue
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i--) {
          if (asNode(value[i])) stack.push(value[i])
        }
      } else if (asNode(value)) stack.push(value as PHP)
    }
  }
}

export interface Call {
  method: string
  target?: PHP
  args: PHP[]
  source: PHP
}

export function call(node?: PHP): Call | undefined {
  if (node?.kind !== 'call') return
  const member = node.what
  const named = member?.kind === 'name'
  return {
    method: label(named ? member : member?.offset),
    target: member?.what,
    args: (node.arguments ?? []).map((a) => (a.kind === 'namedargument' ? (asNode(a.value) ?? a) : a)),
    source: node,
  }
}

export function chain(node?: PHP) {
  const calls: Call[] = []
  let current = call(node)
  while (current) {
    calls.push(current)
    current = call(current.target)
  }
  return calls.reverse()
}

export function shortName(name: string) {
  return name.split('\\').at(-1) ?? name
}

export interface Unit {
  file: string
  namespace: string
  imports: Map<string, string>
  body: PHP[]
}

export function qualify(unit: Unit, name: string) {
  if (name.startsWith('\\')) return name.slice(1)
  const [alias, ...rest] = name.split('\\')
  const imported = unit.imports.get(alias)
  if (imported) return [imported, ...rest].join('\\')
  return unit.namespace ? unit.namespace + '\\' + name : name
}

const parser = new Engine({ parser: { version: '8.3' }, ast: { withPositions: true } })

export function parsePHP(source: Source): Unit[] {
  const ast = parser.parseCode(source.text, source.path) as unknown as PHP
  const spaces = members(ast).filter((node) => node.kind === 'namespace')
  return (spaces.length ? spaces : [ast]).map((space) => {
    const imports = new Map<string, string>()
    const body = members(space)
    for (const group of body) {
      if (group.kind !== 'usegroup') continue
      for (const item of group.items ?? []) {
        const prefix = label(group)
        const name = prefix ? prefix + '\\' + label(item) : label(item)
        imports.set(label(item.alias) || shortName(name), name)
      }
    }
    return { file: source.path, namespace: label(space), imports, body }
  })
}
