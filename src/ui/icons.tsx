import { siReact, siLaravel, siTypescript, siJavascript } from 'simple-icons'
import {
  Boxes,
  Braces,
  ShieldCheck,
  Database,
  CodeXml,
  FileCode2,
  Globe,
  Layers3,
  Box,
  SquareFunction,
  type LucideIcon,
} from 'lucide-react'
import type { Kind } from '../core/model'

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M5 4.4c0-1.1 1.19-1.78 2.15-1.23l3.77 2.19c.58.33.93.95.93 1.62v8.23l10.82-6.25a1.9 1.9 0 0 1 1.9 0l3.88 2.25a1.4 1.4 0 0 1 0 2.42L7.16 25.92A1.44 1.44 0 0 1 5 24.68V4.4Z"
        fill="#73e4c3"
      />
      <path
        d="m14.29 7.59 5.75-3.33a1 1 0 0 1 1.5.87v1.66l-7.25 4.19zM9.57 27.35l16.25-9.38v4.11a1.94 1.94 0 0 1-.96 1.67l-9.53 5.5a1.9 1.9 0 0 1-1.9 0l-3.86-1.9Z"
        fill="#3fcfa4"
      />
    </svg>
  )
}

export const colors: Record<Kind, string> = {
  component: '#6dc9f0',
  function: '#ac98f5',
  route: '#64d9ba',
  controller: '#f08e7c',
  request: '#e9b675',
  resource: '#f1a378',
  service: '#c09aed',
  model: '#76a9ff',
  table: '#7cd7cb',
  class: '#9abaf4',
  module: '#a8b4c5',
  method: '#bc97eb',
}

const symbols: Record<Kind, LucideIcon> = {
  component: CodeXml,
  function: SquareFunction,
  route: Globe,
  controller: Boxes,
  request: ShieldCheck,
  resource: Braces,
  service: Layers3,
  model: Box,
  table: Database,
  class: Boxes,
  module: FileCode2,
  method: SquareFunction,
}

export function SymbolIcon({
  kind,
  size = 17,
  color = colors[kind],
}: {
  kind: Kind
  size?: number
  color?: string
}) {
  const brand = kind === 'component' ? siReact : kind === 'controller' ? siLaravel : null
  if (brand)
    return (
      <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
        <path fill={color} d={brand.path} />
      </svg>
    )
  const Icon = symbols[kind]
  return <Icon aria-hidden="true" size={size} strokeWidth={1.7} color={color} />
}

export function FileIcon({ file, size = 16 }: { file: string; size?: number }) {
  if (file.endsWith('.php'))
    return (
      <svg aria-hidden="true" width={size + 3} height={size} viewBox="0 0 25 20">
        <ellipse cx="12.5" cy="10" rx="12" ry="7" fill="#a49ae7" />
        <text
          x="12.3"
          y="12.7"
          textAnchor="middle"
          fontFamily="Arial"
          fontStyle="italic"
          fontWeight="bold"
          fontSize="10.6"
          fill="#121524"
        >
          php
        </text>
      </svg>
    )
  if (file.endsWith('x')) return <SymbolIcon kind="component" size={size} />
  const ts = /\.([cm]?ts)$/.test(file)
  return (
    <svg aria-hidden="true" width={size - 2} height={size - 2} viewBox="0 0 24 24">
      <path d={(ts ? siTypescript : siJavascript).path} fill={ts ? '#75b3fb' : '#e6ce70'} />
    </svg>
  )
}
