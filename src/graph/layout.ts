import { isRoute, type CodeGraph, type Connection, type SymbolNode } from '../core/model'

export interface Placed {
  symbol: SymbolNode
  x: number
  y: number
  w: number
  h: number
}
export interface Link {
  edge: Connection
  index: number
  path: string
  label?: { x: number; y: number }
  start: { x: number; y: number }
}
export interface Drawing {
  nodes: Placed[]
  links: Link[]
  width: number
  height: number
  clipped: boolean
  narrow: boolean
}
export interface Options {
  depth: number
  direction: 'both' | 'incoming' | 'outgoing'
  inferred: boolean
}

export const defaults: Options = { depth: 5, direction: 'both', inferred: true }
export interface Bounds {
  width: number
  height: number
}

export function initialNode(graph: CodeGraph, preferred?: string) {
  const candidates = [...graph.routes]
  const requests = new Set(graph.calls.map((c) => c.route))
  const rank = (id: string) =>
    Number(requests.has(id)) * 3 + Number(graph.nodes.get(id)?.name.startsWith('POST ')) * 2
  return (
    (preferred && graph.nodes.has(preferred) ? preferred : undefined) ??
    candidates.sort((a, b) => rank(b.id) - rank(a.id))[0]?.id ??
    graph.edges.find((e) => e.relation !== 'imports')?.from ??
    [...graph.nodes.values()].find((node) => node.kind !== 'module')?.id ??
    graph.nodes.keys().next().value ??
    ''
  )
}

export function adjacent(graph: CodeGraph) {
  const incoming = new Map<string, number[]>()
  const outgoing = new Map<string, number[]>()
  function add(map: Map<string, number[]>, key: string, index: number) {
    const list = map.get(key) ?? []
    list.push(index)
    map.set(key, list)
  }
  graph.edges.forEach((edge, i) => {
    add(incoming, edge.to, i)
    add(outgoing, edge.from, i)
  })
  return { incoming, outgoing }
}

export type Neighbors = ReturnType<typeof adjacent>

function placeRows(graph: CodeGraph, root: string, options: Options, neighbors: Neighbors) {
  const start = graph.nodes.get(root)
  const rows = new Map<number, SymbolNode[]>()
  if (!start) return { rows, clipped: false }
  const visited = new Set([root])
  let clipped = false
  rows.set(0, [start])
  function collect(sign: 1 | -1) {
    const lookup = sign === 1 ? neighbors.outgoing : neighbors.incoming
    let front = [start!]
    for (let depth = 1; depth <= options.depth && front.length; depth++) {
      const next: SymbolNode[] = []
      for (const node of front) {
        for (const i of lookup.get(node.id) ?? []) {
          const edge = graph.edges[i]
          if (!options.inferred && edge.inferred) continue
          const id = sign === 1 ? edge.to : edge.from
          if (visited.has(id)) continue
          if (visited.size >= 96 || next.length >= 16) {
            clipped = true
            break
          }
          visited.add(id)
          const child = graph.nodes.get(id)
          if (child) next.push(child)
        }
      }
      if (next.length) rows.set(depth * sign, next)
      front = next
    }
  }
  if (options.direction !== 'outgoing') collect(-1)
  if (options.direction !== 'incoming') collect(1)
  return { rows, clipped }
}

function measure(node: SymbolNode, narrow: boolean, short: boolean) {
  if (isRoute(node)) {
    const content = 78 + (node.url.length + node.method.length) * 8.2
    return {
      w: Math.min(narrow ? 288 : 380, Math.max(narrow ? 190 : 222, content)),
      h: short ? 44 : 48,
    }
  }
  if (narrow) return { w: 175, h: 55 }
  const title = node.detail?.includes('::') ? node.name.split('.')[0] : node.name
  return { w: Math.min(304, Math.max(232, Math.ceil(title.length * 7.6 + 84))), h: short ? 57 : 64 }
}

function connect(from: Placed, to: Placed, index: number, edge: Connection): Link {
  const delta = to.x - from.x
  if (from.y === to.y) {
    const sign = Math.sign(delta)
    const start = { x: from.x + (sign * from.w) / 2, y: from.y }
    const end = to.x - sign * (to.w / 2 + 5)
    return {
      edge,
      index,
      start,
      path: 'M' + start.x + ' ' + start.y + ' H' + end,
      label: { x: (start.x + end) / 2, y: start.y - 13 },
    }
  }
  const sign = Math.sign(to.y - from.y)
  const start = { x: from.x, y: from.y + (sign * from.h) / 2 }
  const end = { x: to.x, y: to.y - sign * (to.h / 2 + 5) }
  const mid = (start.y + end.y) / 2
  const xSign = Math.sign(delta)
  const radius = Math.min(14, Math.abs(delta) / 2, Math.abs(start.y - end.y) / 2)
  let path = 'M' + start.x + ' ' + start.y
  if (delta !== 0) {
    path +=
      ' V' +
      (mid - sign * radius) +
      ' Q' +
      start.x +
      ' ' +
      mid +
      ' ' +
      (start.x + xSign * radius) +
      ' ' +
      mid
    path +=
      ' H' +
      (end.x - xSign * radius) +
      ' Q' +
      end.x +
      ' ' +
      mid +
      ' ' +
      end.x +
      ' ' +
      (mid + sign * radius)
  }
  path += ' V' + end.y
  const label =
    Math.abs(delta) > 75
      ? { x: (start.x + end.x) / 2, y: mid }
      : delta === 0
        ? { x: start.x + edge.relation.length * 3.3 + 15, y: mid + 2 }
        : undefined
  return { edge, index, start, path, label }
}

export function layout(
  graph: CodeGraph,
  root: string,
  options: Options,
  neighbors: Neighbors,
  bounds: Bounds,
): Drawing {
  const { rows, clipped } = placeRows(graph, root, options, neighbors)
  const layers = [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row)
  const narrow = bounds.width < 535
  const short = bounds.height < 670
  const gap = narrow ? 20 : 88
  // Keep the data layer vertical when there is little horizontal space.
  const tail = layers.at(-1)
  const before = layers.at(-2)
  if (
    !narrow &&
    tail?.length === 1 &&
    tail[0].kind === 'table' &&
    before?.length === 1 &&
    before[0].kind === 'model'
  ) {
    before.unshift(tail[0])
    layers.pop()
  }
  const byId = new Map<string, Placed>()
  let widest = 0
  let y = 0
  const sizesByRow = layers.map((layer) => layer.map((node) => measure(node, narrow, short)))
  const heights = sizesByRow.map((sizes) => Math.max(...sizes.map((s) => s.h)))
  const available = bounds.height - 86 - heights.reduce((sum, h) => sum + h, 0)
  const spacing = Math.max(
    narrow ? 31 : 36,
    Math.min(76, Math.round(available / Math.max(1, layers.length - 1))),
  )
  for (const [row, layer] of layers.entries()) {
    const sizes = sizesByRow[row]
    const height = heights[row]
    const rowWidth = sizes.reduce((n, s) => n + s.w, 0) + (layer.length - 1) * gap
    let x = -rowWidth / 2
    widest = Math.max(widest, rowWidth)
    layer.forEach((symbol, i) => {
      const { w, h } = sizes[i]
      byId.set(symbol.id, { x: x + w / 2, y: y + height / 2, w, h, symbol })
      x += w + gap
    })
    y += height + spacing
  }
  const nodes = [...byId.values()]
  for (const node of nodes) node.x += widest / 2
  const links: Link[] = []
  for (const node of nodes) {
    const seen = new Set<string>()
    for (const i of neighbors.outgoing.get(node.symbol.id) ?? []) {
      const edge = graph.edges[i]
      const end = byId.get(edge.to)
      if (!end || seen.has(edge.to) || (!options.inferred && edge.inferred)) continue
      seen.add(edge.to)
      links.push(connect(node, end, i, edge))
    }
  }
  // Dense fan-outs can share a bend. Suppress colliding labels, keeping the
  // relation accessible on hover and through the connections inspector.
  const labels: { x: number; y: number; half: number }[] = []
  for (const link of links) {
    if (!link.label) continue
    const { x, y } = link.label
    const half = link.edge.relation.length * 3.3 + 8
    const overlaps = labels.some(
      (other) => Math.abs(other.y - y) < 21 && Math.abs(other.x - x) < other.half + half,
    )
    const obscured = nodes.some(
      (n) => Math.abs(n.x - x) < n.w / 2 + half && Math.abs(n.y - y) < n.h / 2 + 11,
    )
    if (overlaps || obscured) link.label = undefined
    else labels.push({ x, y, half })
  }
  return { nodes, links, width: widest, height: Math.max(0, y - spacing), clipped, narrow }
}
