import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Folder,
  FolderOpen,
  ListFilter,
  PanelLeftClose,
  Search,
  X,
  GitCompareArrows,
} from 'lucide-react'
import { directory, fileName, type Endpoint, type Project, type Review } from '../core/model'
import { routeGroup } from '../core/routes'
import { FileIcon } from './icons'
import { IconButton, Verb, plural } from './common'
import type { Navigation } from './navigation'

interface Props {
  project: Project
  review: Review
  nav: Navigation
  hide: () => void
  compare: () => void
}

function groups(routes: Endpoint[]) {
  const grouped = new Map<string, Endpoint[]>()
  for (const route of routes) {
    const group = routeGroup(route)
    const items = grouped.get(group) ?? []
    items.push(route)
    grouped.set(group, items)
  }
  return Array.from(grouped.entries()).sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
  )
}

interface Tree {
  name: string
  path: string
  children: Map<string, Tree>
  files: string[]
}
function tree(files: string[]) {
  const root: Tree = { name: '', path: '', children: new Map(), files: [] }
  const folders: string[] = []
  for (const path of files) {
    let current = root
    for (const part of directory(path).split('/').filter(Boolean)) {
      const key = current.path ? current.path + '/' + part : part
      if (!current.children.has(key)) {
        current.children.set(key, { name: part, path: key, children: new Map(), files: [] })
        folders.push(key)
      }
      current = current.children.get(key)!
    }
    current.files.push(path)
  }
  return { root, folders }
}

function toggle(set: Set<string>, name: string) {
  const previous = new Set(set)
  if (set.has(name)) previous.delete(name)
  else previous.add(name)
  return previous
}

function FileList({
  folder,
  folded,
  onToggle,
  selected,
  onOpen,
  changed,
  depth = 0,
}: {
  folder: Tree
  folded: Set<string>
  onToggle: (name: string) => void
  selected?: string
  onOpen: (file: string) => void
  changed: Set<string>
  depth?: number
}) {
  const inset = 13 + depth * 13
  return (
    <>
      {[...folder.children.values()].map((item) => {
        const open = !folded.has(item.path)
        const Chevron = open ? ChevronDown : ChevronRight
        const Icon = open ? FolderOpen : Folder
        return (
          <div key={item.path}>
            <button
              className="folder"
              onClick={() => onToggle(item.path)}
              aria-expanded={open}
              style={{ paddingLeft: inset }}
            >
              <Chevron size={13} />
              <Icon size={15} />
              <span>{item.name}</span>
            </button>
            {open && (
              <FileList
                folder={item}
                folded={folded}
                onToggle={onToggle}
                selected={selected}
                onOpen={onOpen}
                changed={changed}
                depth={depth + 1}
              />
            )}
          </div>
        )
      })}
      {folder.files.map((path) => (
        <button
          key={path}
          style={{ paddingLeft: inset + 21 }}
          className={'file-item' + (path === selected ? ' current' : '')}
          title={path}
          onClick={() => onOpen(path)}
        >
          <FileIcon file={path} />
          <span>{fileName(path)}</span>
          {changed.has(path) && <i className="changed-dot" aria-label="Changed file" />}
        </button>
      ))}
    </>
  )
}

export function Explorer({ project, review, nav, hide, compare }: Props) {
  const { graph, findings, filesChanged } = review
  const [files, setFiles] = useState(!graph.routes.length)
  const [filtering, setFiltering] = useState(false)
  const [query, setQuery] = useState('')
  const [hidden, setHidden] = useState(new Set<string>())
  const [folded, setFolded] = useState(new Set<string>())
  const filter = query.trim().toLowerCase()
  const routes = useMemo(
    () =>
      groups(
        graph.routes.filter((r) => (r.name + ' ' + (r.detail ?? '')).toLowerCase().includes(filter)),
      ),
    [graph, filter],
  )
  const fileTree = useMemo(
    () => tree(project.head.files.map((f) => f.path).filter((p) => p.toLowerCase().includes(filter))),
    [project, filter],
  )
  const changed = useMemo(() => new Set(filesChanged), [filesChanged])
  const issues = useMemo(() => new Set(findings.map((f) => f.endpoint)), [findings])
  const active = nav.place.at?.file ?? graph.nodes.get(nav.place.selected)?.file
  const canCollapse = files ? folded.size < fileTree.folders.length : hidden.size < routes.length
  function fold() {
    if (files) setFolded(new Set(canCollapse ? fileTree.folders : []))
    else setHidden(new Set(canCollapse ? routes.map(([name]) => name) : []))
  }
  function filterClick() {
    setFiltering(!filtering)
    setQuery('')
  }
  const reads = findings.reduce((sum, f) => sum + f.uses.length, 0)
  return (
    <aside className="explorer" aria-label="Explorer">
      <div className="pane-header explorer-header">
        <h2>Explorer</h2>
        <IconButton
          label={filtering ? 'Clear filter' : 'Filter explorer'}
          icon={ListFilter}
          onClick={filterClick}
          className={filtering ? 'marked' : ''}
        />
        <IconButton
          label={canCollapse ? 'Collapse all' : 'Expand all'}
          icon={canCollapse ? ChevronsDownUp : ChevronsUpDown}
          onClick={fold}
        />
        <IconButton label="Hide explorer" icon={PanelLeftClose} onClick={hide} />
      </div>
      <div className="explorer-tabs">
        <button
          aria-pressed={!files}
          onClick={() => {
            setFiles(false)
            setQuery('')
          }}
        >
          Routes <span>{graph.routes.length}</span>
        </button>
        <button
          aria-pressed={files}
          onClick={() => {
            setFiles(true)
            setQuery('')
          }}
        >
          Files <span>{project.head.files.length}</span>
        </button>
      </div>
      {filtering && (
        <div className="filter-bar">
          <Search size={14} />
          <input
            autoFocus
            aria-label="Filter explorer"
            placeholder={files ? 'Filter files…' : 'Filter routes…'}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setFolded(new Set())
              setHidden(new Set())
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') filterClick()
            }}
          />
          <IconButton icon={X} label="Close filter" size={13} onClick={filterClick} />
        </div>
      )}
      <div className="explorer-scroll">
        {files ? (
          <FileList
            folder={fileTree.root}
            folded={folded}
            onToggle={(name) => setFolded(toggle(folded, name))}
            selected={active}
            onOpen={(path) => nav.openFile(path)}
            changed={changed}
          />
        ) : (
          routes.map(([name, group]) => {
            const open = !hidden.has(name)
            const Chevron = open ? ChevronDown : ChevronRight
            return (
              <div key={name} className="route-group">
                <button
                  aria-expanded={open}
                  className="group-trigger"
                  onClick={() => setHidden(toggle(hidden, name))}
                >
                  <Chevron size={14} />
                  {open ? <FolderOpen size={15} /> : <Folder size={15} />}
                  <span>{name}</span>
                  <small>{group.length}</small>
                </button>
                {open &&
                  group.map((route) => (
                    <button
                      key={route.id}
                      title={route.name}
                      className={'route-item' + (nav.place.root === route.id ? ' current' : '')}
                      aria-current={nav.place.root === route.id ? 'true' : undefined}
                      onClick={() => nav.focus(route)}
                    >
                      <Verb method={route.method} />
                      <span>{route.url}</span>
                      {issues.has(route.id) && <i className="changed-dot" aria-label="Review change" />}
                    </button>
                  ))}
              </div>
            )
          })
        )}
        {(files ? !fileTree.root.files.length && !fileTree.folders.length : !routes.length) && (
          <p className="empty-note">
            {filter ? 'No matches' : files ? 'No files' : 'No Laravel routes found'}
          </p>
        )}
      </div>
      <button
        className="review-summary"
        onClick={
          project.base ? () => nav.go({ ...nav.place, pane: 'impact', diff: undefined }) : compare
        }
      >
        <GitCompareArrows size={19} />
        <div>
          <strong>{project.base ? 'Change review' : 'Compare versions'}</strong>
          <span>
            {project.base
              ? findings.length
                ? plural(
                    reads,
                    findings.every((f) => f.kind === 'field') ? 'affected read' : 'affected call site',
                  )
                : plural(filesChanged.length, 'changed file')
              : 'Add a base snapshot'}
          </span>
        </div>
        {findings.length > 0 ? <b>{findings.length}</b> : <ChevronRight size={15} />}
      </button>
    </aside>
  )
}
