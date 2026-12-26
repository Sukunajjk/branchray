import test from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { limits, Sources, supported } from '../src/core/input'
import { archive, readLocal } from '../src/io/local'

test('only supported source paths are read', () => {
  for (const path of [
    '../index.php',
    '/name.php',
    'C:/a.ts',
    'app/.hidden.ts',
    '.git/test.ts',
    'vendor/lib.php',
    'bootstrap/cache/opt.php',
    'node_modules/test.js',
    'app.blade.php',
    'type.d.ts',
    'prod.min.js',
    '.env',
  ]) {
    assert.equal(supported(path), false, path)
  }
  for (const path of ['api.ts', 'example.mjs', 'app/Model.php', 'src/routes.jsx', 'tests/ui.tsx'])
    assert.ok(supported(path))
})

test('enforces input limits, normalizes UTF-8 text and reports skipped files', () => {
  const src = new Sources()
  src.add('good.js', strToU8('one\r\ntwo\rthree'))
  src.add('bad.php', new Uint8Array([255]))
  src.add('null.ts', new Uint8Array([0]))
  assert.equal(src.accept('big.js', limits.file + 1), false)
  assert.equal(src.skipped.length, 3)
  assert.equal(src.files[0].text, 'one\ntwo\nthree')
  assert.throws(() => src.add('good.js', strToU8('duplicate')), /Duplicate/)
  const many = new Sources()
  for (let i = 0; i < limits.files; i++) many.add(i + '.ts', new Uint8Array())
  assert.throws(() => many.accept('overflow.ts', 0), /6,000/)
  const full = new Sources()
  const bytes = new Uint8Array(limits.file).fill(32)
  for (let i = 0; i < limits.bytes / limits.file; i++) full.add(i + '.ts', bytes)
  assert.throws(() => full.accept('overflow.ts', 1), /24 MiB/)
})

test('ZIP imports handle store, deflate, wrapped projects, diagnostics and invalid files', () => {
  for (const level of [0, 6] as const) {
    const data = zipSync(
      {
        'repo/routes/api.php': strToU8('<?php'),
        'repo/src/component.tsx': strToU8('export const n=3'),
        'repo/vendor/site.php': strToU8('ignore'),
        'repo/data.ts': new Uint8Array([255]),
      },
      { level },
    )
    const snapshot = archive(data, 'project.zip', 'Base')
    assert.equal(snapshot.name, 'project')
    assert.equal(snapshot.ref, 'Base')
    assert.deepEqual(
      snapshot.files.map((f) => f.path),
      ['routes/api.php', 'src/component.tsx'],
    )
    assert.equal(snapshot.skipped?.[0].file, 'data.ts')
  }
  assert.throws(() => archive(strToU8('invalid'), 'bad.zip', 'HEAD'), /ZIP/)
  assert.throws(
    () => archive(zipSync({ 'readme.txt': strToU8('text') }), 'empty.zip', 'HEAD'),
    /No supported/,
  )
})

test('loose local inputs ignore unrelated files and normalize line endings', async () => {
  const snapshot = await readLocal(
    { kind: 'files', files: [new File(['let n=1\r\n'], 'app.ts'), new File(['skip'], 'data.txt')] },
    'Local',
  )
  assert.deepEqual(snapshot.files, [{ path: 'app.ts', text: 'let n=1\n' }])
})
