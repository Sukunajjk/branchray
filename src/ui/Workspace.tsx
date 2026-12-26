import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookMarked,
  ChevronDown,
  CircleDot,
  Code2,
  Download,
  FileJson2,
  FileImage,
  FolderOpen,
  GitBranch,
  Keyboard,
  Layers,
  LockKeyhole,
  Network,
  Search,
  Share2,
  Workflow,
} from 'lucide-react'
import type { Review } from '../core/model'
import { adjacent } from '../graph/layout'
import { Graph } from '../graph/Graph'
import { exportGraph } from '../io/export'
import type { Result } from '../io/analysis.worker'
import { Mark } from './icons'
import { useNavigation, type Navigation } from './navigation'
import { Explorer } from './Explorer'
import { Inspector } from './Inspector'
import { Help, Palette, StatusDialog } from './Dialogs'
import { plural, useOutside } from './common'

function ExportMenu({
  name,
  project,
  review,
  notify,
}: {
  name: string
  project: string
  review: Review
  notify: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useOutside(() => setOpen(false))
  async function download(type: 'svg' | 'png' | 'json') {
    setOpen(false)
    try {
      await exportGraph(type, project, name, review)
    } catch {
      notify('Export failed. Try the SVG format.')
    }
  }
  return (
    <div className="popover-holder" ref={ref}>
      <button
        className="export-btn"
        onClick={() => setOpen(!open)}
        aria-label="Export"
        aria-expanded={open}
      >
        <Download size={15} />
        <span>Export</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="popover export-options">
          <div className="menu-title">Current graph</div>
          <button disabled={!name} onClick={() => download('svg')}>
            <Share2 />
            Vector diagram <small>SVG</small>
          </button>
          <button disabled={!name} onClick={() => download('png')}>
            <FileImage />
            Image <small>PNG</small>
          </button>
          <div className="menu-title">Full project</div>
          <button onClick={() => download('json')}>
            <FileJson2 />
            Graph & findings <small>JSON</small>
          </button>
        </div>
      )}
    </div>
  )
}

function useSmall(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const change = () => setMatches(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [query])
  return matches
}

function Split({
  side,
  resized,
  reset,
}: {
  side: 'left' | 'right'
  resized: (px: number) => void
  reset: () => void
}) {
  const start = useRef({ x: 0, width: 0 })
  return (
    <div
      className={'split ' + side}
      title="Drag to resize · Double-click to reset"
      onDoubleClick={reset}
      onPointerDown={(e) => {
        start.current = {
          x: e.clientX,
          width: document.querySelector(side === 'left' ? '.explorer' : '.inspector')!.clientWidth,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const sign = side === 'left' ? 1 : -1
        resized(Math.round(start.current.width + sign * (e.clientX - start.current.x)))
      }}
    />
  )
}

interface Props extends Result {
  open: (compare: boolean) => void
  demo: boolean
  busy: boolean
}

export function Workspace({ project, review, open, demo, busy }: Props) {
  const { head } = project
  const { graph, findings } = review
  const navigation = useNavigation(review)
  const { place } = navigation
  const [dialog, setDialog] = useState<'search' | 'help' | 'status'>()
  const [left, setLeft] = useState(true)
  const [right, setRight] = useState(true)
  const [leftWidth, setLeftWidth] = useState<number>()
  const [rightWidth, setRightWidth] = useState<number>()
  const [focus, setFocus] = useState(false)
  const [wide, setWide] = useState(false)
  const [mobileView, setMobileView] = useState<'explorer' | 'graph' | 'source'>('graph')
  const [message, setMessage] = useState('')
  const timer = useRef<number>(undefined)
  const small = useSmall('(max-width: 1080px)')
  const mobile = useSmall('(max-width: 760px)')
  const neighbors = useMemo(() => adjacent(graph), [graph])
  const affected = useMemo(
    () => new Set(findings.flatMap((f) => f.uses.map((u) => u.consumer))),
    [findings],
  )
  const showLeft = mobile ? mobileView === 'explorer' : left && !focus && !wide
  const showRight = small ? mobileView === 'source' : right && !focus
  const graphTitle = graph.nodes.get(place.root)?.name ?? ''
  const closeDialog = () => setDialog(undefined)
  function notify(message: string) {
    window.clearTimeout(timer.current)
    setMessage(message)
    timer.current = window.setTimeout(() => setMessage(''), 2200)
  }
  function showInspector() {
    setRight(true)
    if (small) setMobileView('source')
    else if (focus) setFocus(false)
  }
  function showGraph() {
    setMobileView('graph')
    setWide(false)
  }
  function closeSource() {
    setRight(false)
    showGraph()
  }
  function toggleLeft() {
    if (mobile) setMobileView(showLeft ? 'graph' : 'explorer')
    else {
      setLeft(!showLeft)
      setFocus(false)
      setWide(false)
    }
  }
  function toggleFocus() {
    if (small) {
      if (mobile) setFocus(!focus)
      else setLeft(!left)
      showGraph()
      return
    }
    setWide(false)
    setFocus(!focus)
  }
  const nav: Navigation = {
    ...navigation,
    focus: (symbol, at) => {
      navigation.focus(symbol, at)
      showGraph()
      if (!small && !focus) setRight(true)
    },
    openFile: (path, line) => {
      navigation.openFile(path, line)
      showInspector()
    },
    select: (node) => {
      navigation.select(node)
      if (!focus || small) showInspector()
    },
    inspect: (index) => {
      navigation.inspect(index)
      showInspector()
    },
    go: (next) => {
      navigation.go(next)
      showInspector()
    },
  }
  function compare() {
    open(true)
  }
  useEffect(() => {
    document.title = head.name + ' · Branchray'
    return () => window.clearTimeout(timer.current)
  }, [head.name])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        busy ||
        dialog ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      const key = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      if (mod && key === 'k') setDialog('search')
      else if (mod && key === 'o') open(false)
      else if (mod && key === 'b') toggleLeft()
      else if (e.altKey && key === 'arrowleft') nav.back?.()
      else if (e.altKey && key === 'arrowright') nav.forward?.()
      else if (!mod && key === '?') setDialog('help')
      else if (!mod && key === 'f') toggleFocus()
      else if (!mod && key === 'i') nav.go({ ...place, pane: 'impact', diff: undefined })
      else if (!mod && key === 'escape') {
        if (document.querySelector('.popover')) return
        showGraph()
        setFocus(false)
      } else if (
        !mod &&
        ['0', '-', '+', '='].includes(key) &&
        !(e.target as Element)?.closest?.('.viewport')
      ) {
        document
          .querySelector<HTMLButtonElement>(
            key === '0'
              ? '[aria-label="Fit graph"]'
              : key === '-'
                ? '[aria-label="Zoom out"]'
                : '[aria-label="Zoom in"]',
          )
          ?.click()
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const notes = graph.diagnostics.length + review.baseDiagnostics.length
  const dims = {
    '--left-width': leftWidth ? leftWidth + 'px' : undefined,
    '--right-width': rightWidth ? rightWidth + 'px' : undefined,
  } as React.CSSProperties
  return (
    <div className={'workspace' + (focus ? ' focused' : '') + (wide ? ' wide' : '')} style={dims}>
      <header className="app-header">
        <h1 className="brand" aria-label="Branchray">
          <Mark />
          <span>Branchray</span>
        </h1>
        <div className="divider" />
        <button className="project-name" onClick={() => open(false)} title="Choose project">
          <BookMarked size={16} />
          <span>{head.name}</span>
          {demo && <small>Demo</small>}
          <ChevronDown size={13} />
        </button>
        <button className="branch" onClick={compare} title="Compare versions">
          <GitBranch size={15} />
          <span>{head.ref}</span>
        </button>
        <div className="top-search">
          <button
            aria-label={mobile ? 'Search project' : undefined}
            title="Search project"
            onClick={() => setDialog('search')}
          >
            <Search size={16} />
            <span>Search symbols, files, routes…</span>
            <kbd aria-hidden="true">{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
        </div>
        <button className="open-btn" onClick={() => open(false)} aria-label="Open project">
          <FolderOpen size={16} />
          <span>Open project</span>
        </button>
        <ExportMenu name={graphTitle} project={head.name} review={review} notify={notify} />
      </header>
      <main className="panels">
        {showLeft && (
          <>
            <Explorer project={project} review={review} nav={nav} hide={toggleLeft} compare={compare} />
            <Split
              side="left"
              resized={(v) => setLeftWidth(Math.min(390, Math.max(218, v)))}
              reset={() => setLeftWidth(undefined)}
            />
          </>
        )}
        <Graph
          graph={graph}
          neighbors={neighbors}
          root={place.root}
          selected={place.selected}
          edge={place.edge}
          affected={affected}
          onSelect={nav.select}
          onFocus={nav.focus}
          onInspect={nav.inspect}
          back={nav.back}
          forward={nav.forward}
          expand={toggleFocus}
          expanded={small && !mobile ? !left : focus}
          showLeft={showLeft ? undefined : toggleLeft}
          showRight={showRight ? undefined : showInspector}
        />
        {showRight && (
          <>
            {small && !mobile && (
              <button
                className="inspector-backdrop"
                aria-label="Return to graph"
                onClick={closeSource}
              />
            )}
            <Split
              side="right"
              resized={(v) => setRightWidth(Math.min(window.innerWidth * 0.52, Math.max(320, v)))}
              reset={() => setRightWidth(undefined)}
            />
            <Inspector
              project={project}
              review={review}
              nav={nav}
              neighbors={neighbors}
              hide={closeSource}
              maximize={() => setWide(!wide)}
              wide={wide}
              compare={compare}
              notify={notify}
            />
          </>
        )}
      </main>
      <footer className="status">
        <button onClick={() => setDialog('status')} title="Index details">
          <span className="ready-dot" />
          Indexed
          <i />
          {plural(head.files.length, 'file')}
          <i />
          {plural(graph.nodes.size, 'symbol')}
          <i />
          {plural(graph.edges.length, 'connection')}
          {!!notes && (
            <span className="note-badge">
              <AlertTriangle size={12} />
              {notes}
            </span>
          )}
        </button>
        <div className="spacer" />
        <button onClick={() => setDialog('help')}>
          <Keyboard size={15} />
          Shortcuts
        </button>
        <div className="divider" />
        <span>
          <LockKeyhole size={12} />
          Local only
        </span>
      </footer>
      <nav className="mobile-tabs" aria-label="Workspace panels">
        <button aria-pressed={showLeft} onClick={() => setMobileView('explorer')}>
          <Layers size={17} />
          Explorer
        </button>
        <button aria-pressed={mobileView === 'graph'} onClick={showGraph}>
          <Network size={17} />
          Graph
        </button>
        <button
          aria-pressed={showRight && place.pane === 'source'}
          onClick={() => nav.go({ ...place, pane: 'source' })}
        >
          <Code2 size={17} />
          Source
        </button>
        <button
          aria-pressed={showRight && place.pane === 'impact'}
          onClick={() => nav.go({ ...place, pane: 'impact', diff: undefined })}
        >
          <Workflow size={17} />
          Impact
        </button>
        <button aria-label="Index details" onClick={() => setDialog('status')}>
          <CircleDot size={17} />
          Index
        </button>
      </nav>
      {dialog === 'search' && (
        <Palette project={project} review={review} nav={nav} onClose={closeDialog} />
      )}
      {dialog === 'help' && <Help onClose={closeDialog} />}
      {dialog === 'status' && (
        <StatusDialog project={project} review={review} nav={nav} onClose={closeDialog} />
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </div>
  )
}
