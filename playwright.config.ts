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
    baseURL: 'http://localhost:5179',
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
      url: 'http://localhost:4100/api/v1/health',
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        PORT: '4100',
        DATABASE_URL: TEST_DB_URL,
        CORS_ORIGIN: 'http://localhost:5179',
        APP_BASE_URL: 'http://localhost:5179',
        SESSION_SECRET: 'playwright-e2e-test-session-secret-at-least-32-chars',
      },
    },
    {
      command: 'npm run preview --workspace=frontend -- --port 5179 --strictPort',
      url: 'http://localhost:5179',
      reuseExistingServer: false,
      env: {
        VITE_API_PROXY_TARGET: 'http://localhost:4100',
      },
    },
  ],
});
