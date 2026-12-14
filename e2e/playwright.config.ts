import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env['CI'];

/**
 * End-to-end tests run a real browser against the real Angular app, the real API and a real
 * MySQL database (migrated and seeded with the demo users).
 *
 * Locally, start the API and the app as usual and run `npm test` here; running servers are
 * reused. In CI the two servers below are started for you.
 */
export default defineConfig({
  testDir: './tests',
  // One worker: the tests share one database and one export lock per user.
  workers: 1,
  fullyParallel: false,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm --prefix ../backend start',
      url: 'http://localhost:3000/api/health',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'npm --prefix ../frontend start',
      url: 'http://localhost:4200',
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
