import { Index, type Kind, type SymbolNode } from '../model'
import {
  asNode,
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

export interface Method {
  ast: PHP
  symbol: SymbolNode
}

export interface ClassInfo {
  unit: Unit
  ast: PHP
  name: string
  symbol: SymbolNode
  methods: Map<string, Method>
  properties: Map<string, string>
}

function classify(name: string, parent: string): Kind {
  if (parent === 'Model' || parent === 'Authenticatable' || parent === 'Pivot') return 'model'
  if (parent === 'JsonResource' || parent === 'ResourceCollection') return 'resource'
  if (parent === 'FormRequest') return 'request'
  if (name.endsWith('Controller')) return 'controller'
  if (name.endsWith('Service') || name.endsWith('Repository')) return 'service'
  return 'class'
}

function tableName(name: string) {
  const snake = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()
  if (/[^aeiou]y$/.test(snake)) return snake.slice(0, -1) + 'ies'
  return snake + (/(?:s|x|z|ch|sh)$/.test(snake) ? 'es' : 's')
}

function propertyTypes(unit: Unit, ast: PHP) {
  const result = new Map<string, string>()
  for (const member of members(ast)) {
    if (member.kind === 'propertystatement') {
      for (const property of member.properties ?? []) {
        const type = label(property.type ?? member.type)
        if (type) result.set(label(property.name), qualify(unit, type))
      }
    }
    if (member.kind !== 'method' || label(member.name) !== '__construct') continue
    const args = new Map<string, string>()
    for (const arg of member.arguments ?? []) {
      const type = label(arg.type)
      if (!type) continue
      const name = label(arg.name)
      args.set(name, qualify(unit, type))
      if (arg.flags) result.set(name, qualify(unit, type))
    }
    walk(members(member), (assignment) => {
      if (assignment.kind !== 'assign' || label(assignment.left?.what) !== 'this') return
      const type = args.get(label(assignment.right))
      if (type) result.set(label(assignment.left?.offset), type)
    })
  }
  return result
}

export class ClassMap {
  classes = new Map<string, ClassInfo>()
  tables = new Map<string, SymbolNode>()
  constructor(
    readonly index: Index,
    units: Unit[],
  ) {
    for (const unit of units) {
      for (const ast of unit.body) {
        if (ast.kind === 'class' && label(ast.name)) this.add(unit, ast)
      }
      if (/(\b|\/)migrations\//.test(unit.file)) this.collectTables(unit)
    }
    for (const info of this.classes.values()) {
      const parent = this.resolve(info.unit, label(info.ast.extends))
      if (parent) {
        this.index.edge(info.symbol, parent.symbol, 'extends', info.symbol)
        if (parent.symbol.kind === 'model') info.symbol.kind = 'model'
      }
      if (info.symbol.kind === 'model') this.mapTable(info)
    }
  }

  resolve(unit: Unit, name: string) {
    return name ? this.classes.get(qualify(unit, name)) : undefined
  }

  private add(unit: Unit, ast: PHP) {
    const name = label(ast.name)
    const fullName = qualify(unit, name)
    const parent = shortName(qualify(unit, label(ast.extends)))
    const kind = classify(name, parent)
    const id = 'php:' + fullName
    if (this.classes.has(fullName)) {
      this.index.warn(unit.file, 'Duplicate PHP class ' + fullName, ast.loc?.start.line)
      return
    }
    const symbol = this.index.add({
      id,
      kind,
      name,
      detail: unit.namespace,
      ...location(unit.file, ast),
    })
    const methods = new Map<string, Method>()
    for (const member of members(ast)) {
      const method = label(member.name)
      if (member.kind !== 'method' || !method) continue
      const methodSymbol = this.index.add({
        id: id + '::' + method,
        kind: kind === 'class' || kind === 'model' ? 'method' : kind,
        name: name + '.' + method,
        detail: name + '::' + method,
        ...location(unit.file, member),
      })
      methods.set(method, { ast: member, symbol: methodSymbol })
    }
    this.classes.set(fullName, {
      unit,
      ast,
      name: fullName,
      symbol,
      methods,
      properties: propertyTypes(unit, ast),
    })
  }

  private collectTables(unit: Unit) {
    walk(unit.body, (node) => {
      const create = call(node)
      if (create?.method !== 'create' || shortName(label(create.target)) !== 'Schema') return
      const name = literal(create.args[0])
      if (!name || this.tables.has(name)) return
      this.tables.set(
        name,
        this.index.add({ id: 'table:' + name, kind: 'table', name, ...location(unit.file, node) }),
      )
    })
  }

  private mapTable(info: ClassInfo) {
    const table = members(info.ast)
      .flatMap((m) => m.properties ?? [])
      .find((p) => label(p.name) === 'table')
    const explicit = literal(asNode(table?.value))
    if (table && !explicit) return
    const name = explicit || tableName(info.symbol.name)
    const target = this.tables.get(name)
    if (target)
      this.index.edge(
        info.symbol,
        target,
        'maps to',
        location(info.unit.file, table ?? info.ast),
        explicit ? undefined : 'Eloquent table naming convention',
      )
  }
}
