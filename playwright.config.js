import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.js',
  workers: 1,
  timeout: 20000,
  use: {
    baseURL: 'http://127.0.0.1:8090',
    timezoneId: 'Asia/Kathmandu',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: { command: 'node tools/serve.js 8090', url: 'http://127.0.0.1:8090', stderr: 'ignore' },
});
