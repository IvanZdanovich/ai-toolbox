# New service configs: tsconfig, ESLint, oxlint, and CI

Pins are the versions measured on 2026-10-17. Refresh them deliberately, one tool per change.
Adjust `src/`, the layer folders, and the entry points to the project.

## package.json (devDependencies)

```json
{
  "@eslint/js": "10.0.1",
  "@types/node": "26.6.5",
  "acorn": "8.19.0",
  "acorn-walk": "8.3.5",
  "dependency-cruiser": "18.6.0",
  "eslint": "10.13.0",
  "eslint-plugin-n": "18.4.1",
  "eslint-plugin-promise": "7.3.0",
  "eslint-plugin-security": "4.2.0",
  "globals": "17.13.0",
  "knip": "6.41.0",
  "oxlint": "1.88.0",
  "oxlint-tsgolint": "7.0.2004",
  "typescript": "7.0.2"
}
```

Install `@types/*` for every framework the code imports, such as `@types/express`. `tsc` reads them for `checkJs`.

## tsconfig.json

```json
{
  "compilerOptions": {
    "allowJs": true,
    "checkJs": true,
    "noEmit": true,
    "strict": false,
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "target": "es2024",
    "types": ["node"],
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

Turn `strict` on per directory with a nested `tsconfig.json` that `extends` this one.

## .oxlintrc.json

```json
{
  "plugins": ["eslint", "typescript", "oxc", "import", "node", "promise"],
  "env": { "node": true, "es2024": true },
  "options": { "typeAware": true },
  "categories": { "correctness": "error" },
  "rules": {
    "eqeqeq": "error",
    "no-undef": "error",
    "array-callback-return": "error",
    "import/no-cycle": "error",
    "promise/catch-or-return": "error",
    "typescript/no-floating-promises": "error",
    "typescript/no-misused-promises": "error",
    "typescript/await-thenable": "error",
    "typescript/return-await": ["error", "always"],
    "typescript/no-deprecated": "error",
    "oxc/no-async-endpoint-handlers": "off"
  }
}
```

## eslint.config.js

ESLint runs the plugin rules oxlint lacks: Node APIs, security patterns, and the project selectors.

```js
import js from '@eslint/js';
import globals from 'globals';
import n from 'eslint-plugin-n';
import promise from 'eslint-plugin-promise';
import security from 'eslint-plugin-security';

// The blocking APIs of node:fs, child_process, crypto and zlib; a bare /Sync$/ also matches isSync().
const SYNC = '/^(access|appendFile|chmod|chown|close|copyFile|cp|exec|execFile|exists|fstat|fsync|ftruncate|lstat|mkdir|mkdtemp|open|opendir|read|readFile|readdir|readlink|realpath|rename|rm|rmdir|spawn|stat|statfs|symlink|truncate|unlink|utimes|write|writeFile|pbkdf2|scrypt|randomFill|generateKeyPair|gzip|gunzip|deflate|inflate|brotliCompress|brotliDecompress|unzip)Sync$/';
const blocking = 'A blocking *Sync call inside an async function stalls the event loop; use the promise API.';

export default [
  js.configs.recommended,
  n.configs['flat/recommended'],
  promise.configs['flat/recommended'],
  security.configs.recommended,
  { files: ['**/*.{js,mjs}'], languageOptions: { sourceType: 'module', globals: globals.node } },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },
  {
    rules: {
      eqeqeq: 'error',
      'array-callback-return': 'error',
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-object-injection': 'off',
      'no-restricted-syntax': ['error',
        { selector: `:function[async=true] CallExpression[callee.property.name=${SYNC}]`, message: blocking },
        { selector: `:function[async=true] CallExpression[callee.name=${SYNC}]`, message: blocking },
        { selector: "CallExpression[callee.property.name='forEach'] > :function[async=true]", message: 'forEach ignores the promise an async callback returns; use for...of with await.' },
      ],
    },
  },
];
```

## .dependency-cruiser.cjs

```js
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    { name: 'domain-no-framework', severity: 'error', from: { path: '^src/domain' }, to: { path: 'node_modules/(express|fastify|pg)/' } },
    { name: 'domain-no-infra', severity: 'error', from: { path: '^src/domain' }, to: { path: '^src/(infra|routes)' } },
    { name: 'no-orphans', severity: 'error', from: { orphan: true, pathNot: ['^src/(jobs|scripts)/'] }, to: {} },
    { name: 'not-to-unresolvable', severity: 'error', from: {}, to: { couldNotResolve: true } },
  ],
  options: { doNotFollow: { path: 'node_modules' } },
};
```

## knip.json

```json
{
  "entry": ["src/server.js", "src/jobs/*.cjs", "src/scripts/*.mjs"],
  "project": ["src/**/*.{js,cjs,mjs}"]
}
```

## CI order

Each step fails the job on any non-zero exit. Times are medians on a 354,000-line codebase.

```text
oxlint --deny-warnings src                                   # 0.1–1.2 s
node <scripts-dir>/check-async-hazards.mjs src                   # 0.7 s
node node_modules/typescript/bin/tsc --version && node node_modules/typescript/bin/tsc -p tsconfig.json   # 1.3 s
eslint --max-warnings 0 .                                    # 3–4 s
knip
depcruise src --config .dependency-cruiser.cjs               # 1.3 s
uvx semgrep==1.181.0 scan --error --metrics off --config p/default --config <scripts-dir>/semgrep-rules.yaml src
npm audit --omit=dev                                         # also on a weekly schedule
```

Pull requests and a weekly schedule: CodeQL `javascript-security-and-quality`, gated through code scanning. Add `--threat-model=local` for CLI tools and jobs.

## Type-aware ESLint instead of oxlint

Use this when the project keeps ESLint for everything. typescript-eslint 8.71 needs TypeScript 6.0, so alias it and call TypeScript 7 by path:

```json
{
  "typescript": "npm:@typescript/typescript6@6.0.2",
  "typescript7": "npm:typescript@7.0.2",
  "typescript-eslint": "8.71.2"
}
```

With this alias `node_modules/.bin/tsc` is TypeScript 6. Run `node node_modules/typescript7/bin/tsc` for the type check.
