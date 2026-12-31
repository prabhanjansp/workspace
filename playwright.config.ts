import { defineConfig, devices } from '@playwright/test';

const TEST_DB_URL =
  process.env.DATABASE_URL_TEST ||
  process.env.DATABASE_URL ||
  'postgresql://workspace:workspace_dev_password@localhost:5433/workspace_test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node backend/dist/server.js',
      url: 'http://localhost:4000/api/v1/health',
      reuseExistingServer: !process.env.CI,
      env: {
        NODE_ENV: 'test',
        PORT: '4000',
        DATABASE_URL: TEST_DB_URL,
        CORS_ORIGIN: 'http://localhost:5173',
        APP_BASE_URL: 'http://localhost:5173',
        SESSION_SECRET: 'playwright-e2e-test-session-secret-at-least-32-chars',
      },
    },
    {
      command: 'npm run preview --workspace=frontend -- --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
