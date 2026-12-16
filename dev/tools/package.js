/**
 * The store upload: zips the files git tracks under chrome-extension/ into
 * dist/ai-toolbox-<version>.zip, so ignored leftovers (a coverage report,
 * .DS_Store) never ship. `npm run package`. Needs the `zip` command.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const EXTENSION = resolve(ROOT, 'chrome-extension');
const { version } = JSON.parse(
  readFileSync(resolve(EXTENSION, 'manifest.json'), 'utf8')
);
const out = resolve(ROOT, 'dist', `ai-toolbox-${version}.zip`);

mkdirSync(resolve(ROOT, 'dist'), { recursive: true });
rmSync(out, { force: true });
const files = execFileSync('git', ['ls-files', '.'], {
  cwd: EXTENSION,
  encoding: 'utf8',
});
execFileSync('zip', ['-q', '-X', out, '-@'], {
  cwd: EXTENSION,
  input: files,
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log(`Packaged ${out}`);
