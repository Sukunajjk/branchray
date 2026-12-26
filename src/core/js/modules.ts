import { parse } from '@babel/parser'
import type * as t from '@babel/types'
import { directory, fileName, Index, type Source, type SymbolNode } from '../model'

export type Fn = t.FunctionDeclaration | t.ArrowFunctionExpression | t.FunctionExpression
export type Unit = {
  file: string
  module: SymbolNode
  ast: t.Program
  imports: Map<string, { path: string; name: string }>
  exports: Map<string, string>
  functions: Map<string, Body>
  constants: Map<string, t.Expression>
}
export type Body = {
  unit: Unit
  node: t.Program | Fn
  symbol: SymbolNode
  bindings: Map<string, t.Expression>
}
export const line = (node: t.Node) => node.loc?.start.line ?? 1
export const isFunction = (node: t.Node): node is Fn =>
  node.type === 'FunctionDeclaration' ||
  node.type === 'ArrowFunctionExpression' ||
  node.type === 'FunctionExpression'
export function nameOf(node?: t.Node | null): string {
  if (!node) return ''
  if (node.type === 'Identifier' || node.type === 'JSXIdentifier') return node.name
  if (node.type === 'StringLiteral') return node.value
  return ''
}

export function traverse(root: t.Node, visit: (node: t.Node, parent?: t.Node) => boolean | void) {
  const stack: [t.Node, t.Node?][] = [[root]]
  while (stack.length) {
    const [node, parent] = stack.pop()!
    if (visit(node, parent) === false) continue
    const children: t.Node[] = []
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) children.push(child)
      } else if (value && typeof value === 'object' && 'type' in value) children.push(value as t.Node)
    }
    for (let i = children.length - 1; i >= 0; i--) stack.push([children[i], node])
  }
}

function parseUnit(index: Index, source: Source): Unit {
  const file = source.path
  const ts = /\.[cm]?tsx?$/.test(file)
  const jsx = !ts || file.endsWith('x')
  const ast = parse(source.text, {
    sourceType: 'unambiguous',
    attachComment: false,
    plugins: [
      ...(ts ? ['typescript' as const] : []),
      ...(jsx ? ['jsx' as const] : []),
      'decorators-legacy',
    ],
  }).program
  const module = index.add({
    id: 'js:' + file,
    kind: 'module',
    name: fileName(file),
    file,
    line: 1,
    end: ast.loc?.end.line ?? 1,
  })
  const unit: Unit = {
    file,
    ast,
    module,
    imports: new Map(),
    exports: new Map(),
    functions: new Map(),
    constants: new Map(),
  }
  function define(name: string, fn: Fn, exported: string) {
    if (!name) return
    const symbol = index.add({
      id: module.id + '#' + name,
      kind: /^[A-Z]/.test(name) && jsx ? 'component' : 'function',
      name,
      file,
      line: line(fn),
      end: fn.loc?.end.line ?? line(fn),
    })
    unit.functions.set(name, { unit, node: fn, symbol, bindings: new Map() })
    if (exported) unit.exports.set(exported === 'default' ? 'default' : name, name)
  }
  for (const statement of ast.body) {
    if (statement.type === 'ImportDeclaration') {
      if (statement.importKind === 'type') continue
      for (const spec of statement.specifiers) {
        const name =
          spec.type === 'ImportSpecifier'
            ? nameOf(spec.imported)
            : spec.type === 'ImportDefaultSpecifier'
              ? 'default'
              : '*'
        unit.imports.set(spec.local.name, { path: statement.source.value, name })
      }
      continue
    }
    if (statement.type === 'ExportNamedDeclaration') {
      for (const spec of statement.specifiers)
        if (spec.type === 'ExportSpecifier') {
          const local = nameOf(spec.local)
          unit.exports.set(nameOf(spec.exported), local)
          if (statement.source) unit.imports.set(local, { path: statement.source.value, name: local })
        }
    }
    const exported =
      statement.type === 'ExportDefaultDeclaration'
        ? 'default'
        : statement.type === 'ExportNamedDeclaration'
          ? 'named'
          : ''
    const item =
      statement.type === 'ExportDefaultDeclaration' || statement.type === 'ExportNamedDeclaration'
        ? statement.declaration
        : statement
    if (!item) continue
    if (item.type === 'Identifier' && exported) unit.exports.set('default', item.name)
    if (isFunction(item)) {
      const name =
        item.type !== 'ArrowFunctionExpression' && item.id ? item.id.name : fileName(file).split('.')[0]
      define(name, item, exported)
    }
    if (item.type === 'VariableDeclaration')
      for (const decl of item.declarations) {
        if (!decl.init || decl.id.type !== 'Identifier') continue
        const name = decl.id.name
        const init = decl.init
        if (isFunction(init)) define(name, init, exported)
        else if (
          init.type === 'CallExpression' &&
          ['memo', 'forwardRef'].includes(nameOf(init.callee)) &&
          init.arguments[0] &&
          isFunction(init.arguments[0])
        ) {
          define(name, init.arguments[0], exported)
        } else {
          unit.constants.set(name, init)
          if (exported) unit.exports.set(name, name)
        }
      }
  }
  return unit
}

function normalize(path: string) {
  const segments: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') segments.pop()
    else if (part && part !== '.') segments.push(part)
  }
  return segments.join('/')
}

const extension = /\.[cm]?[jt]sx?$/
export class Modules {
  byPath = new Map<string, Unit>()
  bodies: Body[] = []
  owners = new Map<Fn, Body>()
  constructor(index: Index, sources: Source[]) {
    for (const source of sources) {
      if (!extension.test(source.path)) continue
      try {
        const unit = parseUnit(index, source)
        this.byPath.set(source.path.replace(extension, ''), unit)
        const moduleBody: Body = { unit, node: unit.ast, symbol: unit.module, bindings: unit.constants }
        this.bodies.push(moduleBody)
        for (const body of unit.functions.values()) {
          this.bodies.push(body)
          this.owners.set(body.node as Fn, body)
        }
      } catch (error) {
        index.warn(source.path, error instanceof Error ? error.message : 'Could not parse JS')
      }
    }
  }

  imported(unit: Unit, path: string) {
    const tries: string[] = []
    if (path.startsWith('.')) tries.push(normalize(directory(unit.file) + '/' + path))
    else if (path.startsWith('@/') || path.startsWith('~/')) {
      const root = unit.file.match(/^(.*?(?:resources\/(?:js|scripts)|src))\//)?.[1]
      if (root) tries.push(root + '/' + path.slice(2))
      tries.push('resources/js/' + path.slice(2), 'src/' + path.slice(2), path.slice(2))
    }
    for (const candidate of tries) {
      const name = candidate.replace(extension, '')
      const found = this.byPath.get(name) ?? this.byPath.get(name + '/index')
      if (found) return found
    }
  }

  resolve(unit: Unit, name: string, depth = 0): { unit: Unit; name: string } | undefined {
    if (depth > 12 || !name) return
    if (unit.functions.has(name) || unit.constants.has(name)) return { unit, name }
    const imp = unit.imports.get(name)
    if (!imp) return
    const target = this.imported(unit, imp.path)
    if (!target) return
    return this.resolve(target, target.exports.get(imp.name) ?? '', depth + 1)
  }

  target(unit: Unit, callee: t.Node) {
    let name = nameOf(callee)
    if (callee.type === 'MemberExpression' || callee.type === 'JSXMemberExpression') {
      const imported = unit.imports.get(nameOf(callee.object))
      const other = imported?.name === '*' && this.imported(unit, imported.path)
      if (!other) return
      unit = other
      name = unit.exports.get(nameOf(callee.property)) ?? ''
    }
    const resolved = this.resolve(unit, name)
    return resolved?.unit.functions.get(resolved.name)
  }

  scan(body: Body, visit: (node: t.Node, parent?: t.Node) => boolean | void) {
    traverse(body.node, (node, parent) => {
      if (isFunction(node) && node !== body.node && this.owners.has(node)) return false
      return visit(node, parent)
    })
  }
}
