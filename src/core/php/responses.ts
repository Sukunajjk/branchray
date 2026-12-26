import type { Field, SymbolNode } from '../model'
import { asNode, call, label, literal, location, members, walk, type PHP, type Unit } from './ast'
import type { ClassMap } from './classes'

interface Shape {
  fields: Field[]
  unknown: string[]
}

function objectShape(
  classes: ClassMap,
  unit: Unit,
  node: PHP | undefined,
  prefix = '',
  depth = 0,
): Shape | undefined {
  if (!node || depth > 16) return
  const request = call(node)
  if (
    request?.method === 'json' &&
    (call(request.target)?.method === 'response' || label(request.target) === 'Response')
  ) {
    return objectShape(classes, unit, request.args[0], prefix, depth + 1)
  }
  if (node.kind === 'new' || request?.method === 'make' || request?.method === 'collection') {
    const resource = classes.resolve(unit, label(request ? request.target : node.what))
    if (resource?.symbol.kind !== 'resource') return
    const toArray = resource.methods.get('toArray')?.symbol
    if (!toArray?.fields) return
    const wrap = members(resource.ast)
      .flatMap((m) => m.properties ?? [])
      .find((p) => label(p.name) === 'wrap')
    const key = wrap ? literal(asNode(wrap.value)) : 'data'
    const wrapped = !prefix && key && !toArray.fields.some((f) => f.path === key)
    const base = wrapped ? key + '.' : prefix
    const fields = toArray.fields.map((f) => ({ ...f, path: base + f.path }))
    if (wrapped) fields.unshift({ path: key, ...location(unit.file, node) })
    return { fields, unknown: (toArray.unknown ?? []).map((path) => base + path) }
  }
  if (node.kind !== 'array') return
  const fields: Field[] = []
  const unknown: string[] = []
  for (const entry of node.items ?? []) {
    const key = literal(entry?.key)
    if (!key || entry.unpack || key.includes('.')) return
    const path = prefix + key
    fields.push({ path, ...location(unit.file, entry) })
    const value = asNode(entry.value)
    const nested = objectShape(classes, unit, value, path + '.', depth + 1)
    if (nested) {
      fields.push(...nested.fields)
      unknown.push(...nested.unknown)
    } else if (!['string', 'number', 'boolean', 'nullkeyword'].includes(value?.kind ?? '')) {
      unknown.push(path)
    }
  }
  return { fields, unknown }
}

export function readResponse(classes: ClassMap, unit: Unit, block: PHP, symbol: SymbolNode) {
  const returns: PHP[] = []
  walk(members(block), (node) => {
    if (['closure', 'function', 'arrowfunc', 'class'].includes(node.kind)) return false
    if (node.kind === 'return') returns.push(node)
  })
  // A partial view of multiple return branches can look like a removed field.
  if (returns.length !== 1) return
  const shape = objectShape(classes, unit, returns[0].expr)
  if (shape) {
    symbol.fields = shape.fields
    symbol.unknown = shape.unknown
  }
}
