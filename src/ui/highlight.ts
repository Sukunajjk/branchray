import Prism from 'prismjs'
import 'prismjs/components/prism-markup-templating'
import 'prismjs/components/prism-php'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-tsx'

interface Span {
  text: string
  kind: string
}

function language(file: string) {
  if (file.endsWith('php')) return 'php'
  if (file.endsWith('tsx')) return 'tsx'
  if (file.endsWith('jsx')) return 'jsx'
  return file.endsWith('ts') ? 'typescript' : 'javascript'
}

// Keep the token text as React text nodes, including for untrusted snapshots.
export function highlight(file: string, text: string): Span[][] {
  const plain = () => text.split('\n').map((line) => [{ text: line, kind: '' }])
  if (text.length > 85000 || /[^\n]{2500}/.test(text)) return plain()
  const lines: Span[][] = [[]]
  function append(token: Prism.TokenStream, kind = '') {
    if (typeof token === 'string') {
      token.split('\n').forEach((piece, index) => {
        if (index) lines.push([])
        if (piece) lines.at(-1)!.push({ text: piece, kind })
      })
    } else if (Array.isArray(token)) {
      for (const child of token) append(child, kind)
    } else {
      const aliases = typeof token.alias === 'string' ? token.alias : token.alias?.join(' ')
      append(token.content, 'token ' + token.type + ' ' + (aliases ?? ''))
    }
  }
  try {
    append(Prism.tokenize(text, Prism.languages[language(file)]))
  } catch {
    return plain()
  }
  return lines
}
