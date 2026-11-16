import { defineConfig, devices } from '@playwright/test';

// e2e/: interaction and layout against the dev server.
// pwa/: offline, install and update checks against the production build
// (vite preview), because the service worker only exists in builds.
const DEV = 'http://127.0.0.1:5197/repmax/';
const PREVIEW = 'http://127.0.0.1:5198/repmax/';
// The app follows the device language; tests run on a Spanish device
// (the app's primary audience) unless a test sets another locale.
const locale = 'es-ES';

export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  projects: [
    { name: 'phone-chromium', testDir: 'tests/e2e', use: { ...devices['Pixel 7'], baseURL: DEV, locale } },
    { name: 'phone-webkit', testDir: 'tests/e2e', use: { ...devices['iPhone 13'], baseURL: DEV, locale } },
    { name: 'desktop-chromium', testDir: 'tests/e2e', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: DEV, locale } },
    { name: 'pwa-chromium', testDir: 'tests/pwa', fullyParallel: false, use: { ...devices['Pixel 7'], baseURL: PREVIEW, locale } },
  ],
  webServer: [
    { command: 'npm run dev -- --strictPort', url: DEV, reuseExistingServer: true },
    { command: 'npm run build && npm run preview -- --strictPort', url: PREVIEW, reuseExistingServer: false, timeout: 120_000 },
  ],
});
