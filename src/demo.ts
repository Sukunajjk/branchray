import type { Project } from './core/model'

const example = import.meta.glob('../examples/meridian/**/*.{php,ts,tsx,js,jsx}', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

export function demo(): Project {
  const files = Object.entries(example).map(([path, text]) => ({
    path: path.replace('../examples/meridian/', ''),
    text: text.replaceAll('\r\n', '\n'),
  }))
  const baseFiles = files.map((file) =>
    file.path.endsWith('/OrderController.php')
      ? {
          ...file,
          text: file.text.replace(
            "'reference' => $order->reference",
            "'order_number' => $order->reference",
          ),
        }
      : file,
  )
  return {
    head: { name: 'meridian-store', ref: 'feat/order-reference', files },
    base: { name: 'meridian-store', ref: 'main', files: baseFiles },
  }
}
