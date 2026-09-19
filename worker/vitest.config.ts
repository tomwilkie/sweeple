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
    // Rooms are shared state on one Worker, so the specs run one at a time.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
