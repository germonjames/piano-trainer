import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  use: { baseURL: 'http://localhost:4173/piano-trainer/', trace: 'off' },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/piano-trainer/', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
    { name: 'celular-horizontal', use: { ...devices['Pixel 7 landscape'] }, grep: /día 1: lección 1|girar/ },
    { name: 'compu', use: { viewport: { width: 1440, height: 900 } }, grep: /día 1: lección 1/ },
    { name: 'celular-chico', use: { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
})
