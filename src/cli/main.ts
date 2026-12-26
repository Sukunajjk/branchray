import { parseArgs } from 'node:util'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { review } from '../core/review'
import type { Project } from '../core/model'
import { fromCommit, fromDirectory } from './snapshots'

const usage =
  'Branchray · React + Laravel code explorer\n\n' +
  '  branchray [folder] [--base REF | --base-dir PATH] [--head REF]\n' +
  '            [--out report.html | --json] [--check]\n\n' +
  '  --base REF       Compare with a local Git revision, e.g. main or HEAD~1\n' +
  '  --base-dir PATH  Compare with a second source directory\n' +
  '  --head REF       Index a Git revision instead of the working tree\n' +
  '  --out PATH       Write an offline HTML report (default branchray.html)\n' +
  '  --json           Print a JSON graph and review to stdout\n' +
  '  --check          Exit 1 for findings, 0 for none, 2 for input errors\n' +
  '  --help           Show this help\n\n' +
  'HTML reports embed the selected source files, including the base snapshot.\n'

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      check: { type: 'boolean' },
      out: { type: 'string', short: 'o' },
      base: { type: 'string' },
      'base-dir': { type: 'string' },
      head: { type: 'string' },
    },
  })
  if (values.help) return process.stdout.write(usage)
  if (positionals.length > 1) throw Error('Expected one project directory. See --help.')
  if (values.base && values['base-dir']) throw Error('Choose either --base or --base-dir.')
  if (values.json && values.out) throw Error('Choose either --json or --out.')
  const folder = positionals[0] ?? '.'
  const project: Project = {
    head: values.head ? fromCommit(folder, values.head) : fromDirectory(folder),
    base: values.base
      ? fromCommit(folder, values.base)
      : values['base-dir']
        ? fromDirectory(values['base-dir'], 'Base')
        : undefined,
  }
  const result = review(project)
  const { graph, findings } = result
  if (values.json) {
    const output = {
      ...result,
      graph: { ...graph, nodes: [...graph.nodes.values()] },
      head: project.head.ref,
      base: project.base?.ref,
    }
    process.stdout.write(JSON.stringify(output, null, 2) + '\n')
  } else {
    const out = resolve(values.out ?? 'branchray.html')
    if (!/\.html?$/i.test(out)) throw Error('The report path must end in .html or .htm.')
    const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8')
    const marker = '<!--BRANCHRAY_PROJECT-->'
    if (!html.includes(marker)) throw Error('Report template is missing its data slot.')
    const json = JSON.stringify(project).replaceAll('<', '\\u003c')
    writeFileSync(
      out,
      html.replace(
        marker,
        () => '<script type="application/json" id="project-data">' + json + '</script>',
      ),
    )
    console.log('Saved ' + out + ' with embedded source.')
    console.log(
      graph.nodes.size +
        ' symbols · ' +
        graph.routes.length +
        ' routes · ' +
        findings.length +
        ' findings · ' +
        graph.diagnostics.length +
        ' index notes',
    )
    for (const finding of findings) {
      console.log(
        'Removed ' +
          (finding.path ?? finding.endpoint) +
          ' · ' +
          (graph.nodes.get(finding.endpoint)?.name ?? 'endpoint'),
      )
      for (const use of finding.uses) console.log('  ' + use.file + ':' + use.line)
    }
  }
  if (values.check && findings.length) process.exitCode = 1
}
try {
  main()
} catch (error) {
  console.error('Branchray: ' + (error instanceof Error ? error.message : String(error)))
  process.exitCode = 2
}
