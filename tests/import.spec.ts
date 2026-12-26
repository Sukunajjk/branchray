import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { zipSync, strToU8 } from 'fflate'

const app = pathToFileURL(resolve('dist/index.html')).href
const api = (field: string) =>
  "<?php Route::get('user',function(){ return ['" + field + "'=>'Ana']; });"
const react =
  "export async function Profile(){const r=await fetch('/api/user'); const user=await r.json(); return <h1>{user.name}</h1>}"
function archive(field: string) {
  const buffer = Buffer.from(
    zipSync({ 'repo/routes/api.php': strToU8(api(field)), 'repo/Profile.tsx': strToU8(react) }),
  )
  return { name: field + '.zip', mimeType: 'application/zip', buffer }
}

test('ZIP comparison tracks a removed field in the current client and recovers from an invalid ZIP', async ({
  page,
}) => {
  await page.goto(app)
  await expect(page.locator('.tile')).toHaveCount(9)
  await page.keyboard.press('Control+o')
  const open = page.getByRole('button', { name: 'Open project' })
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Current version ZIP').setInputFiles(archive('display_name'))
  await dialog.getByRole('switch').click()
  await dialog.getByLabel('Base version ZIP').setInputFiles(archive('name'))
  await dialog.getByRole('button', { name: 'Compare', exact: true }).click()
  await expect(page).toHaveTitle('display_name · Branchray')
  await page.locator('.review-summary').click()
  await expect(page.locator('.finding h3')).toHaveText('name')
  await expect(page.locator('.read-site')).toContainText('Profile.tsx')
  await open.click()
  await dialog
    .getByLabel('Current version ZIP')
    .setInputFiles({ ...archive('bad'), buffer: Buffer.from('bad') })
  await dialog.getByRole('button', { name: 'Open project' }).click()
  await expect(dialog).toContainText('ZIP archive')
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page).toHaveTitle('display_name · Branchray')
  await expect(page.locator('.finding h3')).toHaveText('name')
})

test('folder import works without a baseline and can reopen the demo', async ({ page }) => {
  await page.goto(app)
  await page.getByRole('button', { name: 'Open project' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Current version folder').setInputFiles(resolve('examples/meridian'))
  await dialog.getByRole('button', { name: 'Open project' }).click()
  await expect(page).toHaveTitle('meridian · Branchray')
  await expect(page.locator('.status')).toContainText('63 symbols')
  await page.keyboard.press('i')
  await page.getByText('Choose base snapshot').click()
  await expect(dialog.getByRole('switch')).toBeChecked()
  await dialog.getByText('Load demo').click()
  await expect(page).toHaveTitle('meridian-store · Branchray')
})

test('bundled CLI writes a working offline report with escaped embedded source', async ({
  page,
}, info) => {
  const dir = info.outputPath('input')
  const out = info.outputPath('report.html')
  mkdirSync(join(dir, 'routes'), { recursive: true })
  // Give the fixture its own Git root because the parent repository ignores test-results.
  execFileSync('git', ['init', '-q', dir], { windowsHide: true })
  const special = "// </script><h1>source</h1> $& $' ☃"
  writeFileSync(join(dir, 'routes', 'api.php'), api('name'))
  writeFileSync(join(dir, 'Profile.tsx'), react + '\n' + special)
  execFileSync(process.execPath, ['bin/branchray.mjs', dir, '--out', out], { windowsHide: true })
  await page.goto(pathToFileURL(out).href)
  await expect(page).toHaveTitle('input · Branchray')
  await expect(page.locator('.route-item')).toHaveCount(1)
  await page.locator('.tile').filter({ hasText: 'Profile' }).click()
  await expect(page.locator('.code-scroll')).toContainText(special)
  await expect(page.getByRole('heading', { name: 'source', exact: true })).toHaveCount(0)
})
