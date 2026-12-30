const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 180_000, // without a graphics card the four pictures are drawn slowly
  use: { baseURL: 'http://127.0.0.1:8080' },
  webServer: { command: 'npm start', url: 'http://127.0.0.1:8080', reuseExistingServer: true },
});
