import { useCallback, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  Scan,
  Minus,
  Plus,
  Maximize,
  Minimize,
  PanelLeftOpen,
  PanelRightOpen,
  Network,
  Check,
  X,
} from 'lucide-react'
import { isRoute, type CodeGraph, type SymbolNode } from '../core/model'
import { IconButton, Verb, useOutside } from '../ui/common'
import { SymbolIcon } from '../ui/icons'
import { Drawing } from './Drawing'
import { defaults, layout, type Bounds, type Neighbors, type Options } from './layout'
import { useViewport } from './viewport'

interface Props {
  graph: CodeGraph
  neighbors: Neighbors
  root: string
  selected: string
  edge?: number
  affected: Set<string>
  onSelect: (node: SymbolNode) => void
  onFocus: (node: SymbolNode) => void
  onInspect: (index: number) => void
  back?: () => void
  forward?: () => void
  expand: () => void
  expanded: boolean
  showLeft?: () => void
  showRight?: () => void
}

function Filters({
  options,
  labels,
  onLabels,
  onChange,
}: {
  options: Options
  labels: boolean
  onLabels: (value: boolean) => void
  onChange: (o: Options) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useOutside(() => setOpen(false))
  const changed =
    options.depth !== defaults.depth || options.direction !== 'both' || !options.inferred || !labels
  return (
    <div ref={ref} className="popover-holder">
      <IconButton
        icon={SlidersHorizontal}
        label="Graph settings"
        aria-expanded={open}
        className={changed ? 'marked' : ''}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div className="popover graph-options">
          <div className="menu-title">
            Graph settings
            <IconButton
              label="Close graph settings"
              icon={X}
              size={14}
              onClick={() => setOpen(false)}
            />
          </div>
          <label>
            Direction
            <select
              value={options.direction}
              onChange={(e) =>
                onChange({ ...options, direction: e.target.value as Options['direction'] })
              }
            >
              <option value="both">Both</option>
              <option value="incoming">Incoming</option>
              <option value="outgoing">Outgoing</option>
            </select>
          </label>
          <label>
            Depth
            <select
              value={options.depth}
              onChange={(e) => onChange({ ...options, depth: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 8, 12].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'step' : 'steps'}
                </option>
              ))}
            </select>
          </label>
          <button role="checkbox" aria-checked={labels} onClick={() => onLabels(!labels)}>
            Connection labels{labels && <Check />}
          </button>
          <button
            role="checkbox"
            aria-checked={options.inferred}
            onClick={() => onChange({ ...options, inferred: !options.inferred })}
          >
            Inferred links{options.inferred && <Check />}
          </button>
          <div className="inference-key">
            <span />
            Dashed links use conventions
          </div>
          <button
            className="reset"
            onClick={() => {
              onChange(defaults)
              onLabels(true)
            }}
          >
            Reset to defaults
          </button>
        </div>
      )}
    </div>
  )
}

export function Graph({
  graph,
  neighbors,
  root,
  selected,
  edge,
  affected,
  onSelect,
  onFocus,
  onInspect,
  back,
  forward,
  expand,
  expanded,
  showLeft,
  showRight,
}: Props) {
  const [options, setOptions] = useState(defaults)
  const [labels, setLabels] = useState(true)
  const draw = useCallback(
    (bounds: Bounds) => layout(graph, root, options, neighbors, bounds),
    [graph, root, options, neighbors],
  )
  const { diagram, view, fit, zoom, dragging, handlers } = useViewport(draw)
  const node = graph.nodes.get(root)
  return (
    <section className="graph-panel" aria-label="Dependency graph">
      <div className="pane-header canvas-header">
        {showLeft && <IconButton icon={PanelLeftOpen} label="Show explorer" onClick={showLeft} />}
        <div className="history">
          <IconButton icon={ArrowLeft} label="Back" onClick={back} disabled={!back} />
          <IconButton icon={ArrowRight} label="Forward" onClick={forward} disabled={!forward} />
        </div>
        <div className="divider" />
        <div className="graph-title" title={node?.name}>
          {node && isRoute(node) ? (
            <>
              <Verb method={node.method} />
              <span>{node.url}</span>
            </>
          ) : (
            <>
              {node ? <SymbolIcon kind={node.kind} /> : <Network size={16} />}
              <span>{node?.name ?? 'Graph'}</span>
            </>
          )}
        </div>
        <Filters options={options} onChange={setOptions} labels={labels} onLabels={setLabels} />
        <IconButton
          icon={expanded ? Minimize : Maximize}
          label={expanded ? 'Exit focus mode' : 'Focus mode'}
          onClick={expand}
        />
        {showRight && <IconButton icon={PanelRightOpen} label="Show inspector" onClick={showRight} />}
      </div>
      <div className="graph-space">
        <div
          className={'viewport' + (dragging ? ' dragging' : '')}
          {...handlers}
          tabIndex={0}
          role="group"
          aria-label="Interactive flow. Use arrow keys to pan, plus or minus to zoom, zero to fit."
          style={{
            backgroundPosition: view.x + 'px ' + view.y + 'px',
            backgroundSize:
              22 * Math.max(0.6, view.scale) + 'px ' + 22 * Math.max(0.6, view.scale) + 'px',
          }}
        >
          <svg
            width="100%"
            height="100%"
            aria-label="Source connections"
            id="flow-svg"
            data-w={diagram.width}
            data-h={diagram.height}
          >
            <g transform={'translate(' + view.x + ' ' + view.y + ') scale(' + view.scale + ')'}>
              <Drawing
                key={root}
                diagram={diagram}
                selected={selected}
                highlighted={edge}
                affected={affected}
                select={onSelect}
                focus={onFocus}
                inspect={onInspect}
                labels={labels}
              />
            </g>
          </svg>
          {!node && (
            <div className="empty-graph">
              <Network />
              <strong>No symbols indexed</strong>
              <span>Open a source file in the explorer or check the index notes.</span>
            </div>
          )}
        </div>
        <div className="canvas-controls">
          <IconButton
            icon={Minus}
            label="Zoom out"
            onClick={() => zoom(1 / 1.2)}
            disabled={view.scale <= 0.1}
          />
          <button className="zoom-value" title="Actual size" onClick={() => zoom(1, undefined, true)}>
            {Math.round(view.scale * 100)}%
          </button>
          <IconButton
            icon={Plus}
            label="Zoom in"
            onClick={() => zoom(1.2)}
            disabled={view.scale >= 2.25}
          />
          <div className="divider" />
          <IconButton icon={Scan} label="Fit graph" onClick={fit} />
        </div>
        <div className="canvas-meta">
          {diagram.clipped ? 'Partial view · ' : ''}
          {diagram.nodes.length} nodes
          <span /> {diagram.links.length} links
        </div>
      </div>
    </section>
  )
}
