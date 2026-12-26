import { useState } from 'react'
import type { Location, Review, SymbolNode } from '../core/model'
import { initialNode } from '../graph/layout'

export interface Place {
  root: string
  selected: string
  pane: 'source' | 'impact'
  at?: Location
  base?: boolean
  edge?: number
  diff?: string
  finding?: number
}

export function symbolAt(graph: Review['graph'], at: Location) {
  return [...graph.nodes.values()]
    .filter((n) => n.file === at.file && n.line <= at.line && n.end >= at.line)
    .sort((a, b) => a.end - a.line - (b.end - b.line))[0]
}

export function first(review: Review): Place {
  const { graph, findings } = review
  const issue = findings[0]
  const root = initialNode(
    graph,
    issue?.kind === 'endpoint' ? issue.uses[0]?.consumer : issue?.endpoint,
  )
  if (issue?.kind === 'endpoint') return { root, selected: root, at: issue.uses[0], pane: 'source' }
  const handler = graph.edges.find((edge) => edge.from === root && edge.relation === 'handles')
  const at = issue?.after
  const producer = handler && graph.nodes.get(handler.to)
  const selected =
    at && producer?.file !== at.file ? (symbolAt(graph, at)?.id ?? root) : (producer?.id ?? root)
  return { root, selected, at, pane: 'source' }
}

export function useNavigation(review: Review) {
  const [history, setHistory] = useState(() => ({ list: [first(review)], current: 0 }))
  const { list, current } = history
  const place = list[current]
  function go(next: Place) {
    setHistory((state) => {
      if (JSON.stringify(next) === JSON.stringify(state.list[state.current])) return state
      const list = state.list.slice(Math.max(0, state.current - 79), state.current + 1)
      return { list: [...list, next], current: list.length }
    })
  }
  function focus(node: SymbolNode, at?: Location) {
    go({ root: node.id, selected: node.id, pane: 'source', at })
  }
  function select(node: SymbolNode) {
    const at = review.findings
      .find((f) => f.endpoint === place.root && f.uses.some((use) => use.consumer === node.id))
      ?.uses.find((use) => use.consumer === node.id)
    go({ root: place.root, selected: node.id, at, pane: 'source' })
  }
  function inspect(index: number) {
    const edge = review.graph.edges[index]
    const symbol = review.graph.nodes.get(edge.from)!
    go({
      root: place.root,
      selected: symbol.id,
      at: { file: edge.file, line: edge.line },
      edge: index,
      pane: 'source',
    })
  }
  function openFile(file: string, line?: number) {
    const symbols = [...review.graph.nodes.values()].filter((n) => n.file === file)
    const at = { file, line: Math.max(1, line ?? 1) }
    const node =
      (line && symbolAt(review.graph, at)) ||
      symbols.find((n) => n.kind === 'module' || n.kind === 'route') ||
      symbols[0]
    if (node) focus(node, at)
    else go({ root: place.root, selected: '', pane: 'source', at })
  }
  function step(n: number) {
    setHistory((state) => ({
      ...state,
      current: Math.min(state.list.length - 1, Math.max(0, state.current + n)),
    }))
  }
  return {
    place,
    go,
    focus,
    select,
    inspect,
    openFile,
    back: current > 0 ? () => step(-1) : undefined,
    forward: current < list.length - 1 ? () => step(1) : undefined,
  }
}

export type Navigation = ReturnType<typeof useNavigation>
