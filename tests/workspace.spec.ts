import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const url = pathToFileURL(resolve('dist/index.html')).href
const errors = new WeakMap<Page, string[]>()
function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

test.beforeEach(async ({ page }) => {
  const messages: string[] = []
  errors.set(page, messages)
  page.on('pageerror', (error) => messages.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) messages.push('Network request ' + request.url())
  })
  await page.goto(url)
  await expect(page.locator('.tile')).toHaveCount(9)
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

test('offline worker indexes the bundled demo and exposes graph labels and stats', async ({ page }) => {
  await expect(page).toHaveTitle('meridian-store · Branchray')
  await expect(page.locator('.status')).toContainText('63 symbols')
  await expect(page.locator('.route-item')).toHaveCount(12)
  await expect(page.locator('.wire')).toHaveCount(8)
  await expect(page.locator('.tile.active')).toHaveAccessibleName(/OrderController/)
  await expect(page.locator('.code-line.changed.current')).toHaveAttribute('data-line', '28')
  await expect(page.locator('.source-issue')).toContainText('order_number')
  await page.getByTitle('Index details').click()
  await expect(page.getByRole('dialog')).toContainText('Matched HTTP calls')
  await page.keyboard.press('Escape')
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toContainText('Focus graph')
})

test('source, release diff, base and surviving reads link back to the same field', async ({ page }) => {
  await page.locator('.source-issue').click()
  await expect(page.locator('.finding h3')).toHaveText('order_number')
  await expect(page.locator('.read-site mark')).toHaveCount(2)
  await page.locator('.read-site').first().click()
  await expect(page.locator('.filename')).toContainText('CheckoutForm.tsx')
  await expect(page.locator('.code-line.current')).toContainText('order.order_number')
  await button(page, 'Back').click()
  await page.getByTitle('Inspect base source').click()
  await expect(page.locator('.filename b')).toHaveText('Base')
  await expect(page.locator('.code-line.current')).toContainText("'order_number'")
  await button(page, 'Return to change review').click()
  await page.getByTitle('Inspect current source').click()
  await expect(page.locator('.code-line.current')).toContainText("'reference'")
  await page.keyboard.press('i')
  await page.locator('.changed-files button').click()
  await expect(page.locator('.diff-content .minus')).toContainText('order_number')
  await expect(page.locator('.diff-content .plus')).toContainText('reference')
  await button(page, 'All changes').click()
  await expect(page.locator('.impact-scroll')).toBeVisible()
})

test('response fields navigate to producer lines and to a destructured React read', async ({
  page,
}) => {
  await page.getByRole('button', { name: /^Response fields/ }).click()
  await expect(page.locator('.fields-list .connection-row')).toHaveCount(4)
  await page.locator('.fields-list').getByText('reference', { exact: true }).click()
  await expect(page.locator('.code-line.current')).toHaveAttribute('data-line', '28')
  await button(page, '1 read of total').click()
  await expect(page.locator('.field-reader')).toBeInViewport()
  await page.locator('.field-reader').click()
  await expect(page.locator('.filename')).toContainText('QuickBuyButton.tsx')
  await expect(page.locator('.code-line.current')).toContainText('order_number, total')
})

test('filtering, file navigation, symbols, line jumps and history', async ({ page }) => {
  await button(page, 'Filter explorer').click()
  await page.getByRole('textbox', { name: 'Filter explorer' }).fill('PATCH')
  await expect(page.locator('.route-item')).toHaveCount(1)
  await page.locator('.route-item').click()
  await expect(page.locator('.graph-title')).toContainText('/api/orders/{order}')
  await button(page, 'Clear filter').click()
  await page.getByRole('button', { name: /^Files/ }).click()
  await button(page, 'Collapse all').click()
  await expect(page.locator('.file-item')).toHaveCount(0)
  await button(page, 'Expand all').click()
  await page.locator('.file-item').getByText('OrderService.php').click()
  await button(page, 'File symbols').click()
  await page.locator('.outline').getByText('OrderService.place').click()
  await expect(page.locator('.graph-title')).toHaveText('OrderService.place')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('CheckoutForm.tsx:11')
  await page.keyboard.press('Enter')
  await expect(page.locator('.code-line.current')).toHaveAttribute('data-line', '11')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.locator('.graph-title')).toHaveText('OrderService.place')
  await button(page, 'Forward').click()
  await expect(page.locator('.filename')).toContainText('CheckoutForm.tsx')
})

test('graph navigation, inferred links, direction, zoom, panning and focus mode', async ({ page }) => {
  await page.locator('.wire').filter({ hasText: 'handles' }).click()
  await expect(page.locator('.evidence')).toContainText('handles')
  await page.locator('.tile').filter({ hasText: 'CheckoutForm' }).click()
  await expect(page.locator('.code-line.current')).toHaveAttribute('data-line', '11')
  await button(page, 'Graph settings').click()
  await page.getByRole('checkbox', { name: 'Inferred links' }).click()
  await expect(page.locator('.tile')).toHaveCount(8)
  await page.getByLabel('Direction').selectOption('incoming')
  await expect(page.locator('.tile')).toHaveCount(4)
  await page.getByLabel('Depth').selectOption('1')
  await expect(page.locator('.tile')).toHaveCount(2)
  await button(page, 'Reset to defaults').click()
  await button(page, 'Close graph settings').click()
  const zoom = page.locator('.zoom-value')
  const original = await zoom.innerText()
  await button(page, 'Zoom in').click()
  await expect(zoom).not.toHaveText(original)
  await button(page, 'Fit graph').click()
  await expect(zoom).toHaveText(original)
  const layer = page.locator('#flow-svg>g')
  const transform = await layer.getAttribute('transform')
  await page.mouse.move(324, 230)
  await page.mouse.down()
  await page.mouse.move(380, 280, { steps: 4 })
  await page.mouse.up()
  expect(await layer.getAttribute('transform')).not.toBe(transform)
  await page.keyboard.press('0')
  await expect(layer).toHaveAttribute('transform', transform!)
  await button(page, 'Focus mode').click()
  await expect(page.locator('.inspector')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.inspector')).toBeVisible()
  await page.locator('.tile').filter({ hasText: 'createOrder' }).dblclick()
  await expect(page.locator('.graph-title')).toContainText('createOrder')
})

test('SVG, PNG and JSON downloads contain the current graph or full project', async ({ page }) => {
  for (const type of ['SVG', 'PNG', 'JSON']) {
    await button(page, 'Export').click()
    const pending = page.waitForEvent('download')
    await page.locator('.export-options').getByText(type, { exact: true }).click()
    const download = await pending
    const data = readFileSync(await download.path())
    expect(download.suggestedFilename()).toMatch(new RegExp(type.toLowerCase() + '$'))
    if (type === 'SVG') {
      expect(data.toString()).toContain('OrderController')
      expect(data.toString()).not.toContain('tabindex')
    } else if (type === 'PNG') {
      expect(data.subarray(1, 4).toString()).toBe('PNG')
      expect(data.readUInt32BE(16)).toBeGreaterThan(500)
    } else {
      const json = JSON.parse(data.toString())
      expect(json.graph.nodes).toHaveLength(63)
      expect(json.findings[0].uses).toHaveLength(2)
      expect(json).not.toHaveProperty('head.files')
    }
  }
})

test('responsive workspace keeps the complete demo in view and panels navigable', async ({ page }) => {
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1280, 720],
    [1081, 720],
    [820, 1024],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(async () =>
        page.locator('.viewport').evaluate((el) => {
          const outer = el.getBoundingClientRect()
          return [...el.querySelectorAll('.tile')].every((tile) => {
            const box = tile.getBoundingClientRect()
            return (
              box.top >= outer.top &&
              box.right <= outer.right &&
              box.left >= outer.left &&
              box.bottom <= outer.bottom - 45
            )
          })
        }),
      )
      .toBeTruthy()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const tabs = page.locator('.mobile-tabs')
  await tabs.getByText('Explorer').click()
  await page.locator('.route-item').first().click()
  await expect(page.locator('.graph-title')).toContainText('/api/orders')
  await tabs.getByText('Source').click()
  await expect(page.locator('.code-scroll')).toBeVisible()
  await tabs.getByText('Impact').click()
  await page.locator('.read-site').last().click()
  await expect(page.locator('.filename')).toContainText('QuickBuyButton.tsx')
  await tabs.getByText('Index').click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('accessibility audits of workspace, impact, search, import and mobile graph', async ({ page }) => {
  test.setTimeout(75000)
  const audit = async (name: string) => {
    const result = await new AxeBuilder({ page }).setLegacyMode(true).analyze()
    const issues = result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])
    expect.soft(issues, name).toEqual([])
  }
  await audit('source')
  await page.locator('.review-summary').click()
  await audit('impact')
  await page.keyboard.press('Control+k')
  await audit('search')
  await page.keyboard.press('Escape')
  await button(page, 'Open project').click()
  await audit('open')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await audit('mobile')
})
