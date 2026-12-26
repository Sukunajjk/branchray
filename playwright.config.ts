import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  reporter: 'list',
  workers: 2,
  timeout: 35000,
  use: {
    actionTimeout: 6500,
    channel: process.env.BRANCHRAY_BROWSER || 'chrome',
    viewport: { width: 1440, height: 900 },
    offline: true,
    trace: 'retain-on-failure',
  },
})
