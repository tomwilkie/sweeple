import { defineConfig, devices } from '@playwright/test';
import { e2ePorts } from './e2e/ports.ts';

const { site } = e2ePorts();
const baseURL = `http://127.0.0.1:${site}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // One worker on CI: the suite brings up a build and a preview of its own.
  ...(process.env.CI ? { workers: 1 } : {}),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // `--host 127.0.0.1` is not optional. Without it Vite binds whatever `localhost`
    // resolves to first, which on an IPv6-first image is `::1` alone while Playwright polls
    // `127.0.0.1` — a silent 180-second timeout with no test ever running.
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${site} --strictPort`,
    url: baseURL,
    // Reuse skips the whole command, and the command builds. A preview left running from
    // earlier would mean testing a build this run did not make (WF-7).
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 180_000,
  },
});
