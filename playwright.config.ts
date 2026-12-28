import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 2,
  timeout: 30000,
  expect: { timeout: 4000 },
  use: {
    actionTimeout: 4500,
    baseURL: process.env.TEST_URL || 'http://127.0.0.1:4173',
    channel: process.env.CHROME_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
  webServer: process.env.TEST_URL
    ? undefined
    : { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://127.0.0.1:4173' },
})
