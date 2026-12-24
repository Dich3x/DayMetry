import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  use: {
    baseURL: 'http://127.0.0.1:4173/DayMetry/',
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: { command: 'bun run preview --host 127.0.0.1', url: 'http://127.0.0.1:4173/DayMetry/' },
})
