import type { SymbolNode } from '../model'
import {
  call,
  label,
  literal,
  location,
  members,
  qualify,
  shortName,
  walk,
  type PHP,
  type Unit,
} from './ast'
import type { ClassMap, ClassInfo } from './classes'
import { readResponse } from './responses'

const writes = new Set([
  'create',
  'save',
  'update',
  'delete',
  'insert',
  'destroy',
  'upsert',
  'updateOrCreate',
  'firstOrCreate',
  'forceDelete',
  'restore',
])

function targetOf(
  classes: ClassMap,
  unit: Unit,
  ast: PHP | undefined,
  owner: ClassInfo | undefined,
  locals: Map<string, string>,
) {
  if (!ast) return
  const name = label(ast)
  if (ast.kind === 'variable')
    return name === 'this' ? owner : classes.classes.get(locals.get(name) ?? '')
  if (ast.kind === 'name')
    return ['self', 'static'].includes(name) ? owner : classes.resolve(unit, name)
  if (ast.kind === 'new') return classes.resolve(unit, label(ast.what))
  if (label(ast.what) === 'this')
    return classes.classes.get(owner?.properties.get(label(ast.offset)) ?? '')
}

export function linkBody(
  classes: ClassMap,
  unit: Unit,
  ast: PHP,
  symbol: SymbolNode,
  owner?: ClassInfo,
) {
  const locals = new Map<string, string>()
  const index = classes.index
  for (const arg of ast.arguments ?? []) {
    const type = label(arg.type)
    if (!type) continue
    locals.set(label(arg.name), qualify(unit, type))
    const info = classes.resolve(unit, type)
    if (info?.symbol.kind === 'request')
      index.edge(symbol, info.symbol, 'validates', location(unit.file, arg))
    if (info?.symbol.kind === 'model') index.edge(symbol, info.symbol, 'uses', location(unit.file, arg))
  }
  walk(members(ast), (node) => {
    const at = location(unit.file, node)
    if (node.kind === 'assign' && node.left?.kind === 'variable') {
      const name = label(node.left)
      const target = targetOf(classes, unit, node.right, owner, locals)
      if (target) locals.set(name, target.name)
      else locals.delete(name)
    }
    if (node.kind === 'new') {
      const created = classes.resolve(unit, label(node.what))
      if (!created) return
      if (created.symbol.kind === 'resource') {
        index.edge(symbol, created.methods.get('toArray')?.symbol ?? created.symbol, 'returns', at)
      } else index.edge(symbol, created.symbol, 'uses', at)
      return
    }
    const invocation = call(node)
    if (!invocation?.target) return
    const { target, method } = invocation
    if (method === 'table' && shortName(label(target)) === 'DB') {
      const table = classes.tables.get(literal(invocation.args[0]))
      if (table) index.edge(symbol, table, 'uses', at)
      return
    }
    const info = targetOf(classes, unit, target, owner, locals)
    if (!info) return
    const found = info.methods.get(method)
    if (found) index.edge(symbol, found.symbol, 'calls', at)
    else if (info.symbol.kind === 'model')
      index.edge(symbol, info.symbol, writes.has(method) ? 'writes' : 'reads', at)
    else if (info.symbol.kind === 'resource' && ['make', 'collection'].includes(method)) {
      index.edge(symbol, info.methods.get('toArray')?.symbol ?? info.symbol, 'returns', at)
    }
  })
  readResponse(classes, unit, ast, symbol)
}

export function linkClasses(classes: ClassMap) {
  // Resolve resource serializers before looking at controller return values.
  const sorted = Array.from(classes.classes.values()).sort(
    (a, b) => Number(b.symbol.kind === 'resource') - Number(a.symbol.kind === 'resource'),
  )
  for (const info of sorted) {
    for (const { ast, symbol } of info.methods.values()) linkBody(classes, info.unit, ast, symbol, info)
  }
}
