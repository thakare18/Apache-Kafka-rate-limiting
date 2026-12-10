// Root configuration: Playwright uses a real Chromium browser to enforce CORS.
// Node.js fetch alone cannot prove that the browser will allow a response.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { browserName: 'chromium', headless: true },
});
