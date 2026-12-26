import type * as t from '@babel/types'
import { Index, type HttpCall } from '../model'
import { matchRoute, joinPath } from '../routes'
import { line, nameOf, type Body, type Modules, type Unit } from './modules'

function prop(node: t.Node | undefined, name: string) {
  if (node?.type !== 'ObjectExpression') return
  for (const item of node.properties)
    if (item.type === 'ObjectProperty' && nameOf(item.key) === name) return item.value
}

function stringFrom(body: Body, node?: t.Node, depth = 0): string | undefined {
  if (!node || depth > 8) return
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'TemplateLiteral')
    return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join('{}')
  if (node.type === 'Identifier')
    return stringFrom(
      body,
      body.bindings.get(node.name) ?? body.unit.constants.get(node.name),
      depth + 1,
    )
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const first = stringFrom(body, node.left, depth + 1)
    if (first !== undefined) return first + (stringFrom(body, node.right, depth + 1) ?? '{}')
  }
}

function isAxiosClient(unit: Unit, name: string) {
  const binding = unit.imports.get(name)
  if (!binding) return name === 'axios'
  return binding.path === 'axios' && (binding.name === 'default' || binding.name === '*')
}

function axiosName(body: Body, node: t.Node, modules: Modules) {
  const unit = body.unit
  const name = nameOf(node)
  if (!name) return
  if (isAxiosClient(unit, name)) return ''
  const resolved = modules.resolve(unit, name)
  const config = body.bindings.get(name) ?? resolved?.unit.constants.get(resolved.name)
  if (
    config?.type !== 'CallExpression' ||
    config.callee.type !== 'MemberExpression' ||
    nameOf(config.callee.property) !== 'create'
  )
    return
  const factory = nameOf(config.callee.object)
  if (!isAxiosClient(resolved?.unit ?? unit, factory)) return
  const base = prop(config.arguments[0], 'baseURL')
  if (!base) return ''
  return stringFrom({ ...body, unit: resolved?.unit ?? unit }, base) ?? '{baseURL}'
}

export interface RequestSite {
  call: HttpCall
  transport: 'axios' | 'fetch'
}

export function http(
  index: Index,
  modules: Modules,
  body: Body,
  node: t.CallExpression,
): RequestSite | undefined {
  const { callee, arguments: args } = node
  const member = callee.type === 'MemberExpression' ? nameOf(callee.property) : ''
  const fetch =
    nameOf(callee) === 'fetch' ||
    (member === 'fetch' &&
      callee.type === 'MemberExpression' &&
      ['window', 'globalThis'].includes(nameOf(callee.object)))
  let method: string | undefined
  let url: string | undefined
  if (fetch) {
    const verb = prop(args[1], 'method')
    method = verb ? stringFrom(body, verb) : 'GET'
    url = stringFrom(body, args[0])
  } else {
    const base = axiosName(body, callee.type === 'MemberExpression' ? callee.object : callee, modules)
    if (base === undefined) return
    if (member && member !== 'request') {
      if (!['get', 'put', 'post', 'delete', 'patch', 'head', 'options'].includes(member)) return
      method = member
      url = stringFrom(body, args[0])
    } else {
      const config = args[0]?.type === 'ObjectExpression' ? args[0] : args[1]
      const verb = prop(config, 'method')
      method = verb ? stringFrom(body, verb) : 'GET'
      url = stringFrom(body, prop(config, 'url') ?? args[0])
    }
    if (base && url && !url.includes('://'))
      url = base.includes('://') ? base + '/' + url : joinPath(base, url)
  }
  const at = { file: body.unit.file, line: line(node) }
  if (!method || !url || url.startsWith('{}') || url.includes('{baseURL}')) {
    index.warn(at.file, 'Dynamic HTTP method or URL', at.line)
    return
  }
  method = method.toUpperCase()
  const route = matchRoute(index.graph.routes, method, url)
  const call: HttpCall = { caller: body.symbol.id, method, url, ...at, route: route?.id }
  index.graph.calls.push(call)
  if (route)
    index.edge(
      body.symbol,
      route,
      'requests',
      at,
      url.includes('{}') ? 'URL parameters matched a route template' : undefined,
    )
  else index.warn(at.file, 'Unmatched request ' + method + ' ' + url, at.line)
  return { call, transport: fetch ? 'fetch' : 'axios' }
}
