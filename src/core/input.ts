import { fileName, type Diagnostic, type Snapshot, type Source } from './model'

export const limits = { files: 6000, bytes: 24 * 1024 * 1024, file: 512 * 1024, zip: 80 * 1024 * 1024 }
const excluded = new Set([
  'node_modules',
  'vendor',
  'storage',
  'coverage',
  'build',
  'dist',
  'out',
  'bower_components',
  '__MACOSX',
  'bootstrap/cache',
  'public/build',
])

export function skipFolder(path: string) {
  return (
    path.split('/').some((segment) => segment.startsWith('.') || excluded.has(segment)) ||
    /(^|\/)bootstrap\/cache(\/|$)/.test(path)
  )
}

export function supported(path: string) {
  return (
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !/[:\x00-\x1f]/.test(path) &&
    !skipFolder(path) &&
    /\.(?:php|[cm]?[jt]sx?)$/.test(path) &&
    !/\.(?:blade\.php|d\.[cm]?ts|min\.js)$/.test(path)
  )
}

const decoder = new TextDecoder('utf-8', { fatal: true })

export class Sources {
  files: Source[] = []
  skipped: Diagnostic[] = []
  private paths = new Set<string>()
  private size = 0

  accept(path: string, bytes: number) {
    if (!supported(path)) return false
    if (bytes > limits.file) {
      this.skipped.push({ file: path, reason: 'File exceeds 512 KiB' })
      return false
    }
    if (this.paths.has(path)) throw Error('Duplicate source path: ' + path)
    if (this.files.length >= limits.files || this.size + bytes > limits.bytes) {
      throw Error(
        'Choose a smaller source folder. One snapshot can contain up to 6,000 files and 24 MiB of code.',
      )
    }
    return true
  }

  add(path: string, bytes: Uint8Array) {
    if (!this.accept(path, bytes.byteLength)) return
    try {
      const text = decoder.decode(bytes)
      if (text.includes('\x00')) throw Error('Binary')
      this.files.push({ path, text: text.replace(/\r\n?/g, '\n') })
      this.paths.add(path)
      this.size += bytes.byteLength
    } catch {
      this.skipped.push({ file: path, reason: 'Expected a UTF-8 text file' })
    }
  }

  finish(name: string, ref: string): Snapshot {
    if (!this.files.length)
      throw Error(
        'No supported source files found. Choose a project containing PHP, JS, JSX, TS or TSX files.',
      )
    const files = this.files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    return { name: fileName(name) || 'project', ref, files, skipped: this.skipped }
  }
}
