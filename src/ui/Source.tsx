import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  Crosshair,
  FileCode,
  ListTree,
  TriangleAlert,
} from 'lucide-react'
import { directory, fileName, isRoute, type Project, type Review, type SymbolNode } from '../core/model'
import type { Neighbors } from '../graph/layout'
import { FileIcon, SymbolIcon } from './icons'
import { IconButton, plural, useOutside } from './common'
import { ResponseFields } from './ResponseFields'
import { highlight } from './highlight'
import type { Navigation } from './navigation'

interface SourceProps {
  project: Project
  review: Review
  nav: Navigation
  neighbors: Neighbors
  notify: (message: string) => void
}

function Code({
  file,
  text,
  node,
  line,
  marks,
  go,
}: {
  file: string
  text: string
  node?: SymbolNode
  line: number
  marks: Set<number>
  go: (line: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => highlight(file, text), [file, text])
  const [scroll, setScroll] = useState(0)
  const [current, setCurrent] = useState(line)
  const virtual = lines.length > 600
  const height = 22
  useLayoutEffect(() => {
    const area = ref.current!
    const shown = Math.floor(area.clientHeight / height)
    const context = node && line >= node.line && line <= node.end && node.end - node.line < shown - 2
    const top = context
      ? node.line - 1 - Math.floor((shown - node.end + node.line) / 2)
      : line - 1 - Math.floor(shown * 0.37)
    area.scrollTop = Math.max(0, top * height + 6)
    area.scrollLeft = 0
    setCurrent(line)
    setScroll(area.scrollTop)
  }, [file, node, line, text])
  const start = virtual ? Math.max(0, Math.floor(scroll / height) - 32) : 0
  const end = virtual ? Math.min(lines.length, start + 180) : lines.length
  return (
    <div
      ref={ref}
      className="code-scroll"
      tabIndex={0}
      role="region"
      aria-label={'Source of ' + fileName(file)}
      onScroll={virtual ? (e) => setScroll(e.currentTarget.scrollTop) : undefined}
    >
      <div
        className="code-list"
        style={{ paddingTop: 8 + start * height, paddingBottom: 12 + (lines.length - end) * height }}
      >
        {lines.slice(start, end).map((spans, i) => {
          const n = start + i + 1
          const marked = marks.has(n)
          return (
            <div
              key={n}
              className={'code-line' + (current === n ? ' current' : '') + (marked ? ' changed' : '')}
              data-line={n}
              onClick={() => setCurrent(n)}
              onDoubleClick={() => go(n)}
            >
              <button
                className="line-number"
                title={'Focus symbol at line ' + n}
                aria-label={'Focus line ' + n}
                tabIndex={current === n ? 0 : -1}
                onClick={() => go(n)}
              >
                {n}
              </button>
              <code>
                {spans.map((token, j) => (
                  <span key={j} className={token.kind}>
                    {token.text}
                  </span>
                ))}
                {'\n'}
              </code>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Connections({
  nav,
  review,
  neighbors,
  node,
}: Pick<SourceProps, 'nav' | 'review' | 'neighbors'> & { node: SymbolNode }) {
  const [panel, setPanel] = useState<'links' | 'fields' | 'closed'>('links')
  const { graph } = review
  const root = graph.nodes.get(nav.place.root)
  const route = isRoute(node) ? node : root && isRoute(root) ? root : undefined
  const showFields = route && !!route.fields?.length
  const open = panel === 'links' || (panel === 'fields' && !showFields)
  const edges = [...(neighbors.incoming.get(node.id) ?? []), ...(neighbors.outgoing.get(node.id) ?? [])]
  return (
    <section className="connections">
      <div className="connections-header">
        <button
          className="connections-heading"
          aria-expanded={open}
          onClick={() => setPanel(open ? 'closed' : 'links')}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}Connections{' '}
          <span>{edges.length}</span>
        </button>
        {showFields && (
          <button
            className="connections-heading"
            aria-expanded={panel === 'fields'}
            onClick={() => setPanel(panel === 'fields' ? 'closed' : 'fields')}
          >
            {panel === 'fields' ? <ChevronDown size={14} /> : <ChevronRight size={14} />}Response fields{' '}
            <span>{route.fields?.length}</span>
          </button>
        )}
      </div>
      {showFields && panel === 'fields' && (
        <ResponseFields key={route.id} graph={graph} route={route} nav={nav} />
      )}
      {open && (
        <div className="connection-list" key={node.id}>
          {edges.map((i) => {
            const edge = graph.edges[i]
            const out = edge.from === node.id
            const other = graph.nodes.get(out ? edge.to : edge.from)!
            const Arrow = out ? ArrowDownRight : ArrowUpRight
            return (
              <div className={'connection-row' + (nav.place.edge === i ? ' selected' : '')} key={i}>
                <button onClick={() => nav.select(other)} title={(out ? 'To ' : 'From ') + other.name}>
                  <Arrow size={14} />
                  <SymbolIcon size={16} kind={other.kind} />
                  <span>{other.name}</span>
                </button>
                <button
                  onClick={() => nav.inspect(i)}
                  className="connection-relation"
                  title={'Inspect ' + edge.relation + ' at ' + fileName(edge.file) + ':' + edge.line}
                >
                  {edge.inferred && <span className="dashed" />}
                  {edge.relation}
                  <ChevronRight size={13} />
                </button>
              </div>
            )
          })}
          {!edges.length && <span className="empty-note">No direct connections</span>}
        </div>
      )}
    </section>
  )
}

function Outline({ symbols, nav }: { symbols: SymbolNode[]; nav: Navigation }) {
  const [open, setOpen] = useState(false)
  const ref = useOutside(() => setOpen(false))
  return (
    <div className="popover-holder" ref={ref}>
      <IconButton
        label="File symbols"
        icon={ListTree}
        disabled={!symbols.length}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div className="popover outline">
          <div className="menu-title">File symbols</div>
          {symbols.map((node) => (
            <button
              key={node.id}
              onClick={() => {
                nav.focus(node)
                setOpen(false)
              }}
            >
              <SymbolIcon kind={node.kind} size={15} />
              <span>{node.name}</span>
              <small>L{node.line}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function SourcePane({ project, review, nav, neighbors, notify }: SourceProps) {
  const { place } = nav
  const { graph } = review
  const node = graph.nodes.get(place.selected)
  const edge = place.edge !== undefined ? graph.edges[place.edge] : undefined
  const file = place.at?.file ?? node?.file
  const line = place.at?.line ?? node?.line ?? 1
  const snapshot = place.base ? project.base : project.head
  const source = snapshot?.files.find((f) => f.path === file)
  const [copied, setCopied] = useState(false)
  const issueIndex = review.findings.findIndex((f) => {
    const locations = place.base ? [f.before] : [f.after, ...f.uses]
    return locations.some((at) => at?.file === file && at?.line === line)
  })
  const issue = review.findings[issueIndex]
  const symbols = useMemo(
    () => [...graph.nodes.values()].filter((n) => n.file === file).sort((a, b) => a.line - b.line),
    [graph, file],
  )
  const marks = useMemo(() => {
    const locations = review.findings.flatMap((f) => (place.base ? [f.before] : [f.after, ...f.uses]))
    return new Set(locations.flatMap((at) => (at?.file === file && at ? [at.line] : [])))
  }, [review, place.base, file])

  if (!source || !file)
    return (
      <div className="empty-state">
        <FileCode />
        <strong>Choose a symbol</strong>
        <p>Select a graph node or a file to inspect its source.</p>
      </div>
    )
  async function copy() {
    try {
      await navigator.clipboard.writeText(source!.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1700)
      notify('Copied ' + fileName(source!.path))
    } catch {
      notify('Clipboard permission unavailable')
    }
  }
  return (
    <>
      <div className="source-toolbar">
        <div className="filename" title={file}>
          <FileIcon file={file} size={18} />
          <span>{fileName(file)}</span>
          {place.base && <b>Base</b>}
        </div>
        {!place.base && <Outline symbols={symbols} nav={nav} />}
        {node && !place.base && (
          <IconButton label="Focus graph on symbol" icon={Crosshair} onClick={() => nav.focus(node)} />
        )}
        <IconButton label="Copy file" icon={copied ? Check : Copy} size={15} onClick={copy} />
      </div>
      <div className="source-path" title={file + ':' + line}>
        <span>{directory(file) || '.'}</span>
        <ChevronRight size={12} />
        <span>{(place.base ? project.base?.ref : node?.name) ?? fileName(file)}</span>
      </div>
      {edge && (
        <div className="evidence">
          <strong>{graph.nodes.get(edge.from)?.name}</strong> {edge.relation}{' '}
          <strong>{graph.nodes.get(edge.to)?.name}</strong>
          {edge.inferred && <div>Inferred · {edge.inferred}</div>}
        </div>
      )}
      <Code
        file={file}
        text={source.text}
        node={node}
        line={line}
        marks={marks}
        go={(n) => {
          if (!place.base) nav.openFile(file, n)
        }}
      />
      {issue && !place.base && (
        <button
          className="source-issue"
          onClick={() => nav.go({ ...place, pane: 'impact', finding: issueIndex, diff: undefined })}
        >
          <TriangleAlert size={15} />
          <code>{issue.path ?? issue.endpoint}</code> removed
          <span>
            {plural(issue.uses.length, issue.kind === 'field' ? 'affected read' : 'affected request')}
          </span>
          <ChevronRight size={14} />
        </button>
      )}
      {node && !place.base && (
        <Connections nav={nav} review={review} neighbors={neighbors} node={node} />
      )}
      {place.base && (
        <button
          className="return-link"
          onClick={() => nav.go({ ...place, pane: 'impact', base: false })}
        >
          Return to change review
        </button>
      )}
    </>
  )
}
