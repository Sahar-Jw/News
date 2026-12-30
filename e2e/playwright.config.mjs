import { defineConfig } from '@playwright/test';

// The API (port 3001, seeded) and the site (SITE_URL) must already be running: see .github/workflows/e2e.yml
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.SITE_URL || 'http://localhost:3000', trace: 'retain-on-failure' },
});
