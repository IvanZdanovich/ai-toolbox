/**
 * Agent tools — unit.
 *
 * Which tab "this page" is, from the side panel and from full screen.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';
import { AGENT_TOOLS } from '../../chrome-extension/shared/agent-tools.js';

describe('AgentTools: Given several tabs in the window', () => {
  let executeScript;

  const read = () =>
    AGENT_TOOLS.read_page.run({}, { fetchScope: { pageRead() {} } });
  const tabs = (list) =>
    vi.spyOn(chromeMock.tabs, 'query').mockResolvedValue(list);

  beforeEach(() => {
    installChromeMock();
    executeScript = vi
      .spyOn(chromeMock.scripting, 'executeScript')
      .mockResolvedValue([{ result: { title: 't', url: 'u', text: 'x' } }]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('AgentTools: When the current page is read', () => {
    it('AgentTools: Then from the side panel it is the active tab', async () => {
      tabs([
        { id: 1, url: 'https://a.test' },
        { id: 2, active: true },
      ]);

      await read();

      expect(executeScript.mock.calls[0][0].target.tabId).toBe(2);
    });

    it('AgentTools: Then from full screen it is the web page used last', async () => {
      vi.spyOn(chromeMock.tabs, 'getCurrent').mockResolvedValue({ id: 4 });
      tabs([
        { id: 1, url: 'https://a.test', lastAccessed: 10 },
        { id: 2, url: 'https://b.test', lastAccessed: 20 },
        { id: 3, url: 'chrome://settings', lastAccessed: 30 },
        { id: 4, active: true, lastAccessed: 40 },
      ]);

      await read();

      expect(executeScript.mock.calls[0][0].target.tabId).toBe(2);
    });

    it('AgentTools: Then with no web page open it says so', async () => {
      vi.spyOn(chromeMock.tabs, 'getCurrent').mockResolvedValue({ id: 4 });
      tabs([{ id: 4, active: true }]);

      await expect(read()).rejects.toThrow('No web page is open to read');
    });
  });
});

describe('AgentTools: Given a page fetched where there is no DOMParser', () => {
  const fetchPage = (html) => {
    vi.stubGlobal('DOMParser', undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        url: 'https://example.com/',
        headers: { get: () => 'text/html' },
        text: async () => html,
      })
    );
    return AGENT_TOOLS.fetch_url.run(
      { url: 'https://example.com/' },
      { fetchScope: { allows: () => true, show() {} } }
    );
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('AgentTools: When its HTML is turned into text', () => {
    it('AgentTools: Then scripts, styles and tags are left out', async () => {
      const text = await fetchPage(
        '<p>Hello</p><SCRIPT>steal()</SCRIPT><style>p{}</style><b>world</b> &amp; more'
      );

      expect(text).toBe('URL: https://example.com/\n\nHello world & more');
    });

    it('AgentTools: Then an unclosed script hides everything after it', async () => {
      const text = await fetchPage('<p>Before</p><script>never closed <p>x');

      expect(text).toBe('URL: https://example.com/\n\nBefore');
    });

    it('AgentTools: Then a page made to stall it is still quick', async () => {
      const started = performance.now();

      await fetchPage('<script'.repeat(20000) + '<'.repeat(20000));

      expect(performance.now() - started).toBeLessThan(500);
    });
  });
});
