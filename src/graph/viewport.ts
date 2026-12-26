import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Bounds, Drawing } from './layout'

interface View {
  scale: number
  x: number
  y: number
}
const clamp = (scale: number) => Math.max(0.1, Math.min(2.25, scale))

export function useViewport(draw: (bounds: Bounds) => Drawing) {
  const element = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState<Bounds>({ width: 0, height: 0 })
  const diagram = useMemo(() => draw(bounds), [draw, bounds])
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const drag = useRef<{ x: number; y: number; view: View; id: number } | null>(null)
  const moved = useRef(false)
  const [dragging, setDragging] = useState(false)
  const fit = useCallback(() => {
    const { width: w, height: h } = bounds
    if (!w || !h) return
    const padding = diagram.narrow ? 24 : 50
    const scale = clamp(
      Math.min(
        1.14,
        (w - padding) / Math.max(1, diagram.width),
        (h - 86) / Math.max(1, diagram.height),
      ),
    )
    setView({ x: (w - diagram.width * scale) / 2, y: (h - diagram.height * scale) / 2 - 17, scale })
  }, [diagram, bounds])

  useLayoutEffect(() => {
    const box = element.current!
    function measure() {
      const width = box.clientWidth
      const height = box.clientHeight
      setBounds((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(fit, [fit])

  function zoom(factor: number, origin?: { x: number; y: number }, absolute = false) {
    const el = element.current!
    const point = origin ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 }
    setView((current) => {
      const scale = clamp(absolute ? factor : current.scale * factor)
      const ratio = scale / current.scale
      return {
        scale,
        x: point.x + (current.x - point.x) * ratio,
        y: point.y + (current.y - point.y) * ratio,
      }
    })
  }
  useEffect(() => {
    const viewport = element.current!
    function wheel(event: WheelEvent) {
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        setView((v) => ({
          ...v,
          x: v.x - (event.deltaX || event.deltaY),
          y: v.y - (event.deltaX ? event.deltaY : 0),
        }))
        return
      }
      zoom(Math.exp(-Math.max(-160, Math.min(160, event.deltaY)) * 0.0017), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      })
    }
    viewport.addEventListener('wheel', wheel, { passive: false })
    return () => viewport.removeEventListener('wheel', wheel)
  }, [])

  function begin(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1) return
    moved.current = false
    drag.current = { x: e.clientX, y: e.clientY, view, id: e.pointerId }
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || e.pointerId !== start.id || !e.buttons) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (!moved.current && Math.abs(dx) + Math.abs(dy) < 5) return
    if (!moved.current) {
      e.currentTarget.setPointerCapture(e.pointerId)
      moved.current = true
      setDragging(true)
    }
    setView({ ...start.view, x: start.view.x + dx, y: start.view.y + dy })
  }
  function end() {
    drag.current = null
    setDragging(false)
  }
  function key(e: React.KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === '+' || e.key === '=') zoom(1.16)
    else if (e.key === '-') zoom(1 / 1.16)
    else if (e.key === '0') fit()
    else if (e.key.startsWith('Arrow')) {
      const x = e.key === 'ArrowLeft' ? 48 : e.key === 'ArrowRight' ? -48 : 0
      const y = e.key === 'ArrowUp' ? 48 : e.key === 'ArrowDown' ? -48 : 0
      setView((v) => ({ ...v, x: v.x + x, y: v.y + y }))
    } else return
    e.preventDefault()
  }

  return {
    diagram,
    view,
    fit,
    zoom,
    dragging,
    handlers: {
      ref: element,
      onPointerDown: begin,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onClickCapture: (e: React.MouseEvent) => {
        if (moved.current && e.detail) e.stopPropagation()
      },
      onKeyDown: key,
    },
  }
}
