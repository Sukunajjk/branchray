import { useLayoutEffect, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileDiff,
  GitCompareArrows,
} from 'lucide-react'
import { diffLines } from 'diff'
import { fileName, type Finding, type Location, type Project, type Review } from '../core/model'
import { FileIcon, SymbolIcon } from './icons'
import { IconButton, plural } from './common'
import { symbolAt, type Navigation } from './navigation'

interface Props {
  project: Project
  review: Review
  nav: Navigation
  compare: () => void
}

function lineText(at: Location, files: Project['head']['files']) {
  return files
    .find((f) => f.path === at.file)
    ?.text.split('\n')
    [at.line - 1]?.trim()
}

function FileDiffView({ project, path, nav }: Pick<Props, 'project' | 'nav'> & { path: string }) {
  const diff = useMemo(() => {
    const before = project.base?.files.find((f) => f.path === path)?.text ?? ''
    const after = project.head.files.find((f) => f.path === path)?.text ?? ''
    const changes = diffLines(before, after, { maxEditLength: 1600, timeout: 500 })
    if (!changes) return
    let old = 1
    let current = 1
    return changes.flatMap((change) => {
      const lines = change.value.split('\n')
      if (lines.at(-1) === '') lines.pop()
      return lines.map((text, i) => ({
        text,
        i,
        count: lines.length,
        removed: change.removed,
        added: change.added,
        old: change.added ? undefined : old++,
        current: change.removed ? undefined : current++,
      }))
    })
  }, [project, path])
  return (
    <>
      <div className="source-toolbar diff-heading">
        <IconButton
          icon={ArrowLeft}
          label="All changes"
          onClick={() => nav.go({ ...nav.place, diff: undefined })}
        />
        <FileIcon file={path} />
        <span title={path}>{fileName(path)}</span>
      </div>
      <div className="diff-scroll">
        {!diff ? (
          <p className="empty-note">This diff is too large for inline review.</p>
        ) : (
          <div className="diff-content">
            {diff.map((line, index) => {
              if (
                !line.removed &&
                !line.added &&
                line.count > 12 &&
                line.i > 3 &&
                line.i < line.count - 4
              ) {
                return line.i === 4 ? (
                  <div key={index} className="omitted">
                    {line.count - 8} unchanged lines
                  </div>
                ) : null
              }
              return (
                <button
                  key={index}
                  className={line.removed ? 'minus' : line.added ? 'plus' : ''}
                  onClick={() =>
                    line.current
                      ? nav.openFile(path, line.current)
                      : nav.go({
                          ...nav.place,
                          selected: '',
                          at: { file: path, line: line.old! },
                          base: true,
                          pane: 'source',
                        })
                  }
                >
                  <span>{line.old}</span>
                  <span>{line.current}</span>
                  <b>{line.removed ? '−' : line.added ? '+' : ' '}</b>
                  <code>{line.text}</code>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}

function excerpt(text: string | undefined, path?: string) {
  const key = path?.split('.').at(-1)
  if (!text || !key) return text
  const i = text.indexOf(key)
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark>{key}</mark>
      {text.slice(i + key.length)}
    </>
  )
}

function FindingView({
  finding,
  project,
  review,
  nav,
  index,
}: Omit<Props, 'compare'> & { finding: Finding; index: number }) {
  const { graph } = review
  const route = graph.nodes.get(finding.endpoint)
  const root = route?.id ?? nav.place.root
  const { before, after, uses } = finding
  return (
    <article id={'finding-' + index} className="finding">
      <div className="finding-heading">
        <AlertTriangle size={17} />
        {finding.kind === 'field' ? 'Removed response field' : 'Removed endpoint'}
      </div>
      <h3>{finding.path ?? finding.endpoint}</h3>
      {route && (
        <button className="finding-route" onClick={() => nav.focus(route)}>
          {route.name}
          <ChevronRight size={14} />
        </button>
      )}
      <div className="diff-file">
        <FileIcon file={before.file} />
        {fileName(before.file)}
        <span>:{before.line}</span>
      </div>
      <div className="change-sample">
        <button
          className="minus"
          title="Inspect base source"
          onClick={() => nav.go({ root, selected: '', at: before, base: true, pane: 'source' })}
        >
          <b>−</b>
          <code>{excerpt(lineText(before, project.base!.files), finding.path)}</code>
        </button>
        {after && (
          <button
            className="plus"
            title="Inspect current source"
            onClick={() =>
              nav.go({ root, selected: symbolAt(graph, after)?.id ?? root, at: after, pane: 'source' })
            }
          >
            <b>+</b>
            <code>{lineText(after, project.head.files)}</code>
          </button>
        )}
      </div>
      <h4>{plural(uses.length, finding.kind === 'field' ? 'affected read' : 'affected request')}</h4>
      {uses.map((use, i) => {
        const node = graph.nodes.get(use.consumer)
        if (!node) return null
        return (
          <button
            className="read-site"
            key={i}
            onClick={() =>
              nav.go({ root: route?.id ?? node.id, selected: node.id, at: use, pane: 'source' })
            }
          >
            <span>
              <SymbolIcon kind={node.kind} />
              <strong title={use.file}>{fileName(use.file)}</strong>
              <small>L{use.line}</small>
              <ChevronRight size={14} />
            </span>
            <code>{excerpt(lineText(use, project.head.files), finding.path)}</code>
          </button>
        )
      })}
    </article>
  )
}

export function ImpactPane({ project, review, nav, compare }: Props) {
  const { base, head } = project
  const { finding, diff } = nav.place
  useLayoutEffect(() => {
    if (finding !== undefined && !diff)
      document.getElementById('finding-' + finding)?.scrollIntoView({ block: 'nearest' })
  }, [finding, diff])
  if (!base)
    return (
      <section className="empty-state">
        <GitCompareArrows />
        <strong>Compare two versions</strong>
        <p>
          Add the previous version of your project to check removed endpoints and response fields
          against current client code.
        </p>
        <button className="primary" onClick={compare}>
          Choose base snapshot
        </button>
      </section>
    )
  if (nav.place.diff) return <FileDiffView project={project} path={nav.place.diff} nav={nav} />
  return (
    <div className="impact-scroll">
      <button className="compare-refs" onClick={compare} title="Change snapshots">
        <GitCompareArrows size={16} />
        <span>{base.ref}</span>
        <ArrowRight size={13} />
        <span>{head.ref}</span>
      </button>
      <p className="review-counts">
        {plural(review.routesChecked, 'route')} compared ·{' '}
        {plural(review.fieldsChecked, 'response field')} checked
      </p>
      {!review.findings.length && (
        <div className="no-findings">
          <CheckCircle2 size={20} />
          <strong>{review.routesChecked ? 'No affected reads found' : 'No comparable routes'}</strong>
        </div>
      )}
      {review.findings.map((finding, i) => (
        <FindingView key={i} index={i} finding={finding} review={review} project={project} nav={nav} />
      ))}
      <div className="changed-files">
        <h4>
          <FileDiff size={16} />
          {plural(review.filesChanged.length, 'changed file')}
        </h4>
        {review.filesChanged.map((path) => (
          <button key={path} title={path} onClick={() => nav.go({ ...nav.place, diff: path })}>
            <FileIcon file={path} />
            <span>{fileName(path)}</span>
            <ChevronRight size={14} />
          </button>
        ))}
      </div>
    </div>
  )
}
