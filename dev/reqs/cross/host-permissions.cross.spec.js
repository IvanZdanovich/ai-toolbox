// Cross-functional: the extension is installed with access to its AI
// providers' addresses only, listed in manifest.json's host_permissions.
// The manifest cannot import providers.js, so it carries a copy of each
// address; this check is what keeps the copy whole when a provider is added.
//
// Origin: extension.adr-9 (TRACE_ORIGIN_IN_HEADER).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { PROVIDERS } from '../../../chrome-extension/shared/ai/providers.js';
import { sitePattern } from '../../../chrome-extension/shared/site-access.js';

const manifest = JSON.parse(
  readFileSync(
    resolve(__dirname, '../../../chrome-extension/manifest.json'),
    'utf8'
  )
);

// Selector: every provider that talks to an address.
const REACHED = Object.values(PROVIDERS).filter(({ baseUrl }) => baseUrl);

describe('HostPermissions: Given the providers matched by the selector "providers with a base URL"', () => {
  it('HostPermissions: Then it matches at least the hosted providers, or the selector is stale', () => {
    expect(REACHED.length).toBeGreaterThanOrEqual(8);
  });

  it.each(REACHED.map((provider) => [provider.name, provider.baseUrl]))(
    'HostPermissions: Then %s is reachable without asking the user',
    (name, baseUrl) => {
      expect(manifest.host_permissions).toContain(sitePattern(baseUrl));
    }
  );

  it('HostPermissions: Then every other website is asked for, not granted at install', () => {
    expect(manifest.host_permissions).not.toContain('<all_urls>');
    expect(manifest.optional_host_permissions).toEqual(['<all_urls>']);
  });
});
