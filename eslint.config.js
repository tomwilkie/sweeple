import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

/**
 * The model layer is plain TypeScript: no React and no DOM. Both halves of that are a lint
 * rule rather than a habit, because a single import is all it takes to make the game
 * untestable without a browser. See "Architecture rules" in CLAUDE.md.
 */
const modelIsPlainTypeScript = {
  files: ['src/model/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
            message: 'src/model is plain TypeScript: React belongs in the controller or the view.',
          },
          {
            group: ['../controller/*', '../view/*', '**/controller/**', '**/view/**'],
            message: 'The model knows nothing of the layers above it.',
          },
        ],
      },
    ],
    'no-restricted-globals': [
      'error',
      ...['document', 'window', 'navigator', 'localStorage', 'sessionStorage', 'location'].map(
        (name) => ({
          name,
          message: 'src/model is plain TypeScript: the DOM belongs in the controller or the view.',
        }),
      ),
    ],
  },
};

/**
 * wire.ts imports nothing at all, because the relay Worker imports it and the deployed
 * Worker stays a few kilobytes. See "How it is built" in docs/design/architecture.md.
 */
const wireImportsNothing = {
  files: ['src/model/wire.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          { group: ['*'], message: 'wire.ts imports nothing: the relay Worker imports it.' },
        ],
      },
    ],
  },
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-single',
      'coverage',
      'playwright-report',
      'test-results',
      '**/.wrangler',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx,mjs,js}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/view/**/*.tsx', 'src/App.tsx'],
    plugins: { 'react-refresh': reactRefresh },
    rules: { 'react-refresh/only-export-components': ['warn', { allowConstantExport: true }] },
  },
  modelIsPlainTypeScript,
  wireImportsNothing,
  {
    files: ['worker/**/*.ts'],
    languageOptions: { globals: {} },
  },
);
