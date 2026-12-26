import { memo, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { fileName, isRoute, kinds, type SymbolNode } from '../core/model'
import { SymbolIcon, colors } from '../ui/icons'
import type { Drawing as Diagram, Link, Placed } from './layout'

interface Props {
  diagram: Diagram
  selected: string
  highlighted?: number
  affected: Set<string>
  select: (node: SymbolNode) => void
  focus: (node: SymbolNode) => void
  inspect: (edge: number) => void
  labels: boolean
}

const line = '#64768e'
const accent = '#64e2bf'
const font = '"Geist", "Segoe UI", Arial, sans-serif'
const mono = '"Geist Mono", Consolas, monospace'

function labelFor(symbol: SymbolNode) {
  const [name, method] = symbol.name.split('.')
  if (method && symbol.detail?.includes('::')) return { title: name, subtitle: method + '()' }
  if (symbol.kind === 'function')
    return { title: symbol.name + '()', subtitle: fileName(symbol.file) + ':' + symbol.line }
  if (symbol.kind === 'component') return { title: symbol.name, subtitle: 'React component' }
  if (symbol.kind === 'request') return { title: symbol.name, subtitle: 'Form request' }
  if (symbol.kind === 'model') return { title: symbol.name, subtitle: 'Eloquent model' }
  if (symbol.kind === 'table') return { title: symbol.name, subtitle: 'Database table' }
  return { title: symbol.name, subtitle: kinds[symbol.kind] }
}

function elide(text: string, max: number) {
  const count = Math.floor(max)
  return text.length > count ? text.slice(0, count - 1) + '…' : text
}

function keyAction(e: React.KeyboardEvent, act: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    act()
  }
}

function Tile({
  placed,
  active,
  issue,
  narrow,
  select,
  focus,
  preview,
}: {
  placed: Placed
  active: boolean
  issue: boolean
  narrow: boolean
  preview: (id?: string) => void
} & Pick<Props, 'select' | 'focus'>) {
  const { symbol, w, h } = placed
  const { title, subtitle } = labelFor(symbol)
  const route = isRoute(symbol)
  const color = colors[symbol.kind]
  const x = -w / 2
  const y = -h / 2
  const border = active ? accent : route ? '#35655e' : '#3a4351'
  const left = narrow ? 39 : 62
  const icon = narrow ? 20 : 23
  const titleText = elide(title, (w - left - (narrow ? 8 : issue ? 32 : 12)) / (narrow ? 6.9 : 7.6))
  const subText = elide(subtitle, (w - left - (narrow && issue ? 28 : 12)) / 7)
  const verbWidth = route ? symbol.method.length * 7.5 + 14 : 0
  const verbX = x + (narrow ? 35 : 43)
  const pathText = route ? elide(symbol.url, (w - verbWidth - (narrow ? 52 : 65)) / 8.1) : ''
  const label = route ? symbol.method + ' ' + pathText : titleText + ' ' + subText
  return (
    <g
      className={'tile' + (active ? ' active' : '')}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      transform={'translate(' + placed.x + ' ' + placed.y + ')'}
      onMouseEnter={() => preview(symbol.id)}
      onMouseLeave={() => preview()}
      onClick={() => select(symbol)}
      onDoubleClick={() => focus(symbol)}
      onKeyDown={(e) => keyAction(e, () => (e.shiftKey ? focus(symbol) : select(symbol)))}
    >
      <title>
        {label + ' · ' + symbol.file + ':' + symbol.line + (issue ? ' · Affected read' : '')}
      </title>
      {active && (
        <rect
          x={x - 4}
          y={y - 4}
          width={w + 8}
          height={h + 8}
          rx="13"
          fill={accent}
          fillOpacity=".12"
        />
      )}
      <rect x={x} y={y + 3} width={w} height={h} rx="9" fill="#05070b" opacity=".5" />
      <rect
        className="tile-bg"
        x={x}
        y={y}
        width={w}
        height={h}
        rx="9"
        fill={active ? '#162f30' : route ? '#152827' : '#1b212c'}
        stroke={border}
        strokeWidth={active ? 1.65 : 1.1}
      />
      {route ? (
        <g>
          <g transform={'translate(' + (verbX - 28) + ' -9.5)'}>
            <SymbolIcon kind="route" size={19} />
          </g>
          <rect
            x={verbX}
            y={-11}
            width={verbWidth}
            height={22}
            rx={4}
            fill={accent}
            fillOpacity=".12"
          />
          <text
            x={verbX + verbWidth / 2}
            textAnchor="middle"
            y="4"
            fill={accent}
            fontFamily={mono}
            fontWeight={650}
            fontSize={12}
          >
            {symbol.method}
          </text>
          <text
            x={verbX + verbWidth + 9}
            y="4.5"
            fill="#e1edea"
            fontFamily={mono}
            fontSize={13.25}
            fontWeight={500}
          >
            {pathText}
          </text>
        </g>
      ) : (
        <g>
          {!narrow && (
            <rect x={x + 13} y={-18} width={36} height={36} rx={8} fill={color} fillOpacity=".1" />
          )}
          <g transform={'translate(' + (x + (narrow ? 10 : 19.5)) + ' ' + -icon / 2 + ')'}>
            <SymbolIcon kind={symbol.kind} size={icon} color={color} />
          </g>
          <text
            x={x + left}
            y="-3"
            fill="#f2f5fc"
            fontSize={narrow ? 13.5 : 15}
            fontWeight={585}
            letterSpacing="-.28"
          >
            {titleText}
          </text>
          <text
            x={x + left}
            y="15"
            fontSize={narrow ? 11.5 : 12.5}
            fill={active ? '#abe4d7' : '#abb6c8'}
            fontFamily={symbol.detail?.includes('::') || symbol.kind === 'function' ? mono : font}
          >
            {subText}
          </text>
          {issue && (
            <g transform={'translate(' + (w / 2 - (narrow ? 23 : 28)) + ' ' + (narrow ? 4 : -16) + ')'}>
              <TriangleAlert size={15} strokeWidth={1.9} color="#ffc06a" />
            </g>
          )}
        </g>
      )}
    </g>
  )
}

function Wire({
  link,
  active,
  onClick,
  labels,
}: {
  link: Link
  active: boolean
  onClick: () => void
  labels: boolean
}) {
  const { edge, start, path, label } = link
  const stroke = active ? accent : line
  const textWidth = edge.relation.length * 6.6 + 13
  return (
    <g
      role="button"
      aria-label={
        edge.relation + ' at ' + edge.file + ':' + edge.line + (edge.inferred ? ', inferred' : '')
      }
      tabIndex={0}
      className="wire"
      onClick={onClick}
      onKeyDown={(e) => keyAction(e, onClick)}
    >
      <title>
        {edge.relation +
          ' · ' +
          edge.file +
          ':' +
          edge.line +
          (edge.inferred ? ' · Inferred: ' + edge.inferred : '')}
      </title>
      <path d={path} fill="none" stroke="transparent" strokeWidth={16} />
      <path
        className="wire-line"
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth={active ? 1.9 : 1.6}
        markerEnd={active ? 'url(#arrow-active)' : 'url(#arrow)'}
        strokeDasharray={edge.inferred ? '5 5' : undefined}
      />
      <circle cx={start.x} cy={start.y} r="3.5" stroke={stroke} strokeWidth="1.5" fill="#10141b" />
      {labels && label && (
        <g transform={'translate(' + label.x + ' ' + label.y + ')'}>
          <rect x={-textWidth / 2} y={-10} width={textWidth} height={20} fill="#0e1219" rx="4" />
          <text
            textAnchor="middle"
            y={4}
            fontSize={12.25}
            fontWeight={460}
            fill={active ? '#88e7cd' : '#b0bbce'}
          >
            {edge.relation}
          </text>
        </g>
      )}
    </g>
  )
}

export const Drawing = memo(function Drawing({
  diagram,
  selected,
  affected,
  select,
  focus,
  inspect,
  highlighted,
  labels,
}: Props) {
  const [hovered, preview] = useState<string>()
  const target = hovered ?? selected
  return (
    <g id="flow-layer" fontFamily={font}>
      <defs>
        {['arrow', 'arrow-active'].map((id, i) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX={8}
            refY={5}
            markerWidth={8}
            markerHeight={8}
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path d="M0 0L10 5L0 10Z" fill={i ? accent : line} />
          </marker>
        ))}
      </defs>
      {diagram.links.map((link) => (
        <Wire
          key={link.index}
          link={link}
          labels={labels}
          active={
            highlighted === undefined || !!hovered
              ? link.edge.from === target || link.edge.to === target
              : link.index === highlighted
          }
          onClick={() => inspect(link.index)}
        />
      ))}
      {diagram.nodes.map((placed) => (
        <Tile
          key={placed.symbol.id}
          placed={placed}
          active={placed.symbol.id === selected}
          issue={affected.has(placed.symbol.id)}
          narrow={diagram.narrow}
          select={select}
          focus={focus}
          preview={preview}
        />
      ))}
    </g>
  )
})
