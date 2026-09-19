/**
 * Runs the relay suite against a real Worker under `wrangler dev`.
 *
 * **Each run gets a `--persist-to` path of its own.** A Durable Object keeps its storage on
 * disk between runs, so the suite would pass once and then fail identically on rooms that are
 * already full — and a green relay suite proves nothing if it has been run twice against the
 * same rooms.
 *
 * The grace an abandoned pause lapses after is the one thing the relay takes from its
 * environment, because a test suite cannot wait two minutes for one.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * A port the operating system says is free, rather than a fixed one. Two checkouts running
 * the suite at once would meet on a fixed port, and so would a `wrangler dev` a previous run
 * left behind — which fails with "Address already in use" and reads like a broken relay
 * (WF-7, applied to the Worker rather than the site).
 */
function freePort() {
  return new Promise((found, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => found(port));
    });
  });
}

const PORT = Number(process.env.SWEEPLE_RELAY_PORT ?? (await freePort()));
const GRACE_MS = 1_500;

const persistTo = mkdtempSync(join(tmpdir(), 'sweeple-relay-'));

function stop(code) {
  relay.kill('SIGTERM');
  try {
    rmSync(persistTo, { recursive: true, force: true });
  } catch {
    // A temp directory that will not go is not a reason to fail the run.
  }
  process.exit(code);
}

async function answering(url, until) {
  while (Date.now() < until) {
    try {
      const response = await fetch(url);
      // 426 is the relay saying it takes WebSockets only, which means it is up.
      if (response.status === 426 || response.ok) return true;
    } catch {
      // Not yet.
    }
    await new Promise((wake) => setTimeout(wake, 200));
  }
  return false;
}

const relay = spawn(
  'npx',
  [
    'wrangler',
    'dev',
    '--config',
    'worker/wrangler.jsonc',
    '--port',
    String(PORT),
    '--persist-to',
    persistTo,
    '--var',
    `PAUSE_GRACE_MS:${GRACE_MS}`,
  ],
  { stdio: ['ignore', 'inherit', 'inherit'] },
);

relay.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    process.stderr.write(`wrangler dev exited with ${code}\n`);
    stop(1);
  }
});

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

if (!(await answering(`http://127.0.0.1:${PORT}/`, Date.now() + 90_000))) {
  process.stderr.write('wrangler dev never answered\n');
  stop(1);
}

const suite = spawn('npx', ['vitest', 'run', '--config', 'worker/vitest.config.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    SWEEPLE_RELAY_PORT: String(PORT),
    SWEEPLE_PAUSE_GRACE_MS: String(GRACE_MS),
  },
});

suite.on('exit', (code) => stop(code ?? 1));
