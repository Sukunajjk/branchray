import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { fileName, type CodeGraph, type Endpoint, type FieldRead } from '../core/model'
import { plural } from './common'
import { FileIcon } from './icons'
import { symbolAt, type Navigation } from './navigation'

interface Props {
  graph: CodeGraph
  route: Endpoint
  nav: Navigation
}

export function ResponseFields({ graph, route, nav }: Props) {
  const [expanded, setExpanded] = useState<string>()
  const firstReader = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    firstReader.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded])
  const byField = useMemo(() => {
    const groups = new Map<string, FieldRead[]>()
    for (const read of graph.reads) {
      if (read.route !== route.id) continue
      const reads = groups.get(read.path) ?? []
      reads.push(read)
      groups.set(read.path, reads)
    }
    return groups
  }, [graph, route])

  return (
    <div
      className="connection-list fields-list"
      aria-label={'Response fields for ' + route.name}
      role="group"
    >
      <div className="fields-route">{route.name}</div>
      {route.fields?.map(({ path, file, line }, i) => {
        const sites = byField.get(path) ?? []
        const open = expanded === path
        return (
          <div key={i}>
            <div className="connection-row">
              <button
                title={file + ':' + line}
                onClick={() =>
                  nav.go({
                    root: route.id,
                    selected: symbolAt(graph, { file, line })?.id ?? route.id,
                    pane: 'source',
                    at: { file, line },
                  })
                }
              >
                <code>{path}</code>
                <small>L{line}</small>
              </button>
              {sites.length ? (
                <button
                  className="connection-relation"
                  aria-expanded={open}
                  aria-label={plural(sites.length, 'read') + ' of ' + path}
                  onClick={() => setExpanded(open ? undefined : path)}
                >
                  {plural(sites.length, 'read')}
                  {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              ) : (
                <small>No reads found</small>
              )}
            </div>
            {open &&
              sites.map((site, j) => (
                <button
                  key={j}
                  ref={j === 0 ? firstReader : undefined}
                  className="field-reader"
                  title={site.file + ':' + site.line}
                  onClick={() =>
                    nav.go({ root: route.id, selected: site.consumer, pane: 'source', at: site })
                  }
                >
                  <FileIcon file={site.file} />
                  <span>{fileName(site.file)}</span>
                  <small>L{site.line}</small>
                </button>
              ))}
          </div>
        )
      })}
    </div>
  )
}
