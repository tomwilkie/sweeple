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
 *
 * **The Worker it brings up is instrumented, so the run measures coverage of the relay**
 * (WF-5). V8's own coverage cannot be read out of workerd, which keeps the inspector's
 * Profiler domain for its CPU profiler, so `worker/index.ts` is instrumented with Istanbul's
 * counters before `wrangler dev` bundles it. `worker/relayCoverage.ts` reads the counters back
 * through the inspector when the suite is done, and the thresholds in `worker/vitest.config.ts`
 * are the gate.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInstrumenter } from '@vitest/istanbul-lib-instrument';
import { transformWithOxc } from 'vite';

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
const INSPECTOR_PORT = await freePort();
const GRACE_MS = 1_500;

/** Where `worker/relayCoverage.ts` looks for the counters; it has to agree with this. */
const COVERAGE_VARIABLE = '__SWEEPLE_RELAY_COVERAGE__';

const persistTo = mkdtempSync(join(tmpdir(), 'sweeple-relay-'));

/**
 * `worker/index.ts` with Istanbul's counters in it, written beside the state directory. The
 * types come off first, with a source map, so the counts are reported against the TypeScript
 * line by line. Its imports are made absolute, because the copy does not sit where the
 * original does.
 */
async function instrumentWorker() {
  const source = resolve('worker/index.ts');
  const stripped = await transformWithOxc(readFileSync(source, 'utf8'), source, {
    sourcemap: true,
  });
  const instrumenter = createInstrumenter({
    esModules: true,
    coverageVariable: COVERAGE_VARIABLE,
    // workerd refuses `new Function`, which is how Istanbul finds the global otherwise.
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
  });
  const counted = instrumenter
    .instrumentSync(stripped.code, source, stripped.map)
    .replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g, (_, before, path, after) =>
      [before, resolve(dirname(source), path), after].join(''),
    );
  const entry = join(persistTo, 'index.js');
  writeFileSync(entry, counted);
  return entry;
}

const entry = await instrumentWorker();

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
      if ((await fetch(url)).ok) return true;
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
    entry,
    '--config',
    'worker/wrangler.jsonc',
    '--port',
    String(PORT),
    '--inspector-port',
    String(INSPECTOR_PORT),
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

const suite = spawn('npx', ['vitest', 'run', '--coverage', '--config', 'worker/vitest.config.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    SWEEPLE_RELAY_PORT: String(PORT),
    SWEEPLE_PAUSE_GRACE_MS: String(GRACE_MS),
    SWEEPLE_RELAY_INSPECTOR: String(INSPECTOR_PORT),
  },
});

suite.on('exit', (code) => stop(code ?? 1));
