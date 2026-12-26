import type { Review } from '../core/model'

function save(blob: Blob, filename: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

function svgFor(name: string) {
  const viewport = document.getElementById('flow-svg')!
  const layer = document.getElementById('flow-layer')!.cloneNode(true) as SVGGElement
  for (const el of layer.querySelectorAll('[tabindex]')) el.removeAttribute('tabindex')
  const w = Math.max(540, Math.ceil(Number(viewport.dataset.w) + 112))
  const h = Math.ceil(Number(viewport.dataset.h) + 170)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  svg.setAttribute('width', String(w))
  svg.setAttribute('height', String(h))
  const background = document.createElementNS(svg.namespaceURI, 'rect')
  background.setAttribute('width', '100%')
  background.setAttribute('height', '100%')
  background.setAttribute('fill', '#0e1219')
  function text(value: string, x: number, y: number, size: number, color: string) {
    const item = document.createElementNS(svg.namespaceURI, 'text')
    item.textContent = value
    item.setAttribute('x', String(x))
    item.setAttribute('y', String(y))
    item.setAttribute('fill', color)
    item.setAttribute('font-size', String(size))
    item.setAttribute('font-family', 'Segoe UI, Arial, sans-serif')
    item.setAttribute('font-weight', '600')
    return item
  }
  layer.setAttribute('transform', 'translate(' + (w - Number(viewport.dataset.w)) / 2 + ' 94)')
  svg.append(
    background,
    text('Branchray', 32, 42, 18, '#6ddbbf'),
    text(name.slice(0, Math.floor((w - 150) / 9)), 145, 42, 15, '#e0e4eb'),
    layer,
    text('Dashed links indicate inferred connections', 32, h - 24, 12, '#a5acb8'),
  )
  return {
    blob: new Blob([new XMLSerializer().serializeToString(svg)], {
      type: 'image/svg+xml;charset=utf-8',
    }),
    w,
    h,
  }
}

export async function exportGraph(
  type: 'svg' | 'png' | 'json',
  project: string,
  name: string,
  review: Review,
) {
  const filename =
    (project + '-' + name)
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .slice(0, 96) +
    '.' +
    type
  if (type === 'json') {
    const data = { ...review, graph: { ...review.graph, nodes: [...review.graph.nodes.values()] } }
    save(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename)
    return
  }
  const { blob, w, h } = svgFor(name)
  if (type === 'svg') return save(blob, filename)
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(2, 8000 / Math.max(w, h), Math.sqrt(20000000 / (w * h)))
    canvas.width = w * scale
    canvas.height = h * scale
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!png) throw Error('Image conversion failed')
    save(png, filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}
