import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  use: {
    baseURL: 'http://localhost:5549',
    launchOptions: process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' } },
  ],
  webServer: [
    { command: 'node tests/fixtures/supabase.mjs', url: 'http://127.0.0.1:5548/health' },
    {
      command: 'npm run start -- --port 5549',
      url: 'http://localhost:5549',
      env: { SUPABASE_URL: 'http://127.0.0.1:5548', SUPABASE_PUBLISHABLE_KEY: 'local-test-key', SUPABASE_SECRET_KEY: 'local-test-server-key' },
    },
  ],
});
