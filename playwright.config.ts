import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 270_000,
  expect: { timeout: 45_000 },
  workers: 1,
  use: {
    screenshot: process.env.GITHUB_ACTIONS === 'true' ? 'only-on-failure' : 'off',
    baseURL: 'http://127.0.0.1:4178/fishe/',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4178 --strictPort --base /fishe/',
    url: 'http://127.0.0.1:4178/fishe/',
    reuseExistingServer: false,
  },
});
