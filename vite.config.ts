import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base: './'` keeps the build origin-agnostic: the same artefact serves from the custom
// domain, from a preview URL and from a file:// path, which is what ARCH-1 asks for.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    sourcemap: process.env.NO_SOURCEMAPS !== '1',
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}', 'e2e/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      // Everything of the repository's own, the e2e helpers and the root config included, so a
      // new file is measured until somebody decides otherwise and writes the reason here.
      include: ['src/**', 'scripts/**', 'e2e/**', 'worker/**', '*.{ts,js}'],
      // Nothing here has a body to run, or has one that only runs against a real DOM,
      // socket or clipboard. See "Coverage" in docs/design/workflow.md for why the
      // controller modules are named one at a time rather than swept up by a wildcard.
      exclude: [
        // Nothing to run: the line that mounts the app, the type-only module and the fixtures.
        'src/main.tsx',
        'src/model/types.ts',
        'src/**/*.test.{ts,tsx}',
        'src/**/testBoards.ts',
        'scripts/**/*.test.{ts,mjs}',
        'e2e/**/*.test.ts',
        // The browser specs and the page object they drive the game through are test code that
        // only Playwright runs, and Vitest's instrumentation cannot see a Playwright run.
        'e2e/**/*.spec.ts',
        'e2e/board.ts',
        // The relay is measured by a run of its own, against a real Worker under `wrangler dev`,
        // with thresholds of its own in `worker/vitest.config.ts`: no unit test imports it, so
        // here it would read 0% for code the relay suite runs every CI run. The rest of
        // `worker/` is that suite, its setup and its config.
        'worker/**',
        // Configuration that the tools read: settings, not logic of the game's own.
        'vite.config.ts',
        'playwright.config.ts',
        'eslint.config.js',
        // A runner that spawns `wrangler dev` and a test process: there is nothing in it a
        // unit test could exercise that running it would not.
        'scripts/testWorker.mjs',
        // The view is covered by Playwright, which Vitest's instrumentation cannot see.
        'src/view/**',
        // The controller modules whose bodies only run against a real DOM, pointer, socket or
        // clipboard. Named one at a time rather than swept up by a wildcard, so a new hook is
        // measured — and drags the number down — until somebody decides otherwise in review.
        // `paintPath.ts` and `storage.ts` are deliberately not here: both are testable
        // without a browser and both have suites of their own.
        'src/controller/share.ts',
        'src/controller/useBoardInput.ts',
        'src/controller/useDevMenu.ts',
        'src/controller/useFlash.ts',
        'src/controller/useGame.ts',
        'src/controller/useHash.ts',
        'src/controller/useKeys.ts',
        'src/controller/useMatch.ts',
        'src/controller/useMenu.ts',
        'src/controller/useRoom.ts',
        'src/controller/useTheme.ts',
        'src/controller/useToast.ts',
        'src/controller/wallClock.ts',
      ],
      // The measured figures of 2026-09-18, rounded down to whole percent, with a floor of
      // their own for the model because the model is the game (WF-5). They are raised when
      // the real number rises, and never lowered to turn a red build green: a threshold
      // lowered is the gate taken off. `perFile` is passed over because it would have to be
      // set at whatever the worst file scores, which is no gate at all.
      thresholds: {
        statements: 96,
        branches: 93,
        functions: 97,
        lines: 97,
        'src/model/**': { statements: 98, branches: 95, functions: 100, lines: 100 },
      },
    },
  },
});
