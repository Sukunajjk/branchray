import type * as t from '@babel/types'
import { Index } from '../model'
import { isFunction, line, nameOf, traverse, type Body, type Fn } from './modules'
import type { RequestSite } from './http'

interface Origin {
  route: string
  type: 'fetch' | 'axios' | 'json'
  path: string
}
type Values = Origin[]
interface Scope {
  parent?: Scope
  variables: Map<string, Values>
}
interface Bindings {
  requests: Map<t.CallExpression, RequestSite>
  targets: Map<t.Node, Body>
}

function union(one: Values, two: Values) {
  if (!one.length) return two
  const result = one.slice()
  for (const b of two) {
    if (result.length >= 24) break
    if (!result.some((a) => a.route === b.route && a.type === b.type && a.path === b.path))
      result.push(b)
  }
  return result
}

function field(values: Values, key: string): Values {
  if (!key) return []
  return values.flatMap((origin) => {
    if (origin.type === 'axios' && key === 'data') return [{ ...origin, type: 'json' as const }]
    if (origin.type !== 'json') return []
    if (key === '[]') return [origin]
    if (origin.path.length > 256) return []
    return [{ ...origin, path: origin.path ? origin.path + '.' + key : key }]
  })
}

function lookup(scope: Scope | undefined, name: string): Values {
  while (scope) {
    const found = scope.variables.get(name)
    if (found) return found
    scope = scope.parent
  }
  return []
}

const scopeFor = (parent?: Scope): Scope => ({ parent, variables: new Map() })

/** Track origins only through a small set of operations with known semantics.
 * Unrecognized transforms stop the path instead of inventing a field match. */
export class Flow {
  private results = new Map<Body, Values>()
  private visiting = new Set<Body>()
  private props = new Map<Body, Map<string, Values>>()
  private pending = new Set<Body>()
  constructor(
    private index: Index,
    private bindings: Bindings,
  ) {}

  run(bodies: Body[]) {
    for (const body of bodies) this.evaluate(body)
    // A JSX child can be defined before its parent. Only revisit children whose
    // props acquired a new response origin. Bound recursion for recursive JSX.
    for (let i = 0; i < 8 && this.pending.size; i++) {
      const dirty = [...this.pending]
      this.pending.clear()
      for (const body of dirty) {
        this.results.delete(body)
        this.evaluate(body)
      }
    }
  }

  private evaluate(body: Body): Values {
    const prior = this.results.get(body)
    if (prior) return prior
    if (this.visiting.has(body) || this.visiting.size > 64) return []
    this.visiting.add(body)
    const props = this.props.get(body)
    const root = scopeFor()
    const scopes = new Map<t.Node, Scope>()
    const callbacks = new Map<Fn, Values>()
    const returns = new Map<Fn, Values>()
    const setters = new Map<string, string>()
    const state = new Map<string, Values>()
    const parents = new Map<t.Node, t.Node>()
    const owner = new Map<Scope, Fn>()
    const save = (values: Values, node: t.Node) => {
      for (const origin of values) {
        if (origin.type === 'json' && origin.path)
          this.index.read({
            route: origin.route,
            path: origin.path,
            line: line(node),
            file: body.unit.file,
            consumer: body.symbol.id,
          })
      }
    }
    function bind(scope: Scope, pattern: t.Node, values: Values) {
      if (pattern.type === 'Identifier') scope.variables.set(pattern.name, values)
      if (pattern.type === 'AssignmentPattern') bind(scope, pattern.left, values)
      if (pattern.type === 'ObjectPattern') {
        for (const prop of pattern.properties) {
          if (prop.type !== 'ObjectProperty') continue
          const data = field(values, nameOf(prop.key))
          save(data, prop)
          bind(scope, prop.value, data)
        }
      }
      if (pattern.type === 'ArrayPattern') {
        for (const item of pattern.elements) if (item) bind(scope, item, field(values, '[]'))
      }
    }
    const input = body.node.type === 'Program' ? undefined : body.node.params[0]
    if (props && input?.type === 'ObjectPattern') {
      for (const prop of input.properties)
        if (prop.type === 'ObjectProperty') bind(root, prop.value, props.get(nameOf(prop.key)) ?? [])
    }

    const value = (node: t.Node | undefined | null, scope: Scope, depth = 0): Values => {
      if (!node || depth > 32) return []
      const get = (expr?: t.Node | null) => value(expr, scope, depth + 1)
      switch (node.type) {
        case 'Identifier':
          return lookup(scope, node.name)
        case 'TSNonNullExpression':
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
        case 'TypeCastExpression':
        case 'ParenthesizedExpression':
          return get(node.expression)
        case 'AwaitExpression':
          return get(node.argument)
        case 'LogicalExpression':
          return union(get(node.left), get(node.right))
        case 'ConditionalExpression':
          return union(get(node.consequent), get(node.alternate))
        case 'MemberExpression':
        case 'OptionalMemberExpression': {
          const key =
            node.computed && node.property.type !== 'StringLiteral'
              ? node.property.type === 'NumericLiteral'
                ? '[]'
                : ''
              : nameOf(node.property)
          if (props && input?.type === 'Identifier' && nameOf(node.object) === input.name)
            return props.get(key) ?? []
          return field(get(node.object), key)
        }
        case 'CallExpression': {
          const site = this.bindings.requests.get(node)
          if (site?.call.route) return [{ route: site.call.route, type: site.transport, path: '' }]
          const target = this.bindings.targets.get(node)
          if (target) return this.evaluate(target)
          if (node.callee.type !== 'MemberExpression') return []
          const method = nameOf(node.callee.property)
          const upstream = get(node.callee.object)
          if (method === 'json')
            return upstream.filter((o) => o.type === 'fetch').map((o) => ({ ...o, type: 'json' }))
          if (method === 'then') {
            const callback = node.arguments[0]
            if (callback && isFunction(callback)) return returns.get(callback) ?? []
          }
          return []
        }
        default:
          return []
      }
    }

    let needsReplay = false
    const scan = () =>
      traverse(body.node, (node, parent) => {
        if (node !== body.node && isFunction(node) && body.node.type === 'Program') {
          if (
            node.type === 'FunctionDeclaration' ||
            parent?.type === 'ExportDefaultDeclaration' ||
            parent?.type === 'VariableDeclarator'
          )
            return false
        }
        if (parent) parents.set(node, parent)
        let scope = (parent && scopes.get(parent)) || root
        if (isFunction(node)) {
          if (node !== body.node) {
            scope = scopeFor(scope)
            for (const param of node.params) bind(scope, param, [])
            if (node.params[0] && callbacks.has(node)) bind(scope, node.params[0], callbacks.get(node)!)
          }
          owner.set(scope, node)
        } else if (node.type === 'BlockStatement') {
          const enclosing = owner.get(scope)
          scope = scopeFor(scope)
          if (enclosing) owner.set(scope, enclosing)
        }
        scopes.set(node, scope)
        if (node.type === 'VariableDeclarator' && node.init) {
          if (
            node.id.type === 'ArrayPattern' &&
            node.init.type === 'CallExpression' &&
            nameOf(node.init.callee) === 'useState'
          ) {
            const [item, setter] = node.id.elements.map(nameOf)
            if (item && setter) {
              setters.set(setter, item)
              scope.variables.set(item, state.get(item) ?? [])
            }
          } else bind(scope, node.id, value(node.init, scope))
        }
        if (node.type === 'AssignmentExpression' && node.left.type === 'Identifier') {
          let dest = scope
          while (dest.parent && !dest.variables.has(node.left.name)) dest = dest.parent
          bind(dest, node.left, value(node.right, scope))
        }
        if (node.type === 'CallExpression') {
          const stateKey = setters.get(nameOf(node.callee))
          if (stateKey) {
            const data = value(node.arguments[0], scope)
            if (data.length) {
              state.set(stateKey, union(state.get(stateKey) ?? [], data))
              needsReplay = true
            }
          }
          if (node.callee.type === 'MemberExpression') {
            const key = nameOf(node.callee.property)
            const cb = node.arguments[0]
            if (
              cb &&
              isFunction(cb) &&
              ['then', 'map', 'forEach', 'find', 'filter', 'some', 'every'].includes(key)
            ) {
              callbacks.set(cb, value(node.callee.object, scope))
              if (key === 'then') needsReplay = true
            }
          }
        }
        if (node.type === 'JSXOpeningElement') {
          const child = this.bindings.targets.get(node)
          if (child)
            for (const attr of node.attributes) {
              if (attr.type !== 'JSXAttribute' || attr.value?.type !== 'JSXExpressionContainer')
                continue
              const data = value(attr.value.expression, scope)
              if (!data.length) continue
              const prop = nameOf(attr.name)
              const known = this.props.get(child) ?? new Map<string, Values>()
              const previous = known.get(prop) ?? []
              const next = union(previous, data)
              if (previous.length === next.length) continue
              known.set(prop, next)
              this.props.set(child, known)
              this.pending.add(child)
            }
        }
        if (
          (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') &&
          !(parent?.type === 'CallExpression' && parent.callee === node) &&
          !(parent?.type === 'AssignmentExpression' && parent.left === node)
        )
          save(value(node, scope), node.property)
        const fn = owner.get(scope)
        if (
          fn &&
          (node.type === 'ReturnStatement' ||
            (fn.type === 'ArrowFunctionExpression' &&
              fn.body === node &&
              node.type !== 'BlockStatement'))
        ) {
          const origin = value(node.type === 'ReturnStatement' ? node.argument : node, scope)
          returns.set(fn, union(returns.get(fn) ?? [], origin))
          const call = parents.get(fn)
          if (
            origin.length &&
            call?.type === 'CallExpression' &&
            call.callee.type === 'MemberExpression' &&
            nameOf(call.callee.property) === 'then'
          ) {
            // The inner call is the object of the next .then() member.
            const outer = parents.get(call)
            if (outer?.type === 'MemberExpression' && nameOf(outer.property) === 'then') {
              const next = parents.get(outer)
              const cb = next?.type === 'CallExpression' && next.arguments[0]
              if (cb && isFunction(cb)) callbacks.set(cb, origin)
            }
          }
        }
      })
    scan()
    if (needsReplay) scan()
    const result = body.node.type === 'Program' ? [] : (returns.get(body.node) ?? [])
    this.results.set(body, result)
    this.visiting.delete(body)
    return result
  }
}
