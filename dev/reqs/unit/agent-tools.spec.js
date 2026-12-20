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
import { AGENT_TOOLS } from '../../../chrome-extension/shared/agent/agent-tools.js';
import { FetchScope } from '../../../chrome-extension/shared/agent/url-policy.js';
import { MAX_FETCH_BYTES } from '../../../chrome-extension/constraints/agent.constraints.js';
import { pageTwiceMaxFetchBytes } from '../unit-examples/agent-tools.examples.js';

describe('AgentTools: Given several tabs in the window', () => {
  let executeScript;

  let fetchScope;
  const read = () => AGENT_TOOLS.read_page.run({}, { fetchScope });
  const tabs = (list) =>
    vi.spyOn(chromeMock.tabs, 'query').mockResolvedValue(list);

  beforeEach(() => {
    installChromeMock();
    fetchScope = new FetchScope([]);
    executeScript = vi
      .spyOn(chromeMock.scripting, 'executeScript')
      .mockResolvedValue([
        { result: { title: 't', url: 'https://www.mine.test/p', text: 'x' } },
      ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('AgentTools: When the current page is read', () => {
    it('AgentTools: Then its site counts as one the user named, as the page they chose to run on', async () => {
      tabs([{ id: 2, active: true }]);

      await read();

      expect(fetchScope.isNamedSite('https://mine.test/form')).toBe(true);
      expect(fetchScope.isNamedSite('https://other.test/')).toBe(false);
    });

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

  beforeEach(() => {
    installChromeMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    uninstallChromeMock();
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

describe('AgentTools: Given a page fetched over the network', () => {
  const fetchMock = (response) => {
    const mock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', mock);
    return mock;
  };
  const fetchUrl = (url) =>
    AGENT_TOOLS.fetch_url.run(
      { url },
      { fetchScope: { allows: () => true, show() {} } }
    );

  beforeEach(() => {
    installChromeMock();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('AgentTools: When the address redirects', () => {
    it('AgentTools: Then the redirect is not followed and the model is told so', async () => {
      const mock = fetchMock({ type: 'opaqueredirect', ok: false, status: 0 });

      await expect(fetchUrl('https://example.com/moved')).rejects.toThrow(
        'redirects are not followed'
      );
      expect(mock.mock.calls[0][1].redirect).toBe('manual');
    });
  });

  describe('AgentTools: When the page is larger than MAX_FETCH_BYTES', () => {
    it('AgentTools: Then it stops reading at MAX_FETCH_BYTES', async () => {
      const { chunkBytes, totalBytes } = pageTwiceMaxFetchBytes;
      let served = 0;
      const body = new ReadableStream({
        pull(controller) {
          if (served >= totalBytes) {
            controller.close();
            return;
          }
          served += chunkBytes;
          controller.enqueue(new Uint8Array(chunkBytes).fill(120));
        },
      });
      fetchMock(
        new Response(body, { headers: { 'content-type': 'text/plain' } })
      );

      await fetchUrl('https://example.com/huge');

      expect(served).toBeLessThanOrEqual(MAX_FETCH_BYTES + 2 * chunkBytes);
    });
  });

  describe('AgentTools: When the address is plain http', () => {
    it('AgentTools: Then it is fetched over https', async () => {
      const mock = fetchMock({
        type: 'basic',
        ok: true,
        headers: { get: () => 'text/plain' },
        text: async () => 'hi',
      });

      await fetchUrl('http://example.com/page');

      expect(mock.mock.calls[0][0]).toBe('https://example.com/page');
    });
  });
});

describe('AgentTools: Given websites the user has not allowed', () => {
  let fetchMock;

  beforeEach(() => {
    installChromeMock();
    vi.spyOn(chromeMock.permissions, 'contains').mockResolvedValue(false);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('AgentTools: When a page is fetched without access', () => {
    it('AgentTools: Then nothing is requested and the model is told how to allow it', async () => {
      await expect(
        AGENT_TOOLS.fetch_url.run(
          { url: 'https://example.com/' },
          { fetchScope: { allows: () => true, show() {} } }
        )
      ).rejects.toThrow('choose Allow when Chrome asks');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('AgentTools: When the current page is read without access', () => {
    it('AgentTools: Then no script is run in it', async () => {
      const executeScript = vi.spyOn(chromeMock.scripting, 'executeScript');

      await expect(
        AGENT_TOOLS.read_page.run({}, { fetchScope: new FetchScope([]) })
      ).rejects.toThrow('not allowed to open websites');
      expect(executeScript).not.toHaveBeenCalled();
    });
  });
});
