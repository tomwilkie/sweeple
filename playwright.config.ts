import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { e2ePorts } from './e2e/ports.ts';

const { site, relay } = e2ePorts();
const baseURL = `http://127.0.0.1:${site}`;

/**
 * A state directory of its own per run, outside the checkout. A Durable Object keeps its
 * storage on disk between runs, so a fixed path means the second run finds every room already
 * holding two players and the relay answers 409 — which reads as a broken match rather than a
 * stale directory. The relay suite learned this first; the browser suite pays the same price.
 */
const relayState = mkdtempSync(join(tmpdir(), 'sweeple-e2e-'));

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
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /match\.spec\.ts/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: /match\.spec\.ts/ },
    // The two-player specs get a project of their own, because they drive two browser
    // contexts at once against the real Worker beside the site.
    { name: 'match', use: { ...devices['Desktop Chrome'] }, testMatch: /match\.spec\.ts/ },
  ],
  webServer: [
    {
      // `--host 127.0.0.1` is not optional. Without it Vite binds whatever `localhost`
      // resolves to first, which on an IPv6-first image is `::1` alone while Playwright polls
      // `127.0.0.1` — a silent 180-second timeout with no test ever running.
      command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${site} --strictPort`,
      env: { VITE_RELAY_URL: `ws://127.0.0.1:${relay}` },
      url: baseURL,
      // Reuse skips the whole command, and the command builds. A preview left running from
      // earlier would mean testing a build this run did not make (WF-7).
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 180_000,
    },
    {
      // The relay, beside the site, so the match specs play against a real Durable Object.
      command: `npx wrangler dev --config worker/wrangler.jsonc --port ${relay} --persist-to ${relayState} --var PAUSE_GRACE_MS:2000`,
      url: `http://127.0.0.1:${relay}/`,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 180_000,
    },
  ],
});
