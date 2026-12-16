// Cross-functional: the worker answers one command, SHORTCUT_COMMAND, and
// Settings shows the key bound to it. manifest.json cannot import JavaScript,
// so it declares that command by hand; this check keeps the names equal.
//
// Origin: extension.adr-10.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { SHORTCUT_COMMAND } from '../../../chrome-extension/constraints/quick-access.constraints.js';

const manifest = JSON.parse(
  readFileSync(
    resolve(__dirname, '../../../chrome-extension/manifest.json'),
    'utf8'
  )
);

describe('ShortcutCommands: Given the commands manifest.json declares', () => {
  it('ShortcutCommands: Then SHORTCUT_COMMAND is the only command it declares', () => {
    expect(Object.keys(manifest.commands ?? {})).toEqual([SHORTCUT_COMMAND]);
  });

  it('ShortcutCommands: Then the shortcut comes with a key suggested, so it works on install', () => {
    expect(
      manifest.commands[SHORTCUT_COMMAND].suggested_key.default
    ).toBeTruthy();
  });

  it('ShortcutCommands: Then the shortcut has a description for Chrome’s shortcut page', () => {
    expect(manifest.commands[SHORTCUT_COMMAND].description).toBeTruthy();
  });
});
