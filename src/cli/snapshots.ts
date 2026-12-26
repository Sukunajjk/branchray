import { spawnSync } from 'node:child_process'
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { limits, skipFolder, Sources, supported } from '../core/input'

function git(dir: string, args: string[], input?: string) {
  const result = spawnSync('git', ['-c', 'core.fsmonitor=false', '-C', dir, ...args], {
    input,
    maxBuffer: 42 * 1024 * 1024,
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(result.stderr.toString().trim() || 'Git command failed')
  return result.stdout
}

export function fromDirectory(folder: string, ref = 'Working tree') {
  const dir = realpathSync(folder)
  if (!statSync(dir).isDirectory()) throw Error('Choose a project directory.')
  const sources = new Sources()
  let tracked: Set<string> | undefined
  try {
    git(dir, ['rev-parse', '--is-inside-work-tree'])
    tracked = new Set(git(dir, ['ls-files', '-co', '--exclude-standard', '-z']).toString().split('\0'))
  } catch {
    // A source folder may have no Git metadata or no Git executable.
  }
  function visit(parent: string) {
    for (const item of readdirSync(join(dir, parent), { withFileTypes: true })) {
      const local = parent ? parent + '/' + item.name : item.name
      if (item.isDirectory() && !skipFolder(local)) visit(local)
      if (!item.isFile() || !supported(local) || (tracked && !tracked.has(local))) continue
      const path = join(dir, local)
      const stat = lstatSync(path)
      if (stat.isFile() && sources.accept(local, stat.size)) sources.add(local, readFileSync(path))
    }
  }
  visit('')
  return sources.finish(basename(dir), ref)
}

export function fromCommit(folder: string, ref: string) {
  const dir = resolve(folder)
  if (!ref || ref.startsWith('-') || /[\r\n\0]/.test(ref)) throw Error('Invalid Git revision')
  const commit = git(dir, ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'])
    .toString()
    .trim()
  const tree = git(dir, ['ls-tree', '-rlz', commit, '--', '.']).toString().split('\0')
  const sources = new Sources()
  const entries: { path: string; oid: string; size: number }[] = []
  let total = 0
  for (const row of tree) {
    const parts = /^100\d+ blob ([0-9a-f]+)\s+(\d+)\t(.+)$/.exec(row)
    if (!parts) continue
    const [, oid, bytes, path] = parts
    const size = Number(bytes)
    if (!sources.accept(path, size)) continue
    total += size
    if (total > limits.bytes || entries.length >= limits.files)
      throw Error('Git snapshot exceeds 24 MiB or 6,000 files.')
    entries.push({ path, oid, size })
  }
  if (entries.length) {
    const blobs = git(dir, ['cat-file', '--batch'], entries.map((entry) => entry.oid + '\n').join(''))
    let offset = 0
    for (const entry of entries) {
      const start = blobs.indexOf(10, offset) + 1
      const end = start + entry.size
      if (
        !start ||
        blobs.subarray(offset, start - 1).toString() !== entry.oid + ' blob ' + entry.size ||
        blobs[end] !== 10
      ) {
        throw Error('Incomplete Git blob: ' + entry.path)
      }
      sources.add(entry.path, blobs.subarray(start, end))
      offset = end + 1
    }
  }
  return sources.finish(basename(dir), ref)
}
