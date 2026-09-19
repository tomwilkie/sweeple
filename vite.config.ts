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
      include: ['src/**', 'scripts/**'],
      // Nothing here has a body to run, or has one that only runs against a real DOM,
      // socket or clipboard. See "Coverage" in docs/design/workflow.md for why the
      // controller modules are named one at a time rather than swept up by a wildcard.
      exclude: [
        'src/main.tsx',
        'src/model/types.ts',
        'src/view/**',
        'src/**/*.test.{ts,tsx}',
        'src/**/testBoards.ts',
        'scripts/**/*.test.{ts,mjs}',
      ],
      // The thresholds are set from the first real measurement and only ever go up
      // (WF-5). The unit suite does not yet cover the model, so there is no honest
      // number to pin: the gate is wired and the figures land with milestone 5.
      thresholds: {},
    },
  },
});
