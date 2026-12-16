import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '..');

// Root is the repo, not dev/: dev/reqs/ verifies chrome-extension/, so both
// must be reachable from one root.
export default defineConfig({
  root: ROOT,

  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./dev/reqs/support/vitest.setup.js'],

    // Every level is `.spec.js`; the infix before it states which one, and
    // the directory it sits in has to agree (SUFFIX_IS_THE_LEVEL).
    //
    // `dev/reqs/e2e/` is not here: it drives the shipped UI in a real Chrome under
    // Playwright (dev/playwright.config.js, `npm run test:e2e`), which jsdom
    // cannot host. Collecting it would run those files with no browser.
    include: [
      './dev/reqs/unit/**/*.spec.js',
      './dev/reqs/integration/**/*.integration.spec.js',
      './dev/reqs/cross/**/*.cross.spec.js',
    ],
    exclude: ['**/node_modules/**', '**/build/**', '**/dist/**'],

    coverage: {
      provider: 'v8',
      // lcov is what `npm run sonar` reads.
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['chrome-extension/**/*.js'],
      // Setting `exclude` replaces Vitest's defaults, so node_modules and the
      // generated coverage report have to be named explicitly or they are
      // measured as if they were source.
      exclude: ['**/node_modules/**', 'chrome-extension/constraints/**'],
      // Flat keys — a nested `global` object is not a Vitest threshold and
      // is silently ignored, which lets coverage regress unnoticed.
      thresholds: {
        branches: 60,
        functions: 65,
        lines: 65,
        statements: 65,
      },
    },

    testTimeout: 10000,
    retry: 1,
    reporters: ['verbose'],

    mockReset: true,
    clearMocks: true,
    restoreMocks: true,
  },
});
