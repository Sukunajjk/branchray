import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { zipSync } from 'fflate'

const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))
const stem = name + '-' + version
const destination = 'release/'
const html = stem + '.html'
const archive = stem + '-source.zip'
const documentation = [
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'README.md',
  'ROADMAP.md',
  'THIRD_PARTY_NOTICES.md',
  'docs/banner.png',
  'docs/validation.md',
  'docs/walkthrough.gif',
  'docs/workspace.png',
]
const expected = [...documentation, 'bin/branchray.mjs', 'dist/index.html', 'package.json']
const sources = [
  ...documentation,
  '.gitattributes',
  '.github/ISSUE_TEMPLATE/bug.yml',
  '.github/ISSUE_TEMPLATE/feature.yml',
  '.github/workflows/ci.yml',
  '.gitignore',
  '.prettierrc',
  'index.html',
  'package-lock.json',
  'package.json',
  'playwright.config.ts',
  'tsconfig.json',
  'vite.config.ts',
]

async function collect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name
    if (entry.isDirectory()) await collect(path)
    else if (entry.isFile() && /\.(?:tsx?|m?js|jsx|css|php)$/.test(path)) sources.push(path)
  }
}

for (const dir of ['examples/meridian', 'scripts', 'src', 'tests']) await collect(dir)
const entries = {}
for (const path of sources.sort()) entries[stem + '/' + path] = await readFile(path)

const shell = await readFile('dist/index.html')
if (!shell.includes('<!--BRANCHRAY_PROJECT-->') || shell.includes('id="project-data"')) {
  throw Error('Build a clean report template before packaging.')
}

await mkdir(destination, { recursive: true })
const [pkg] = JSON.parse(
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      'pack',
      '--offline',
      '--ignore-scripts',
      '--json',
      '--pack-destination',
      destination,
    ],
    { encoding: 'utf8', windowsHide: true },
  ),
)
const contents = pkg.files.map((file) => file.path).sort()
if (JSON.stringify(contents) !== JSON.stringify(expected.sort())) {
  throw Error('Unexpected npm package contents: ' + contents.join(', '))
}
await writeFile(destination + html, shell)
await writeFile(destination + archive, zipSync(entries, { level: 9 }))

const sums = []
for (const path of [html, pkg.filename, archive]) {
  const bytes = await readFile(destination + path)
  sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + path)
  console.log(destination + path + ' (' + bytes.length + ' bytes)')
}
await writeFile(destination + 'SHA256SUMS.txt', sums.join('\n') + '\n')
