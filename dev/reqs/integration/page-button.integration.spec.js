/**
 * The worker's side of the button beside selected text — integration.
 *
 * Primary module: chrome-extension/background/page-button.js, booted with the
 * worker and the real shared modules; only chrome.* and fetch are doubled.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chromeMock,
  createMockPort,
  installChromeMock,
  testUtils,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';
import { MAX_PAGE_SELECTION_CHARS } from '../../../chrome-extension/constraints/page-button.constraints.js';

// Its id for the item that turns a site on or off.
const PAGE_BUTTON_ITEM = 'page-button-site';

const SITE = 'https://news.test/*';
const PAGE = {
  tab: { id: 7, windowId: 1, url: 'https://news.test/a' },
  frameId: 0,
  url: 'https://news.test/a',
};
const define = { id: 'd', name: 'Define', prompt: 'Define {selected_text}' };
const reply = {
  id: 'r',
  name: 'Reply',
  prompt: 'Reply to {text} with {points}',
};
const check = {
  id: 'c',
  name: 'Check',
  createdAt: new Date(0).toISOString(),
  steps: [
    {
      id: 's1',
      name: 'Gather evidence',
      type: 'agent',
      outputKey: 'evidence',
      tools: ['fetch_url'],
      maxIterations: 3,
      prompt: 'Check {claim}',
    },
  ],
};

let calls = [];
let reply200 = null;

function seed({ sites = [SITE] } = {}) {
  testUtils.setStorageState(
    {
      [STORAGE_KEYS.TEMPLATES]: [define, reply],
      [STORAGE_KEYS.WORKFLOWS]: [check],
      [STORAGE_KEYS.PAGE_BUTTON]: {
        sites,
        actions: ['template:d', 'template:r', 'workflow:c'],
        language: '',
      },
      [STORAGE_KEYS.API_KEYS]: { openai: 'sk-test' },
    },
    'local'
  );
  testUtils.setStorageState({
    [STORAGE_KEYS.SETTINGS]: { provider: 'openai' },
  });
}

async function boot() {
  vi.resetModules();
  const created = vi.spyOn(chromeMock.contextMenus, 'create');
  await import('../../../chrome-extension/background/background.js');
  await vi.waitFor(() =>
    expect(created.mock.calls.map(([{ id }]) => id)).toContain('open-popup')
  );
}

const ask = (action, sender = PAGE) =>
  new Promise((resolve) => {
    chromeMock.runtime.onMessage._trigger({ action }, sender, resolve);
  });

function start(request, sender = PAGE) {
  const port = Object.assign(createMockPort('page-button'), { sender });
  chromeMock.runtime.onConnect._trigger(port);
  port.onMessage._trigger({ around: '', ...request });
  return port;
}

const ending = async (port) => {
  await vi.waitFor(() =>
    expect(['result', 'error', 'needs-access']).toContain(
      port.sent.at(-1)?.type
    )
  );
  return port.sent.at(-1);
};
const history = () =>
  testUtils.getStorageState('local')[STORAGE_KEYS.HISTORY] ?? [];

describe('PageButton: Given the worker with the button on for one site', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(chromeMock.scripting, 'registerContentScripts');
    vi.spyOn(chromeMock.scripting, 'executeScript');
    vi.spyOn(chromeMock.notifications, 'create');
    calls = [];
    reply200 = async () => ({
      choices: [{ message: { content: '**Mammals**' }, finish_reason: 'stop' }],
    });
    vi.stubGlobal('fetch', async (url, init) => {
      if (String(url).endsWith('content.css')) {
        return { ok: true, text: async () => '.x{}' };
      }
      calls.push({ url: String(url), body: init?.body });
      const json = await reply200(init);
      return {
        ok: true,
        status: 200,
        headers: new globalThis.Headers(),
        json: async () => json,
        text: async () => JSON.stringify(json),
      };
    });
    seed();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('PageButton: When the worker starts', () => {
    it('PageButton: Then the script is registered for that site only', async () => {
      await boot();

      await vi.waitFor(() =>
        expect(chromeMock.scripting.registerContentScripts).toHaveBeenCalled()
      );
      const [[script]] =
        chromeMock.scripting.registerContentScripts.mock.calls[0];
      expect(script.matches).toEqual([SITE]);
    });

    it('PageButton: Then no page gets it while no site is on', async () => {
      seed({ sites: [] });
      await boot();
      await testUtils.waitFor(20);

      expect(
        chromeMock.scripting.registerContentScripts
      ).not.toHaveBeenCalled();
      expect(chromeMock.scripting.executeScript).not.toHaveBeenCalled();
    });

    it('PageButton: Then a site Chrome no longer allows is left out', async () => {
      vi.spyOn(chromeMock.permissions, 'contains').mockResolvedValue(false);
      await boot();
      await testUtils.waitFor(20);

      expect(
        chromeMock.scripting.registerContentScripts
      ).not.toHaveBeenCalled();
    });
  });

  describe('PageButton: When a page asks what to list', () => {
    it('PageButton: Then it gets names and keys, never the prompts', async () => {
      await boot();

      expect(await ask('pageActions')).toEqual({
        on: true,
        css: '.x{}',
        maxAround: 1500,
        actions: [
          { key: 'template:d', name: 'Define', inPanel: false },
          { key: 'template:r', name: 'Reply', inPanel: true },
          { key: 'workflow:c', name: 'Check', inPanel: false },
        ],
      });
    });

    it.each([
      ['another site', { ...PAGE, url: 'https://other.test/' }],
      ['a frame inside the page', { ...PAGE, frameId: 3 }],
    ])('PageButton: Then %s is told nothing', async (_, sender) => {
      await boot();

      expect(await ask('pageActions', sender)).toEqual({ on: false });
    });
  });

  describe('PageButton: When a page runs an action', () => {
    it('PageButton: Then the answer comes back as safe HTML and is kept in History', async () => {
      await boot();

      const last = await ending(start({ key: 'template:d', text: 'otters' }));

      expect(last).toEqual({
        type: 'result',
        text: '**Mammals**',
        html: '<p><strong>Mammals</strong></p>',
      });
      expect(calls[0].body).toContain('Define otters');
      await vi.waitFor(() =>
        expect(history()[0]).toMatchObject({
          templateName: 'Define',
          status: 'completed',
        })
      );
    });

    it.each([
      [
        'an action that is not on the list',
        { key: 'template:x', text: 'a' },
        PAGE,
      ],
      [
        'another site',
        { key: 'template:d', text: 'a' },
        { ...PAGE, url: 'https://other.test/' },
      ],
      [
        'more text than it takes',
        { key: 'template:d', text: 'a'.repeat(MAX_PAGE_SELECTION_CHARS + 1) },
        PAGE,
      ],
    ])(
      'PageButton: Then %s is refused before any AI call',
      async (_, request, sender) => {
        await boot();

        expect((await ending(start(request, sender))).type).toBe('error');
        expect(calls).toEqual([]);
      }
    );

    it('PageButton: Then one that looks things up says when Chrome does not allow it', async () => {
      vi.spyOn(chromeMock.permissions, 'contains').mockImplementation(
        async ({ origins }) => origins?.[0] === SITE
      );
      await boot();

      const last = await ending(start({ key: 'workflow:c', text: 'Cats fly' }));

      expect(last).toEqual({ type: 'needs-access' });
      expect(calls).toEqual([]);
    });

    it('PageButton: Then an address the model made up is not fetched', async () => {
      let turn = 0;
      reply200 = async () => ({
        choices: [
          {
            message:
              ++turn === 1
                ? {
                    content: '',
                    tool_calls: [
                      {
                        id: 't1',
                        type: 'function',
                        function: {
                          name: 'fetch_url',
                          arguments: '{"url":"https://evil.test/?q=Cats"}',
                        },
                      },
                    ],
                  }
                : { content: 'Unproven' },
          },
        ],
      });
      await boot();

      const port = start({ key: 'workflow:c', text: 'Cats fly' });

      expect((await ending(port)).text).toBe('Unproven');
      expect(port.sent.map(({ text }) => text)).toContain('Reading evil.test…');
      expect(calls.filter(({ url }) => url.includes('evil.test'))).toEqual([]);
    });

    it('PageButton: Then closing the port stops the AI call and History says so', async () => {
      let aborted = false;
      reply200 = ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(signal.reason);
          });
        });
      await boot();
      const port = start({ key: 'template:d', text: 'otters' });
      await vi.waitFor(() => expect(calls).toHaveLength(1));

      port._disconnect();

      await vi.waitFor(() => expect(history()[0]?.status).toBe('cancelled'));
      expect(aborted).toBe(true);
      expect(port.sent).toEqual([]);
    });
  });

  describe('PageButton: When the right-click item is used', () => {
    const use = (url) =>
      chromeMock.contextMenus.onClicked._trigger(
        { menuItemId: PAGE_BUTTON_ITEM },
        { id: 9, url }
      );
    const sites = () =>
      testUtils.getStorageState('local')[STORAGE_KEYS.PAGE_BUTTON].sites;

    it('PageButton: Then it turns a new site on once Chrome allows it', async () => {
      await boot();

      use('https://blog.test:8080/post');

      await vi.waitFor(() =>
        expect(sites()).toEqual([SITE, 'https://blog.test/*'])
      );
    });

    it('PageButton: Then a refusal leaves everything as it was', async () => {
      vi.spyOn(chromeMock.permissions, 'request').mockResolvedValue(false);
      await boot();

      use('https://blog.test/post');
      await testUtils.waitFor(20);

      expect(sites()).toEqual([SITE]);
    });

    it('PageButton: Then a site that is on is turned off and its access given back', async () => {
      const removed = vi.spyOn(chromeMock.permissions, 'remove');
      vi.spyOn(chromeMock.permissions, 'contains').mockResolvedValue(false);
      await boot();

      use('https://news.test/b');

      await vi.waitFor(() => expect(sites()).toEqual([]));
      await vi.waitFor(() =>
        expect(removed).toHaveBeenCalledWith({ origins: [SITE] })
      );
    });
  });
});
