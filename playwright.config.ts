import { defineConfig, devices } from '@playwright/test';
import { env } from './config/env';

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: env.retries,
  workers: env.workers,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: 'test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['json', { outputFile: 'reports/playwright-results.json' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
  ],
  use: {
    baseURL: env.baseURL,
    // The site marks test hooks with data-qa, so getByTestId() reads that attribute.
    testIdAttribute: 'data-qa',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'api', testDir: './tests/api' },
    { name: 'ui', testDir: './tests/ui', use: { ...devices['Desktop Chrome'] } },
    { name: 'integration', testDir: './tests/integration', use: { ...devices['Desktop Chrome'] } },
    // Controlled fault-injection targets. In their normal state they pass; the faults are applied on purpose (docs/fault-injection.md).
    { name: 'fi', testDir: './tests/fault-injection', use: { ...devices['Desktop Chrome'] } },
    // Unit tests of the RCA tooling: no browser and no site traffic.
    { name: 'rca', testDir: './tests/rca' },
  ],
});
