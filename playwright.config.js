import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // No retries: a test that only passes the second time is a bug to fix, not to hide.
  retries: 0,
  // The fake Supabase runs real SQL in PGlite, which can take a few seconds on a busy machine
  // (GitHub's runners); a broken feature still fails, only a little later
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:8300',
    trace: 'retain-on-failure',
    // The service worker (sw.js) would fetch past page.route mocks, so it's off in tests;
    // tests/e2e/offline.spec.js turns it on to test working offline
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node tests/serve.mjs',
    url: 'http://localhost:8300',
    reuseExistingServer: !process.env.CI,
  },
});
