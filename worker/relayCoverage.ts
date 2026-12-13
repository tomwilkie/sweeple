/**
 * Reads the relay's coverage back out of the Worker when the suite is done (WF-5).
 *
 * `scripts/testWorker.mjs` brings the Worker up with Istanbul's counters in it, and the
 * counters live in workerd, not in this process. This asks the Worker for them over the
 * inspector and hands them to Vitest's Istanbul provider, which reports them and holds them to
 * the thresholds in `worker/vitest.config.ts`. It zeroes the counters as it reads them, so a
 * second suite file would not count the first one's work twice.
 */
import { afterAll } from 'vitest';
import { WebSocket } from 'ws';

/** Where `scripts/testWorker.mjs` has the instrumented Worker keep its counters. */
const COVERAGE_VARIABLE = '__SWEEPLE_RELAY_COVERAGE__';
/** Where Vitest's Istanbul provider collects coverage from when a suite file finishes. */
const VITEST_VARIABLE = '__VITEST_COVERAGE__';

/** Istanbul's per-file record, as far as merging one needs. */
interface FileCoverage {
  s: Record<string, number>;
  f: Record<string, number>;
  b: Record<string, number[]>;
}

/** Runs in the Worker: returns the counters as JSON and starts them again from zero. */
const TAKE = `(() => {
  const counters = globalThis.${COVERAGE_VARIABLE} ?? {};
  const taken = JSON.stringify(counters);
  for (const file of Object.values(counters)) {
    for (const key in file.s) file.s[key] = 0;
    for (const key in file.f) file.f[key] = 0;
    for (const key in file.b) file.b[key] = file.b[key].map(() => 0);
  }
  return taken;
})()`;

/** One inspector message, a reply or an event. */
interface Message {
  id?: number;
  method?: string;
  params?: { context?: { id: number } };
  result?: { result?: { value?: string } };
  error?: { message: string };
}

async function takeFromWorker(port: string): Promise<Record<string, FileCoverage>> {
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
    webSocketDebuggerUrl: string;
  }[];
  const socket = new WebSocket(target!.webSocketDebuggerUrl);
  await new Promise<void>((ready, fail) => {
    socket.once('open', () => ready());
    socket.once('error', fail);
  });

  const seen: Message[] = [];
  socket.on('message', (raw) => seen.push(JSON.parse(String(raw)) as Message));
  const waitFor = async (take: (message: Message) => boolean): Promise<Message> => {
    const until = Date.now() + 10_000;
    for (;;) {
      const found = seen.find(take);
      if (found) return found;
      if (Date.now() > until)
        throw new Error(`the inspector never answered; saw ${JSON.stringify(seen)}`);
      await new Promise((wake) => setTimeout(wake, 25));
    }
  };

  // The Worker's context is announced once the Runtime domain is on, and the evaluation has
  // to name it: workerd has no default context to fall back on.
  socket.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
  const created = await waitFor((message) => message.method === 'Runtime.executionContextCreated');
  socket.send(
    JSON.stringify({
      id: 2,
      method: 'Runtime.evaluate',
      params: { expression: TAKE, returnByValue: true, contextId: created.params!.context!.id },
    }),
  );
  const reply = await waitFor((message) => message.id === 2);
  socket.close();

  const taken = reply.result?.result?.value;
  if (taken === undefined) throw new Error(`no coverage from the Worker: ${JSON.stringify(reply)}`);
  return JSON.parse(taken) as Record<string, FileCoverage>;
}

afterAll(async () => {
  const port = process.env['SWEEPLE_RELAY_INSPECTOR'];
  // Run without the runner, against a Worker nobody instrumented, there is nothing to read.
  if (port === undefined) return;

  const store = globalThis as unknown as Record<string, Record<string, FileCoverage> | undefined>;
  const collected = (store[VITEST_VARIABLE] ??= {});
  for (const [file, coverage] of Object.entries(await takeFromWorker(port))) {
    const held = collected[file];
    if (held === undefined) {
      collected[file] = coverage;
      continue;
    }
    for (const key in coverage.s) held.s[key] = (held.s[key] ?? 0) + coverage.s[key]!;
    for (const key in coverage.f) held.f[key] = (held.f[key] ?? 0) + coverage.f[key]!;
    for (const key in coverage.b) {
      held.b[key] = coverage.b[key]!.map((count, arm) => (held.b[key]?.[arm] ?? 0) + count);
    }
  }
});
