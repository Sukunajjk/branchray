import { readFile, writeFile } from 'node:fs/promises'

const bundled = [
  '@babel/parser',
  '@fontsource-variable/geist',
  '@fontsource-variable/geist-mono',
  'diff',
  'fflate',
  'lucide-react',
  'php-parser',
  'prismjs',
  'react',
  'react-dom',
  'scheduler',
  'simple-icons',
]

const notices = [
  '# Third-party notices',
  'Branchray includes code, fonts and icons from the following packages.',
]
for (const name of bundled) {
  const folder = 'node_modules/' + name + '/'
  const { version, license } = JSON.parse(await readFile(folder + 'package.json', 'utf8'))
  const path = name === 'simple-icons' ? 'LICENSE.md' : 'LICENSE'
  const text = await readFile(folder + path, 'utf8')
  notices.push(
    '## ' + name + ' ' + version + ' · ' + license,
    ['~~~text', text.trim(), '~~~'].join('\n'),
  )
}

await writeFile('THIRD_PARTY_NOTICES.md', notices.join('\n\n').replaceAll('\r\n', '\n') + '\n')
