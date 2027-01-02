/**
 * URL policy — unit.
 *
 * Which addresses the agent's fetch tool may reach, and what it may still
 * reach once the run has read a page the user is signed in to.
 */

import { describe, it, expect } from 'vitest';
import {
  FetchScope,
  assertPublicUrl,
} from '../../../chrome-extension/shared/agent/url-policy.js';

describe('UrlPolicy: Given an address the agent wants to fetch', () => {
  it.each([
    'http://localhost:3000/',
    'http://app.localhost/',
    'http://localhost./',
    'http://router/',
    'http://nas.local/',
    'http://wiki.internal/',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://0.0.0.0/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://100.64.0.1/',
    'http://224.0.0.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://[fe80::1]/',
  ])('UrlPolicy: Then it refuses the private address %s', (url) => {
    expect(() => assertPublicUrl(url)).toThrow(/private/i);
  });

  it.each([
    'https://example.com/a?b=c',
    'http://172.32.0.1/',
    'http://100.128.0.1/',
    'https://8.8.8.8/',
    'https://[2606:4700::1111]/',
    'https://local.example.com/',
  ])('UrlPolicy: Then it allows the public address %s', (url) => {
    expect(() => assertPublicUrl(url)).not.toThrow();
  });

  it('UrlPolicy: Then it refuses anything that is not http(s)', () => {
    expect(() => assertPublicUrl('file:///etc/passwd')).toThrow(/http/);
    expect(() => assertPublicUrl('nope')).toThrow(/Not a valid URL/);
  });
});

describe('UrlPolicy: Given a run that may read the open page', () => {
  it('UrlPolicy: Then any address is in scope until a page has been read', () => {
    const scope = new FetchScope(['Look things up']);

    expect(scope.allows('https://api.example.com/?q=otters')).toBe(true);
  });

  it('UrlPolicy: Then only addresses the run was shown stay in scope afterwards', () => {
    const scope = new FetchScope(['Start at https://example.com/start.']);
    scope.pageRead(
      'Secret 42. See (https://example.com/more) and "https://b.test"'
    );

    expect(scope.allows('https://example.com/start')).toBe(true);
    expect(scope.allows('https://example.com/more')).toBe(true);
    expect(scope.allows('https://b.test/')).toBe(true);
    expect(scope.allows('https://example.com/more?leak=42')).toBe(false);
    expect(scope.allows('https://evil.test/42')).toBe(false);
  });

  describe('UrlPolicy: When a page shows an http address', () => {
    it('UrlPolicy: Then its https form stays in scope, since fetches go over https', () => {
      const scope = new FetchScope([]);
      scope.pageRead('Docs at http://example.com/docs');

      expect(scope.allows('https://example.com/docs')).toBe(true);
    });
  });
});

describe('UrlPolicy: Given text with an address in it', () => {
  describe('UrlPolicy: When the address is followed by punctuation', () => {
    it('UrlPolicy: Then the punctuation is not part of the address', () => {
      const scope = new FetchScope([]);
      scope.pageRead('See https://example.com/a?b=1!?.. for more');

      expect(scope.allows('https://example.com/a?b=1')).toBe(true);
    });

    it('UrlPolicy: Then a long run of it is trimmed quickly', () => {
      const started = performance.now();
      const scope = new FetchScope([]);
      scope.pageRead(
        `https://example.com/${'.x'.repeat(20000)}${'.'.repeat(20000)}`
      );

      expect(performance.now() - started).toBeLessThan(500);
    });
  });
});

describe('UrlPolicy: Given a run whose user named one site', () => {
  const scope = () => new FetchScope(['Summarise https://www.a.test/news']);

  describe('UrlPolicy: When the browser tab may go somewhere', () => {
    it.each([
      ['a page of the named site', 'https://a.test/other', ''],
      ['the named site with www.', 'https://www.a.test/', ''],
      [
        'a link within the site the tab shows',
        'https://docs.b.test/',
        'https://b.test/',
      ],
    ])('UrlPolicy: Then %s is allowed', (_, url, current) => {
      expect(scope().allowsSite(url, current)).toBe(true);
    });

    it.each([
      ['a site only a page named', 'https://mail.c.test/', 'https://a.test/'],
      [
        'a site whose name ends the same way',
        'https://evila.test/',
        'https://a.test/',
      ],
      ['any other site before a page is open', 'https://c.test/', ''],
    ])('UrlPolicy: Then %s is not', (_, url, current) => {
      expect(scope().allowsSite(url, current)).toBe(false);
    });
  });

  describe('UrlPolicy: When a page names a site', () => {
    it('UrlPolicy: Then the site is shown but not named by the user', () => {
      const fetchScope = scope();

      fetchScope.pageRead('See https://c.test/');

      expect(fetchScope.allows('https://c.test/')).toBe(true);
      expect(fetchScope.allowsSite('https://c.test/', '')).toBe(false);
    });
  });
});

describe('UrlPolicy: Given a run whose inputs are text from a page', () => {
  const scope = () => {
    const fetchScope = new FetchScope([], { fromPage: true });
    fetchScope.name('Search https://en.wikipedia.test/w/api.php?q=WORDS');
    fetchScope.show('The mail says see https://linked.test/report');
    return fetchScope;
  };

  it.each([
    [
      'a search on a site the prompt names',
      'https://en.wikipedia.test/w/api.php?q=otters',
    ],
    ['an address the page text shows', 'https://linked.test/report'],
  ])('UrlPolicy: Then %s may be fetched', (_, url) => {
    expect(scope().allows(url)).toBe(true);
  });

  it.each([
    ['an address the model composed', 'https://evil.test/?q=secret'],
    [
      'a composed address on a site only the page names',
      'https://linked.test/?q=secret',
    ],
  ])('UrlPolicy: Then %s may not, as it could carry the text out', (_, url) => {
    expect(scope().allows(url)).toBe(false);
  });
});
