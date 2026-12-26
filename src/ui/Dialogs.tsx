import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  FileArchive,
  FolderOpen,
  GitCompareArrows,
  ShieldCheck,
  Search,
  X,
  Box,
  FileCode2,
  LoaderCircle,
  FolderInput,
  Check,
} from 'lucide-react'
import { fileName, type Review, type Project, type Snapshot, type SymbolNode } from '../core/model'
import type { Input, Job } from '../io/analysis.worker'
import type { Selection } from '../io/local'
import { supported } from '../core/input'
import { Dialog, IconButton, plural } from './common'
import { FileIcon, SymbolIcon } from './icons'
import type { Navigation } from './navigation'
import license from '../../LICENSE?raw'
import notices from '../../THIRD_PARTY_NOTICES.md?raw'

export function fromFiles(files: File[], folder = false): Selection {
  if (folder)
    return {
      kind: 'folder',
      files: files.filter((f) => supported(f.webkitRelativePath.split('/').slice(1).join('/'))),
    }
  return { kind: files.length === 1 && /\.zip$/i.test(files[0].name) ? 'zip' : 'files', files }
}

function inputName(input?: Input) {
  if (!input) return ''
  if (!('kind' in input)) return input.name + ' · ' + input.ref
  const file = input.files[0]
  if (!file) return ''
  return input.kind === 'folder'
    ? file.webkitRelativePath.split('/')[0]
    : input.kind === 'zip'
      ? file.name
      : plural(input.files.length, 'source file')
}

function Picker({
  title,
  input,
  onSelect,
}: {
  title: string
  input?: Input
  onSelect: (data: Selection) => void
}) {
  const folderRef = useRef<HTMLInputElement>(null)
  const zipRef = useRef<HTMLInputElement>(null)
  function pick(e: React.ChangeEvent<HTMLInputElement>, folder: boolean) {
    if (e.target.files?.length) onSelect(fromFiles([...e.target.files], folder))
    e.target.value = ''
  }
  return (
    <section
      className="source-picker"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onSelect(fromFiles([...e.dataTransfer.files]))
      }}
    >
      <div>
        <h3>{title}</h3>
        {inputName(input) && (
          <span title={inputName(input)}>
            <Check size={13} />
            {inputName(input)}
          </span>
        )}
      </div>
      <div>
        <button className="secondary" onClick={() => folderRef.current?.click()}>
          <FolderOpen size={16} />
          Choose folder
        </button>
        <button className="secondary" onClick={() => zipRef.current?.click()}>
          <FileArchive size={16} />
          Select ZIP
        </button>
      </div>
      <input
        hidden
        aria-label={title + ' folder'}
        type="file"
        multiple
        ref={(node) => {
          node?.setAttribute('webkitdirectory', '')
          folderRef.current = node
        }}
        onChange={(e) => pick(e, true)}
      />
      <input
        hidden
        aria-label={title + ' ZIP'}
        type="file"
        accept=".zip"
        ref={zipRef}
        onChange={(e) => pick(e, false)}
      />
    </section>
  )
}

export function OpenDialog({
  project,
  compare,
  onClose,
  onAnalyze,
  onDemo,
  initial,
}: {
  project?: Project
  compare: boolean
  onClose: () => void
  onAnalyze: (job: Job) => void
  onDemo: () => void
  initial?: Selection
}) {
  const [head, setHead] = useState<Input | undefined>(initial ?? (compare ? project?.head : undefined))
  const [base, setBase] = useState<Input | undefined>(compare ? project?.base : undefined)
  const [comparing, setComparing] = useState(compare)
  const [error, setError] = useState('')
  function pick(selection: Selection, update: (input: Input) => void) {
    if (!selection.files.length)
      return setError('Choose a folder containing PHP, JS or TypeScript source.')
    update(selection)
    setError('')
  }
  return (
    <Dialog
      title={compare ? 'Compare versions' : 'Open project'}
      onClose={onClose}
      className="open-dialog"
    >
      <p className="dialog-summary">
        Choose a React or Laravel project. Include both sides to trace requests across the stack.
      </p>
      <div className="pickers">
        <Picker title="Current version" input={head} onSelect={(data) => pick(data, setHead)} />
        <button
          role="switch"
          aria-checked={comparing}
          className="compare-switch"
          onClick={() => setComparing(!comparing)}
        >
          <GitCompareArrows size={16} />
          Compare with an earlier version
          <i />
        </button>
        {comparing && (
          <Picker title="Base version" input={base} onSelect={(data) => pick(data, setBase)} />
        )}
      </div>
      {error && <p className="input-error">{error}</p>}
      <div className="privacy-line">
        <ShieldCheck size={16} />
        Analyzed on this device · Up to 24 MiB of source per version
      </div>
      <div className="dialog-actions">
        <button className="subtle" onClick={onDemo}>
          <Box size={15} />
          Load demo
        </button>
        <div className="spacer" />
        <button className="secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={!head || (comparing && !base)}
          onClick={() => onAnalyze({ head: head!, base: comparing ? base : undefined })}
        >
          {comparing ? 'Compare' : 'Open project'}
          <ArrowRight size={15} />
        </button>
      </div>
    </Dialog>
  )
}

type Result = { name: string; file: string; node?: SymbolNode; line?: number; rank: number }

function search(query: string, project: Project, review: Review): Result[] {
  const [raw, number] = query
    .trim()
    .toLowerCase()
    .split(/:(?=\d+$)/)
  const words = raw.split(/\s+/)
  const results: Result[] = []
  function rank(name: string, file: string) {
    const title = name.toLowerCase()
    if (!words.every((w) => title.includes(w) || file.toLowerCase().includes(w))) return -1
    if (title === raw) return 7
    if (title.startsWith(raw)) return 5
    if (title.includes(raw)) return 3
    return 1
  }
  if (!number)
    for (const node of review.graph.nodes.values()) {
      if (node.kind === 'module') continue
      const score = rank(node.name, node.file)
      if (score >= 0)
        results.push({
          node,
          name: node.name,
          file: node.file,
          line: node.line,
          rank: score + Number(node.kind === 'route'),
        })
    }
  for (const { path, text } of project.head.files) {
    const name = fileName(path)
    const score = rank(name, path)
    if (score >= 0)
      results.push({
        name,
        file: path,
        line: number ? Math.max(1, Math.min(Number(number), text.split('\n').length)) : undefined,
        rank: score,
      })
  }
  return results.sort((a, b) => b.rank - a.rank).slice(0, 80)
}

export function Palette({
  nav,
  review,
  project,
  onClose,
}: {
  nav: Navigation
  review: Review
  project: Project
  onClose: () => void
}) {
  const [value, setValue] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const results = useMemo(() => search(value, project, review), [value, project, review])
  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    document.getElementById('match-' + index)?.scrollIntoView({ block: 'nearest' })
  }, [index])
  function choose(item?: Result) {
    if (!item) return
    if (item.node) nav.focus(item.node)
    else nav.openFile(item.file, item.line)
    onClose()
  }
  return (
    <Dialog title="Search project" onClose={onClose} className="palette">
      <div className="quick-input">
        <Search size={19} />
        <input
          ref={input}
          role="combobox"
          autoComplete="off"
          aria-label="Search project"
          value={value}
          aria-controls="matches"
          aria-expanded={true}
          aria-activedescendant={results[index] ? 'match-' + index : undefined}
          placeholder="Search symbols, files, routes…"
          onChange={(e) => {
            setValue(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') choose(results[index])
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex(
                (i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % (results.length || 1),
              )
            }
          }}
        />
        <IconButton label="Close search" icon={X} onClick={onClose} />
      </div>
      <div className="matches" id="matches" role="listbox" aria-label="Search results">
        {results.map((item, i) => (
          <button
            key={i}
            id={'match-' + i}
            role="option"
            aria-selected={index === i}
            onClick={() => choose(item)}
            tabIndex={-1}
          >
            {item.node ? (
              <SymbolIcon kind={item.node.kind} size={18} />
            ) : (
              <FileIcon file={item.file} size={18} />
            )}
            <span>
              <strong>{item.name}</strong>
              <small>
                {item.file}
                {item.line ? ':' + item.line : ''}
              </small>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
        {!results.length && <p className="empty-note">No matches for “{value}”</p>}
      </div>
      <div className="palette-help">
        <kbd>↑</kbd>
        <kbd>↓</kbd> Navigate <kbd>Enter</kbd> Open <span /> Jump to a line with file:123
      </div>
    </Dialog>
  )
}

export function StatusDialog({
  project,
  review,
  nav,
  onClose,
}: {
  project: Project
  review: Review
  nav: Navigation
  onClose: () => void
}) {
  const { graph } = review
  const stats = [
    ['Source files', project.head.files.length],
    ['Symbols', graph.nodes.size],
    ['Connections', graph.edges.length],
    [
      'Routes with known responses',
      graph.routes.filter((r) => r.fields).length + ' / ' + graph.routes.length,
    ],
    ['Matched HTTP calls', graph.calls.filter((c) => c.route).length + ' / ' + graph.calls.length],
    ['Response field reads', graph.reads.length],
  ]
  function notes(snapshot: Snapshot, diagnostics: Review['baseDiagnostics'], base = false) {
    if (!diagnostics.length) return null
    return (
      <section className="index-notes">
        <h3>
          {snapshot.ref} · {plural(diagnostics.length, 'note')}
        </h3>
        {diagnostics.slice(0, 120).map((note, i) => (
          <button
            key={i}
            disabled={!snapshot.files.some((f) => f.path === note.file)}
            onClick={() => {
              if (base)
                nav.go({
                  root: nav.place.root,
                  selected: '',
                  pane: 'source',
                  base: true,
                  at: { file: note.file, line: note.line ?? 1 },
                })
              else nav.openFile(note.file, note.line)
              onClose()
            }}
          >
            <span>{note.reason}</span>
            <small>
              {note.file}
              {note.line ? ':' + note.line : ''}
            </small>
          </button>
        ))}
        {diagnostics.length > 120 && <span>Showing the first 120 notes</span>}
      </section>
    )
  }
  return (
    <Dialog title="Index details" onClose={onClose} className="status-dialog">
      <dl>
        {stats.map(([name, count]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <p className="dialog-summary">
        Static analysis follows supported patterns. Dynamic URLs, unrecognized serializers and indirect
        calls can leave gaps. Dashed links indicate inferred connections.
      </p>
      {notes(project.head, graph.diagnostics)}
      {project.base && notes(project.base, review.baseDiagnostics, true)}
      <details className="licenses">
        <summary>License and third-party notices</summary>
        <pre>{license + '\n' + notices}</pre>
      </details>
    </Dialog>
  )
}

export function Help({ onClose }: { onClose: () => void }) {
  const keys = [
    ['Search symbols, files and routes', 'Ctrl K'],
    ['Open project', 'Ctrl O'],
    ['Toggle explorer', 'Ctrl B'],
    ['Change review', 'I'],
    ['Focus graph', 'F'],
    ['Fit graph', '0'],
    ['Zoom graph', '+ / −'],
    ['Back or forward', 'Alt ← / →'],
    ['Keyboard shortcuts', '?'],
    ['Close panel or dialog', 'Esc'],
  ]
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} className="help-dialog">
      {keys.map(([action, key]) => (
        <div key={action}>
          <span>{action}</span>
          <kbd>{key}</kbd>
        </div>
      ))}
      <p className="dialog-summary">
        Drag to pan. Select a link to inspect its source. Double-click a node or press Shift + Enter to
        center the graph on that symbol.
      </p>
    </Dialog>
  )
}

export function IndexProgress({
  stage,
  error,
  close,
  open,
}: {
  stage?: string
  error?: string
  close: () => void
  open: () => void
}) {
  return (
    <Dialog
      title={error ? 'Could not open project' : 'Indexing project'}
      onClose={close}
      className="progress-dialog"
    >
      <div className="progress-info">
        {error ? <CircleAlert size={20} /> : <LoaderCircle className="spin" size={20} />}
        <p>{error ?? stage}</p>
      </div>
      <div className="dialog-actions">
        <button className="secondary" onClick={close}>
          {error ? 'Close' : 'Cancel'}
        </button>
        {error && (
          <button className="primary" onClick={open}>
            <FolderInput size={16} />
            Choose project
          </button>
        )}
      </div>
    </Dialog>
  )
}

export function DropOverlay() {
  return (
    <div className="drop-overlay">
      <FileCode2 />
      <strong>Drop a ZIP or source files to inspect</strong>
    </div>
  )
}
