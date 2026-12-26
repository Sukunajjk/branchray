import type * as t from '@babel/types'
import { Index, type Source } from '../model'
import { Flow } from './data'
import { http, type RequestSite } from './http'
import { Modules, line, type Body } from './modules'

export function indexJS(index: Index, sources: Source[]) {
  const modules = new Modules(index, sources)
  const requests = new Map<t.CallExpression, RequestSite>()
  const targets = new Map<t.Node, Body>()
  for (const body of modules.bodies) {
    const { unit, symbol } = body
    modules.scan(body, (node) => {
      if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init)
        body.bindings.set(node.id.name, node.init)
      const at = { file: unit.file, line: line(node) }
      if (node.type === 'ImportDeclaration' && node.importKind !== 'type') {
        const target = modules.imported(unit, node.source.value)
        if (target) index.edge(symbol, target.module, 'imports', at)
      }
      if (node.type !== 'JSXOpeningElement' && node.type !== 'CallExpression') return
      const callee = node.type === 'JSXOpeningElement' ? node.name : node.callee
      const target = modules.target(unit, callee)
      if (target) {
        targets.set(node, target)
        index.edge(symbol, target.symbol, node.type === 'JSXOpeningElement' ? 'renders' : 'calls', at)
      } else if (node.type === 'CallExpression') {
        const site = http(index, modules, body, node)
        if (site) requests.set(node, site)
      }
    })
  }
  new Flow(index, { requests, targets }).run(modules.bodies)
}
