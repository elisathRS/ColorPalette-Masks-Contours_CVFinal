// @ts-check
const { defineConfig, devices } = require('@playwright/test');
const PORT = 4173;
module.exports = defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off' },
  webServer: { command: `node server.cjs`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: !process.env.CI, env: { PORT: String(PORT) } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
