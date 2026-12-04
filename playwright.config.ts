import { defineConfig } from '@playwright/test';

const PORT = 4319;
const CHROMIUM = {
  browserName: 'chromium' as const,
  // Chromium no longer falls back to software WebGL by itself (plan, section 4)
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
};

// Two suites (plan, section 12): e2e runs against the test build in dist-test/, smoke against the
// usual build in dist/ served from a subdirectory. A failed test is not retried; its trace is kept.
export default defineConfig({
  outputDir: 'test-results',
  retries: 0,
  forbidOnly: true,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'e2e', testDir: 'tests/e2e', use: CHROMIUM },
    // WebKit from Playwright creates a WebGL2 context (probe of task 0.4, docs/acceptance.md);
    // Firefox from Playwright does not, it gets a page test without WebGL2 from milestone K
    { name: 'e2e-webkit', testDir: 'tests/e2e', use: { browserName: 'webkit' } },
    { name: 'smoke', testDir: 'tests/smoke', use: CHROMIUM },
    // the full-size render probe of task K.1: prints the table and numbers, not part of npm run check
    { name: 'probe', testDir: 'tests/probe', use: CHROMIUM },
    { name: 'probe-webkit', testDir: 'tests/probe', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: `node tools/serve.mjs ${String(PORT)}`,
    // / answers without either build, so a standalone npm run e2e does not wait for dist/
    url: `http://127.0.0.1:${String(PORT)}/`,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
