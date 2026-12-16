// Thin loader only: ESLint discovers this path, but every rule lives under
// dev/reqs/rules, named for what it governs (RULES_LOCATION_CHECK).

import naming from './dev/reqs/rules/naming.rules.js';
import sharedBoundary from './dev/reqs/rules/shared.boundary.js';
import debuggerBoundary from './dev/reqs/rules/debugger.boundary.js';
import complexity from './dev/reqs/rules/complexity.rules.js';
import specTitles from './dev/reqs/rules/spec-titles.rules.js';

const browserGlobals = {
  chrome: 'readonly',
  window: 'readonly',
  document: 'readonly',
  console: 'readonly',
  setTimeout: 'readonly',
  setInterval: 'readonly',
  clearTimeout: 'readonly',
  clearInterval: 'readonly',
  FormData: 'readonly',
  fetch: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  Event: 'readonly',
  CustomEvent: 'readonly',
  MouseEvent: 'readonly',
  KeyboardEvent: 'readonly',
  File: 'readonly',
  EventTarget: 'readonly',
  HTMLElement: 'readonly',
  Element: 'readonly',
  Node: 'readonly',
  navigator: 'readonly',
  confirm: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  ReadableStream: 'readonly',
  Response: 'readonly',
  crypto: 'readonly',
  btoa: 'readonly',
  Blob: 'readonly',
  FileReader: 'readonly',
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  DOMParser: 'readonly',
  structuredClone: 'readonly',
  location: 'readonly',
};

export default [
  { ignores: ['**/coverage/**', '**/node_modules/**'] },

  ...naming,

  {
    files: ['chrome-extension/**/*.js', 'dev/reqs/**/*.js'],
    languageOptions: { globals: browserGlobals },
  },
  {
    files: ['dev/reqs/**/*.js'],
    languageOptions: {
      globals: {
        global: 'readonly',
        performance: 'readonly',
        __dirname: 'readonly',
        // dev/reqs/browser runs under Node rather than jsdom (layout.adr-5).
        process: 'readonly',
      },
    },
  },
  {
    files: ['dev/*.config.js', 'eslint.config.js'],
    languageOptions: {
      globals: { __dirname: 'readonly', process: 'readonly' },
    },
  },

  {
    // Developer scripts run by npm under Node.
    files: ['dev/tools/**/*.js'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        Buffer: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },

  sharedBoundary,
  debuggerBoundary,
  complexity,
  specTitles,
];
