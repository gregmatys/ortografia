import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser', timeout: 60000, workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { browserName: 'webkit', actionTimeout: 10000, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
});
