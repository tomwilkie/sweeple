import { defineConfig } from 'vitest/config';

/**
 * The relay's own suite, which runs against a real Worker rather than a mock: the property the
 * whole design rests on — that one of two simultaneous claims wins and the other is told who
 * beat them — cannot be asserted about a pure function.
 *
 * `scripts/testWorker.mjs` brings the Worker up and points this at it. It is a config of its
 * own so that `npm test` does not try to run a suite that needs a server.
 */
export default defineConfig({
  test: {
    include: ['worker/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['worker/relayCoverage.ts'],
    // Rooms are shared state on one Worker, so the specs run one at a time.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
    // What the relay suite runs of the Worker, read out of workerd by `worker/relayCoverage.ts`
    // (WF-5). Istanbul rather than V8, because workerd keeps the inspector's Profiler domain
    // for its CPU profiler and V8's coverage cannot be taken through it. Its thresholds are its
    // own, so the Worker neither props up nor drags down the unit figure; they are the
    // figures measured on 2026-12-13, rounded down, and they only ever go up. Istanbul does not
    // count a private method as a function, so `functions` is over the public methods and the
    // callbacks, though the statements and branches inside private methods are counted.
    coverage: {
      provider: 'istanbul',
      include: ['worker/index.ts'],
      reporter: ['text', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage/worker',
      thresholds: { statements: 93, branches: 85, functions: 90, lines: 100 },
    },
  },
});
