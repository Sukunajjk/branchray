import { Code2, GitCompareArrows, PanelRightClose, Maximize2, Minimize2 } from 'lucide-react'
import type { Project, Review } from '../core/model'
import type { Neighbors } from '../graph/layout'
import type { Navigation } from './navigation'
import { IconButton } from './common'
import { SourcePane } from './Source'
import { ImpactPane } from './Impact'

interface Props {
  project: Project
  review: Review
  nav: Navigation
  neighbors: Neighbors
  hide: () => void
  maximize: () => void
  wide: boolean
  compare: () => void
  notify: (message: string) => void
}

export function Inspector(props: Props) {
  const { review, nav, hide, maximize, wide } = props
  const { place, go } = nav
  return (
    <aside className="inspector" aria-label="Inspector">
      <div className="pane-header inspector-header">
        <button
          className="tab"
          aria-pressed={place.pane === 'source'}
          onClick={() => go({ ...place, pane: 'source' })}
        >
          <Code2 size={16} />
          Source
        </button>
        <button
          className="tab"
          aria-pressed={place.pane === 'impact'}
          onClick={() => go({ ...place, pane: 'impact', diff: undefined })}
        >
          <GitCompareArrows size={15} />
          Impact{!!review.findings.length && <span>{review.findings.length}</span>}
        </button>
        <div className="spacer" />
        <IconButton
          label={wide ? 'Restore inspector' : 'Expand inspector'}
          icon={wide ? Minimize2 : Maximize2}
          size={15}
          onClick={maximize}
        />
        <IconButton label="Hide inspector" icon={PanelRightClose} onClick={hide} />
      </div>
      {place.pane === 'source' ? <SourcePane {...props} /> : <ImpactPane {...props} />}
    </aside>
  )
}
