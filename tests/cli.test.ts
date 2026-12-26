import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { fromCommit, fromDirectory } from '../src/cli/snapshots'

function run(...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'src/cli/main.ts', ...args], {
    encoding: 'utf8',
    windowsHide: true,
  })
}

test('Git comparison reads committed blobs, filters ignored files and returns CI statuses', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'branchray cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-C',
        dir,
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.autocrlf=false',
        '-c',
        'core.hooksPath=disabled-hooks',
        ...args,
      ],
      { windowsHide: true },
    )
  git('init', '-q')
  mkdirSync(join(dir, 'routes'))
  const api = join(dir, 'routes', 'api.php')
  writeFileSync(join(dir, '.gitignore'), 'ignored.ts\n')
  writeFileSync(join(dir, 'ignored.ts'), 'const ignored=true')
  writeFileSync(
    join(dir, 'index.ts'),
    "async function show(){ const r=await fetch('/api/user'); const user=await r.json(); return user.name }",
  )
  writeFileSync(api, "<?php Route::get('user',function(){ return ['name'=>'Ana']; });")
  git('add', '.')
  git('commit', '-qm', 'original')
  writeFileSync(api, "<?php Route::get('user',function(){ return ['full_name'=>'Ana']; });")
  git('commit', '-qam', 'rename')
  writeFileSync(join(dir, 'new.ts'), 'let draft=1')
  assert.equal(fromCommit(dir, 'HEAD').files.length, 2)
  assert.deepEqual(
    fromDirectory(dir).files.map((f) => f.path),
    ['index.ts', 'new.ts', 'routes/api.php'],
  )
  assert.throws(() => fromCommit(dir, '--help'), /Invalid Git revision/)
  const changed = run(dir, '--base', 'HEAD~1', '--head', 'HEAD', '--check', '--json')
  assert.equal(changed.status, 1, changed.stderr)
  const json = JSON.parse(changed.stdout)
  assert.equal(json.findings[0].path, 'name')
  assert.deepEqual(json.filesChanged, ['routes/api.php'])
  assert.ok(Array.isArray(json.graph.nodes))
  const clean = run(dir, '--base', 'HEAD', '--check', '--json')
  assert.equal(clean.status, 0, clean.stderr)
  assert.deepEqual(JSON.parse(clean.stdout).filesChanged, ['new.ts'])
  const bad = run(dir, '--base', 'HEAD', '--base-dir', dir)
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /Choose either/)
})

test('directory comparison lists files unique to each snapshot', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'branchray-report-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'index.ts'), 'export const value=1')
  const folder = resolve('examples/meridian')
  const json = run(dir, '--base-dir', folder, '--json')
  assert.equal(json.status, 0, json.stderr)
  const result = JSON.parse(json.stdout)
  assert.ok(result.filesChanged.includes('index.ts'))
  assert.ok(result.filesChanged.includes('routes/api.php'))
  assert.equal(result.base, 'Base')
})
