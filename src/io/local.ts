import { Unzip, UnzipInflate } from 'fflate'
import { Sources, limits, supported } from '../core/input'
import type { Snapshot } from '../core/model'

export interface Selection {
  kind: 'folder' | 'zip' | 'files'
  files: File[]
}

export function archive(bytes: Uint8Array, name: string, ref: string) {
  if (bytes.byteLength > limits.zip) throw Error('Choose a ZIP archive under 80 MiB.')
  if (bytes[0] !== 80 || bytes[1] !== 75) throw Error('This file does not appear to be a ZIP archive.')
  const sources = new Sources()
  let entries = 0
  const unzip = new Unzip((entry) => {
    if (++entries > 100000) throw Error('Too many entries in this ZIP. Choose a source-only archive.')
    const path = entry.name.replaceAll('\\', '/')
    if (!sources.accept(path, entry.originalSize ?? 0)) return
    const chunks: Uint8Array[] = []
    let size = 0
    entry.ondata = (error, chunk, final) => {
      if (error) throw Error('Cannot unpack ' + path + '. Use a ZIP with Deflate or Store compression.')
      size += chunk.byteLength
      if (size > limits.file) throw Error('Oversized ZIP entry: ' + path)
      chunks.push(chunk)
      if (final) {
        if (entry.originalSize !== undefined && entry.originalSize !== size)
          throw Error('Incomplete ZIP entry: ' + path)
        const result = new Uint8Array(size)
        let offset = 0
        for (const part of chunks) {
          result.set(part, offset)
          offset += part.byteLength
        }
        sources.add(path, result)
      }
    }
    entry.start()
  })
  unzip.register(UnzipInflate)
  for (let i = 0; i < bytes.length; i += 8192)
    unzip.push(bytes.subarray(i, i + 8192), i + 8192 >= bytes.length)
  const first = sources.files[0]?.path.split('/')[0]
  const wrapped =
    first &&
    !['routes', 'database', 'app', 'resources', 'src', 'components'].includes(first) &&
    sources.files.every((file) => file.path.startsWith(first + '/'))
  if (wrapped) {
    for (const file of sources.files) file.path = file.path.slice(first.length + 1)
    for (const skip of sources.skipped)
      if (skip.file.startsWith(first + '/')) skip.file = skip.file.slice(first.length + 1)
  }
  return sources.finish(name.replace(/\.zip$/i, ''), ref)
}

export async function readLocal(selection: Selection, ref: string): Promise<Snapshot> {
  const { files, kind } = selection
  const first = files[0]
  if (!first) throw Error('The selected folder contains no supported source files.')
  if (kind === 'zip') {
    if (first.size > limits.zip) throw Error('Choose a ZIP archive under 80 MiB.')
    return archive(new Uint8Array(await first.arrayBuffer()), first.name, ref)
  }
  const sources = new Sources()
  const name = kind === 'folder' ? first.webkitRelativePath.split('/')[0] : 'Local files'
  for (const file of files) {
    const path = kind === 'folder' ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name
    if (supported(path) && sources.accept(path, file.size))
      sources.add(path, new Uint8Array(await file.arrayBuffer()))
  }
  return sources.finish(name, ref)
}
