/**
 * Background service worker — integration.
 *
 * Primary module: chrome-extension/background/background.js, whose contract is
 * with the Chrome extension APIs and with shared/storage/storage.js — both kept real
 * except for the platform edge, which the chrome mock supplies. The module
 * constructs itself on import, so each case re-imports it against a fresh mock
 * and then drives it through the listeners it actually registered.
 */

import { SELECTION_LABEL } from '../../../chrome-extension/shared/library/selection-run.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { EXTENSION_VERSION } from '../../../chrome-extension/constraints/version.constraints.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';
import { SHORTCUT_COMMAND } from '../../../chrome-extension/constraints/quick-access.constraints.js';
import {
  research,
  summarize,
} from '../integration-examples/background.examples.js';

const BACKGROUND = '../../../chrome-extension/background/background.js';

// Booting the service worker is the subject under test: the module registers
// its listeners and builds its menus as a side effect of being imported.
async function bootBackground() {
  vi.resetModules();
  await import(BACKGROUND);
  // init() is async and cannot be awaited from outside; wait for its last step.
  await vi.waitFor(() => {
    expect(createdMenus().map(({ id }) => id)).toContain('open-popup');
  });
}

// The mock stores values without announcing them, so raise Chrome's event too.
async function changeStored(key, newValue) {
  // Templates and history are kept on this computer.
  await chromeMock.storage.local.set({ [key]: newValue });
  chromeMock.storage.onChanged._trigger({ [key]: { newValue } }, 'local');
}

// The worker reads the overlay's stylesheet from its own package; every fetch
// double here serves it, and leaves the rest to the case.
const OVERLAY_CSS = 'content/content.css';
function servingOverlayCss(fetchDouble) {
  return (url, init) =>
    String(url).endsWith(OVERLAY_CSS)
      ? Promise.resolve({ ok: true, text: async () => '' })
      : fetchDouble(url, init);
}

function createdMenus() {
  return chromeMock.contextMenus.create.mock.calls.map(([menu]) => menu);
}

describe('Background: Given the service worker booted against its real collaborators', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
    // The mock's API methods are plain functions; spy on the ones whose calls
    // are the observable outcome here.
    vi.spyOn(chromeMock.contextMenus, 'create');
    vi.spyOn(chromeMock.contextMenus, 'removeAll');
    vi.spyOn(chromeMock.action, 'setBadgeText');
    vi.spyOn(chromeMock.action, 'setBadgeBackgroundColor');
    vi.spyOn(chromeMock.notifications, 'create');
    vi.spyOn(chromeMock.sidePanel, 'setPanelBehavior');
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.restoreAllMocks();
  });

  describe('Background: When the worker boots', () => {
    it('Background: Then it registers a listener for every Chrome event it must answer', async () => {
      await bootBackground();

      expect(chromeMock.runtime.onInstalled._listeners).not.toHaveLength(0);
      expect(chromeMock.runtime.onStartup._listeners).not.toHaveLength(0);
      expect(chromeMock.contextMenus.onClicked._listeners).not.toHaveLength(0);
    });

    it('Background: Then it opens the side panel from the toolbar icon rather than a popup', async () => {
      await bootBackground();

      expect(chromeMock.sidePanel.setPanelBehavior).toHaveBeenCalledWith({
        openPanelOnActionClick: true,
      });
    });
  });

  describe('Background: When a context menu item is used', () => {
    it('Background: Then it clears existing menus before rebuilding, so a rebuild cannot duplicate ids', async () => {
      await bootBackground();

      expect(
        chromeMock.contextMenus.removeAll.mock.invocationCallOrder[0]
      ).toBeLessThan(
        chromeMock.contextMenus.create.mock.invocationCallOrder[0]
      );
    });

    it('Background: Then it offers a disabled placeholder when no template is stored', async () => {
      await bootBackground();

      const placeholder = createdMenus().find(
        (menu) => menu.id === 'no-templates'
      );
      expect(placeholder).toBeDefined();
      expect(placeholder.enabled).toBe(false);
    });

    it('Background: Then it lists one entry per stored template, under the root menu', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [
          { id: 't1', name: 'Summarize', prompt: 'Summarize {text}' },
          { id: 't2', name: 'Translate', prompt: 'Translate {text}' },
        ],
      });

      await bootBackground();

      const entries = createdMenus().filter((menu) =>
        String(menu.id).startsWith('template-')
      );
      expect(entries).toHaveLength(2);
      expect(entries[0].parentId).toBe('ai-toolbox-main');
      expect(entries.map((menu) => menu.title).join(' ')).toContain(
        'Summarize'
      );
      expect(
        createdMenus().find((menu) => menu.id === 'no-templates')
      ).toBeUndefined();
    });

    it('Background: Then it caps the listed templates and says how many were left out', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: Array.from({ length: 7 }, (_, i) => ({
          id: `t${i}`,
          name: `Template ${i}`,
          prompt: 'x',
        })),
      });

      await bootBackground();

      const entries = createdMenus().filter((menu) =>
        String(menu.id).startsWith('template-')
      );
      expect(entries).toHaveLength(5);
      const overflow = createdMenus().find(
        (menu) => menu.id === 'more-templates'
      );
      expect(overflow.title).toContain('2');
    });
  });

  describe('Background: When the stored templates change', () => {
    it('Background: Then it offers the new template without waiting for a restart', async () => {
      await bootBackground();
      chromeMock.contextMenus.create.mockClear();

      await changeStored(STORAGE_KEYS.TEMPLATES, [
        { id: 't1', name: 'Summarize', prompt: 'Summarize {text}' },
      ]);

      await vi.waitFor(() => {
        expect(createdMenus().map((menu) => menu.id)).toContain('template-t1');
      });
    });

    it('Background: Then it leaves the menus alone when something else changed', async () => {
      await bootBackground();
      chromeMock.contextMenus.removeAll.mockClear();

      await changeStored(STORAGE_KEYS.HISTORY, []);
      await testUtils.waitFor(10);

      expect(chromeMock.contextMenus.removeAll).not.toHaveBeenCalled();
    });
  });

  describe('Background: When a template is run on selected text', () => {
    const tab = { id: 7, windowId: 1 };
    const template = {
      id: 't1',
      name: 'Summarize',
      prompt: 'Summarize {topic} in a {tone} tone',
      inputs: [
        { name: 'topic', label: 'Topic' },
        { name: 'tone', label: 'Tone', defaultValue: 'calm' },
      ],
    };
    let prompts;
    let sent;

    // The page answers only once the script has been injected into it.
    function openPage({ takesScripts = true } = {}) {
      let injected = false;
      vi.spyOn(chromeMock.scripting, 'executeScript').mockImplementation(
        async () => {
          if (!takesScripts) {
            throw new Error('Cannot access a chrome:// URL');
          }
          injected = true;
        }
      );
      vi.spyOn(chromeMock.tabs, 'sendMessage').mockImplementation(
        async (tabId, message) => {
          if (!injected) {
            throw new Error('Receiving end does not exist.');
          }
          sent.push(message);
        }
      );
    }

    async function rightClick(stored, selectionText = 'otters') {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [stored],
        [STORAGE_KEYS.SETTINGS]: {
          provider: 'openai',
        },
      });
      testUtils.addStorageState(
        { [STORAGE_KEYS.API_KEYS]: { openai: 'sk-test' } },
        'local'
      );
      await bootBackground();
      const item = createdMenus().find(({ id }) =>
        /^(template|form)-/.test(id)
      );
      chromeMock.contextMenus.onClicked._trigger(
        { menuItemId: item.id, selectionText },
        tab
      );
      return item;
    }

    function storedHistory() {
      return testUtils.getStorageState('local')[STORAGE_KEYS.HISTORY] ?? [];
    }

    beforeEach(() => {
      prompts = [];
      sent = [];
      globalThis.fetch = vi.fn(
        servingOverlayCss(async (url, { body }) => {
          prompts.push(JSON.parse(body).messages.at(-1).content);
          return {
            ok: true,
            json: async () => ({
              choices: [{ message: { content: 'A sum' } }],
            }),
          };
        })
      );
      vi.spyOn(chromeMock.sidePanel, 'open');
    });

    afterEach(() => {
      delete globalThis.fetch;
    });

    it('Background: Then the selection fills the prompt, and defaults the rest', async () => {
      openPage();
      await rightClick(template);

      await vi.waitFor(() => expect(sent.at(-1)?.result).toBe('A sum'));
      expect(prompts).toEqual(['Summarize otters in a calm tone']);
    });

    it('Background: Then a template with nothing to fill gets the selection after it', async () => {
      openPage();
      await rightClick({
        ...template,
        prompt: 'Fix the spelling:',
        inputs: [],
      });

      await vi.waitFor(() =>
        expect(prompts).toEqual([
          `Fix the spelling:\n\n${SELECTION_LABEL}\notters`,
        ])
      );
    });

    it('Background: Then the run is in the history like any other', async () => {
      openPage();
      await rightClick(template);

      await vi.waitFor(() => expect(storedHistory()).toHaveLength(1));
      expect(storedHistory()[0]).toMatchObject({
        templateId: 't1',
        inputs: { topic: 'otters' },
        result: 'A sum',
        status: 'completed',
      });
    });

    it("Background: Then a page it injects the overlay into is sent the overlay's styles", async () => {
      openPage();
      await rightClick(template);

      await vi.waitFor(() =>
        expect(sent).toContainEqual({ action: 'useStyles', css: '' })
      );
    });

    it('Background: Then a slow reply does not let Chrome stop the worker', async () => {
      openPage();
      const awake = vi.spyOn(chromeMock.runtime, 'getPlatformInfo');
      let reply;
      globalThis.fetch = vi.fn(
        servingOverlayCss(() => new Promise((r) => (reply = r)))
      );
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      try {
        await rightClick(template);
        await vi.waitFor(() => expect(reply).toBeDefined());

        awake.mockClear();
        // Chrome's limit is 30 seconds without a call to it.
        vi.advanceTimersByTime(29 * 1000);
        expect(awake).toHaveBeenCalled();

        reply({
          ok: true,
          json: async () => ({ choices: [{ message: { content: 'Late' } }] }),
        });
        await vi.waitFor(() => expect(sent.at(-1)?.result).toBe('Late'));
        await vi.waitFor(() => expect(vi.getTimerCount()).toBe(0));
      } finally {
        vi.useRealTimers();
      }
    });

    it('Background: Then a page that takes no scripts gets a notification instead', async () => {
      openPage({ takesScripts: false });
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await rightClick(template);

      await vi.waitFor(() =>
        expect(chromeMock.notifications.create).toHaveBeenCalledWith(
          expect.objectContaining({
            title: '“Summarize” is done',
            message: expect.stringContaining('A sum'),
          })
        )
      );
    });

    it('Background: Then one that needs more than that opens its form in the panel', async () => {
      openPage();
      const item = await rightClick({
        ...template,
        inputs: [{ name: 'topic' }, { name: 'tone' }],
      });

      expect(item.title).toMatch(/…$/);
      // Already open by now: Chrome allows it only while handling the click.
      expect(chromeMock.sidePanel.open).toHaveBeenCalledWith({ tabId: 7 });
      await vi.waitFor(() =>
        expect(testUtils.getStorageState('session').run_request).toEqual({
          type: 'template',
          id: 't1',
          selectedText: 'otters',
          windowId: 1,
        })
      );
      expect(prompts).toEqual([]);
    });
  });

  describe('Background: When the user has chosen what to reach from a selection', () => {
    const tab = { id: 7, windowId: 1 };
    let prompts;
    let sent;

    // The page answers once the overlay is injected, and reports `selection`
    // when the worker reads what is selected.
    function openPage(selection) {
      let injected = false;
      vi.spyOn(chromeMock.scripting, 'executeScript').mockImplementation(
        async ({ func }) => {
          if (func) {
            return [{ result: selection }];
          }
          injected = true;
          return [];
        }
      );
      vi.spyOn(chromeMock.tabs, 'sendMessage').mockImplementation(
        async (tabId, message) => {
          if (!injected) {
            throw new Error('Receiving end does not exist.');
          }
          sent.push(message);
        }
      );
    }

    async function bootWith(choices) {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [summarize],
        [STORAGE_KEYS.WORKFLOWS]: [research],
        [STORAGE_KEYS.QUICK_ACCESS]: choices,
        [STORAGE_KEYS.SETTINGS]: {
          provider: 'openai',
        },
      });
      testUtils.addStorageState(
        { [STORAGE_KEYS.API_KEYS]: { openai: 'sk-test' } },
        'local'
      );
      await bootBackground();
    }

    function pressShortcut() {
      chromeMock.commands.onCommand._trigger(SHORTCUT_COMMAND, tab);
    }

    beforeEach(() => {
      prompts = [];
      sent = [];
      globalThis.fetch = vi.fn(
        servingOverlayCss(async (url, { body }) => {
          prompts.push(JSON.parse(body).messages.at(-1).content);
          return {
            ok: true,
            json: async () => ({
              choices: [{ message: { content: 'A sum' } }],
            }),
          };
        })
      );
      vi.spyOn(chromeMock.sidePanel, 'open');
      vi.spyOn(chromeMock.tabs, 'create');
    });

    afterEach(() => {
      delete globalThis.fetch;
    });

    it('Background: Then the menu lists what was chosen, in the order chosen, workflows included', async () => {
      await bootWith({ menu: ['workflow:w1', 'template:t1'] });

      const entries = createdMenus().filter(({ id }) =>
        /^(template|form|workflow)-/.test(id)
      );
      expect(entries.map(({ id }) => id)).toEqual([
        'workflow-w1',
        'template-t1',
      ]);
    });

    it('Background: Then a workflow picked from the menu opens in the panel with the selection', async () => {
      await bootWith({ menu: ['workflow:w1'] });

      chromeMock.contextMenus.onClicked._trigger(
        { menuItemId: 'workflow-w1', selectionText: 'otters' },
        tab
      );

      expect(chromeMock.sidePanel.open).toHaveBeenCalledWith({ tabId: 7 });
      await vi.waitFor(() =>
        expect(testUtils.getStorageState('session').run_request).toEqual({
          type: 'workflow',
          id: 'w1',
          selectedText: 'otters',
          windowId: 1,
        })
      );
    });

    it('Background: Then the menu leads to Settings, where its entries are chosen', async () => {
      await bootWith({});

      chromeMock.contextMenus.onClicked._trigger(
        { menuItemId: 'menu-settings', selectionText: 'otters' },
        tab
      );

      await vi.waitFor(() =>
        expect(chromeMock.tabs.create).toHaveBeenCalledWith({
          url: expect.stringMatching(/settings\/settings\.html.*#quickAccess$/),
        })
      );
    });

    it('Background: Then a new choice rebuilds the menu without waiting for a restart', async () => {
      await bootWith({});
      chromeMock.contextMenus.create.mockClear();

      const choices = { menu: ['workflow:w1'] };
      await chromeMock.storage.sync.set({
        [STORAGE_KEYS.QUICK_ACCESS]: choices,
      });
      chromeMock.storage.onChanged._trigger(
        { [STORAGE_KEYS.QUICK_ACCESS]: { newValue: choices } },
        'sync'
      );

      await vi.waitFor(() =>
        expect(createdMenus().map(({ id }) => id)).toContain('workflow-w1')
      );
    });

    it('Background: Then a shortcut runs its template on the selected text', async () => {
      openPage('otters');
      await bootWith({ shortcut: 'template:t1' });

      pressShortcut();

      await vi.waitFor(() => expect(prompts).toEqual(['Summarize otters']));
    });

    it('Background: Then a shortcut with nothing set says where to set it', async () => {
      openPage('otters');
      await bootWith({ shortcut: '' });

      pressShortcut();

      await vi.waitFor(() =>
        expect(chromeMock.notifications.create).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'The shortcut runs nothing yet' })
        )
      );
      expect(prompts).toEqual([]);
    });

    it('Background: Then a shortcut pressed with nothing selected asks for a selection instead of running', async () => {
      openPage('');
      await bootWith({ shortcut: 'template:t1' });

      pressShortcut();

      await vi.waitFor(() =>
        expect(sent).toContainEqual(
          expect.objectContaining({
            action: 'showError',
            message: expect.stringContaining('Select some text'),
          })
        )
      );
      expect(prompts).toEqual([]);
    });

    it('Background: Then a shortcut for a workflow opens the panel at once, with the selection', async () => {
      openPage('otters');
      await bootWith({ shortcut: 'workflow:w1' });

      pressShortcut();

      expect(chromeMock.sidePanel.open).toHaveBeenCalledWith({ tabId: 7 });
      await vi.waitFor(() =>
        expect(testUtils.getStorageState('session').run_request).toEqual({
          type: 'workflow',
          id: 'w1',
          selectedText: 'otters',
          windowId: 1,
        })
      );
    });
  });

  describe('Background: When the extension is installed', () => {
    it('Background: Then the starter templates are there before the panel is opened', async () => {
      await bootBackground();

      chromeMock.runtime.onInstalled._trigger({ reason: 'install' });

      await vi.waitFor(() =>
        expect(
          Object.keys(testUtils.getStorageState('local')).some((key) =>
            key.startsWith(STORAGE_KEYS.TEMPLATES)
          )
        ).toBe(true)
      );
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('local')[STORAGE_KEYS.TEMPLATES_SEEDED]
        ).toBe(true)
      );
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('local')[STORAGE_KEYS.WORKFLOWS_SEEDED]
        ).toBe(true)
      );
    });

    it('Background: Then it announces itself once on a fresh install', async () => {
      await bootBackground();

      chromeMock.runtime.onInstalled._trigger({ reason: 'install' });
      await vi.waitFor(() => {
        expect(chromeMock.notifications.create).toHaveBeenCalled();
      });

      const [id, notification] =
        chromeMock.notifications.create.mock.calls.at(-1);
      expect(id).toBe('welcome');
      expect(notification.title).toContain('AI Toolbox');
    });

    it('Background: Then it resolves the welcome icon absolutely, since the worker runs from /background/', async () => {
      await bootBackground();

      chromeMock.runtime.onInstalled._trigger({ reason: 'install' });
      await vi.waitFor(() => {
        expect(chromeMock.notifications.create).toHaveBeenCalled();
      });

      const [, notification] =
        chromeMock.notifications.create.mock.calls.at(-1);
      expect(notification.iconUrl).not.toMatch(/^icons\//);
      expect(notification.iconUrl).toContain('icons/icon-48.png');
    });

    it('Background: Then it does not announce itself on an update', async () => {
      await bootBackground();
      chromeMock.notifications.create.mockClear();

      chromeMock.runtime.onInstalled._trigger({
        reason: 'update',
        previousVersion: '1.0.0',
      });
      await testUtils.waitFor(10);

      expect(chromeMock.notifications.create).not.toHaveBeenCalled();
    });
  });

  describe('Background: When Chrome starts up', () => {
    it('Background: Then it rebuilds the context menus so they survive a worker restart', async () => {
      await bootBackground();
      chromeMock.contextMenus.removeAll.mockClear();

      chromeMock.runtime.onStartup._trigger();

      await vi.waitFor(() => {
        expect(chromeMock.contextMenus.removeAll).toHaveBeenCalled();
      });
    });
  });

  it('Background: Then it runs against the version the constraints file declares', () => {
    expect(chromeMock.runtime.getManifest().version).toBe(EXTENSION_VERSION);
  });
});
