/**
 * Side panel — integration.
 *
 * Primary module: chrome-extension/sidepanel/sidepanel.js, whose contract is
 * with the shared managers it composes (template, workflow, history, storage)
 * and with its own markup. Both are kept real: the page's actual
 * sidepanel.html is loaded into jsdom rather than a hand-written stand-in, so
 * a renamed element or a removed container fails here instead of passing
 * against a mock DOM that no longer matches the page.
 *
 * The module boots on DOMContentLoaded and exposes itself as
 * window.aiToolboxSidePanel, which is the handle every case drives it through.
 *
 * Origin: layout.adr-4.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import {
  browserIs,
  installChromeModel,
  noChromeModel,
} from '../support/chrome-model.mock.js';
import { fixtures } from '../unit-examples/test-data.examples.js';
import { STORAGE_KEYS } from '../../chrome-extension/constraints/storage.constraints.js';

const SIDEPANEL = '../../chrome-extension/sidepanel/sidepanel.js';

const PAGE_HTML = readFileSync(
  resolve(__dirname, '../../chrome-extension/sidepanel/sidepanel.html'),
  'utf8'
);

// The page's own <body>, minus its <script> tags — the module under test is
// imported directly instead of being loaded by the page.
function mountPage() {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(PAGE_HTML);
  if (!body) {
    throw new Error('sidepanel.html has no <body> to mount');
  }
  document.body.innerHTML = body[1].replace(/<script[\s\S]*?<\/script>/gi, '');
}

async function bootSidePanel() {
  mountPage();
  vi.resetModules();
  const listen = vi.spyOn(document, 'addEventListener');
  await import(SIDEPANEL);
  const [, boot] = listen.mock.calls.find(
    ([type]) => type === 'DOMContentLoaded'
  );
  listen.mockRestore();
  document.dispatchEvent(new Event('DOMContentLoaded'));
  // The document outlives the case; left listening, this module would boot a
  // second panel into the next one's page.
  document.removeEventListener('DOMContentLoaded', boot);
  await vi.waitFor(() => {
    expect(window.aiToolboxSidePanel).toBeDefined();
  });
  const app = window.aiToolboxSidePanel;
  // init() is async and unawaitable from outside; wait for its data load.
  await vi.waitFor(() => {
    expect(app.settings).not.toBeNull();
  });
  return app;
}

// As Settings in another tab does: the change arrives as a storage event.
async function turnAssistantOffElsewhere() {
  const value = { shown: false };
  await chrome.storage.sync.set({ [STORAGE_KEYS.ASSISTANT]: value });
  testUtils.triggerEvent(
    'storage.onChanged',
    { [STORAGE_KEYS.ASSISTANT]: { newValue: value } },
    'sync'
  );
}

describe('Sidepanel: Given the side panel booted against its real markup', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    document.body.innerHTML = '';
    delete window.aiToolboxSidePanel;
    vi.restoreAllMocks();
  });

  describe('Sidepanel: When the panel boots', () => {
    it('Sidepanel: Then it finds every container its markup promises', async () => {
      const app = await bootSidePanel();

      expect(app).toBeDefined();
      for (const id of [
        'templatesList',
        'workflowsList',
        'historyList',
        'templatesEmpty',
        'workflowsEmpty',
        'historyEmpty',
        'editorTabsRow',
        'toastContainer',
      ]) {
        expect(document.getElementById(id)).not.toBeNull();
      }
    });

    it('Sidepanel: Then it opens on the templates section', async () => {
      const app = await bootSidePanel();

      expect(app.currentSection).toBe('templates');
    });

    it('Sidepanel: Then it loads templates, workflows and history through the real managers', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [fixtures.templates.email],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });

      const app = await bootSidePanel();

      expect(app.templates.map((t) => t.name)).toContain(
        fixtures.templates.email.name
      );
      expect(Array.isArray(app.workflows)).toBe(true);
      expect(Array.isArray(app.history)).toBe(true);
    });
  });

  describe('Sidepanel: When the panel renders its lists', () => {
    it('Sidepanel: Then it renders one card per stored template', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [
          fixtures.templates.email,
          fixtures.templates.codeDoc,
        ],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });

      await bootSidePanel();

      const list = document.getElementById('templatesList');
      await vi.waitFor(() => {
        expect(list.children.length).toBeGreaterThan(0);
      });
      expect(list.textContent).toContain(fixtures.templates.email.name);
      expect(list.textContent).toContain(fixtures.templates.codeDoc.name);
    });

    it('Sidepanel: Then it shows the empty state when nothing is stored', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });

      await bootSidePanel();

      const empty = document.getElementById('templatesEmpty');
      await vi.waitFor(() => {
        expect(empty.classList.contains('hidden')).toBe(false);
      });
    });

    it('Sidepanel: Then it escapes a template name rather than rendering it as markup', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [
          { ...fixtures.templates.email, name: '<img src=x onerror=alert(1)>' },
        ],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });

      await bootSidePanel();

      const list = document.getElementById('templatesList');
      await vi.waitFor(() => {
        expect(list.children.length).toBeGreaterThan(0);
      });
      expect(list.querySelector('img')).toBeNull();
    });
  });

  describe('Sidepanel: When history is opened', () => {
    async function showHistory(entry) {
      testUtils.setStorageState({
        [STORAGE_KEYS.HISTORY]: [entry],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      await bootSidePanel();
      document.getElementById('tab-history').click();
      const list = document.getElementById('historyList');
      await vi.waitFor(() => {
        expect(list.children.length).toBeGreaterThan(0);
      });
      return list;
    }

    it('Sidepanel: Then a kept chat shows as a chat, and Continue opens it where it was left', async () => {
      const list = await showHistory({
        id: 'chat-1',
        kind: 'chat',
        templateId: null,
        templateName: 'Trip plan',
        inputs: {},
        messages: [
          { role: 'user', content: 'Plan a trip' },
          { role: 'assistant', content: 'Where to?' },
        ],
        result: 'You: Plan a trip\n\nAssistant: Where to?',
        status: 'completed',
        timestamp: new Date().toISOString(),
      });

      expect(list.querySelector('.status-badge').textContent).toBe('chat');
      expect(list.querySelector('[data-action="rerun"]')).toBeNull();
      list.querySelector('[data-action="continue"]').click();

      await vi.waitFor(() =>
        expect(
          document.querySelectorAll('.editor-tab-section .chat-message')
        ).toHaveLength(2)
      );
      expect(
        document.querySelector('.editor-tab-section .editor-tab-title')
          .textContent
      ).toBe('Trip plan');
    });

    it('Sidepanel: Then Continue on a run opens it with its result and the conversation about it', async () => {
      const template = fixtures.templates.email;
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [template],
        [STORAGE_KEYS.HISTORY]: [
          {
            id: 'run-1',
            templateId: template.id,
            templateName: template.name,
            inputs: {},
            messages: [
              { role: 'user', content: 'Go' },
              { role: 'assistant', content: 'Done' },
              { role: 'user', content: 'Again' },
              { role: 'assistant', content: 'Done twice' },
            ],
            result: 'Done',
            status: 'completed',
            timestamp: new Date().toISOString(),
          },
        ],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      await bootSidePanel();
      document.getElementById('tab-history').click();
      const list = document.getElementById('historyList');
      await vi.waitFor(() =>
        expect(list.querySelector('[data-action="continue"]')).not.toBeNull()
      );

      list.querySelector('[data-action="continue"]').click();

      await vi.waitFor(() =>
        expect(
          document.querySelectorAll('.editor-tab-section .chat-message')
        ).toHaveLength(4)
      );
      expect(
        document.querySelector(
          '.editor-tab-section [data-role="result-content"]'
        ).textContent
      ).toBe('Done');
    });

    it('Sidepanel: Then a run that returned nothing offers no Continue', async () => {
      const list = await showHistory({
        id: 'run-1',
        templateId: 't1',
        templateName: 'Greeter',
        inputs: {},
        result: '',
        status: 'failed',
        timestamp: new Date().toISOString(),
      });

      expect(list.querySelector('[data-action="continue"]')).toBeNull();
    });

    it('Sidepanel: Then it names the delete button, which shows only an icon', async () => {
      const list = await showHistory({
        id: 'h1',
        templateId: 't1',
        templateName: 'Greeter',
        inputs: {},
        result: 'Hello Ada',
        status: 'completed',
        timestamp: new Date().toISOString(),
      });

      const remove = list.querySelector('[data-action="delete"]');
      expect(remove.getAttribute('aria-label')).toBeTruthy();
    });

    it('Sidepanel: Then it offers no copy button for a run that produced nothing', async () => {
      const list = await showHistory({
        id: 'h2',
        templateId: 't1',
        templateName: 'Greeter',
        inputs: {},
        result: '',
        status: 'failed',
        timestamp: new Date().toISOString(),
      });

      expect(list.querySelector('[data-action="copy"]')).toBeNull();
      expect(list.querySelector('[data-action="rerun"]')).not.toBeNull();
    });

    it('Sidepanel: Then a failed run says why it failed', async () => {
      const list = await showHistory({
        id: 'h3',
        templateId: 't1',
        templateName: 'Greeter',
        inputs: {},
        result: '',
        error: 'OpenAI API key not configured.',
        status: 'failed',
        timestamp: new Date().toISOString(),
      });

      expect(list.querySelector('.history-entry-error').textContent).toBe(
        'OpenAI API key not configured.'
      );
    });

    it('Sidepanel: Then a long result starts folded and opens on request', async () => {
      const list = await showHistory({
        id: 'h4',
        templateId: 't1',
        templateName: 'Greeter',
        inputs: {},
        result: 'line\n'.repeat(10),
        status: 'completed',
        duration: 2300,
        timestamp: new Date().toISOString(),
      });
      const result = list.querySelector('.history-entry-result');
      const more = list.querySelector('[data-action="expand"]');
      expect(result.classList.contains('folded')).toBe(true);
      expect(list.querySelector('.history-entry-meta').textContent).toContain(
        '2.3 s'
      );

      more.click();

      await vi.waitFor(() =>
        expect(
          list
            .querySelector('.history-entry-result')
            .classList.contains('folded')
        ).toBe(false)
      );
      const opened = list.querySelector('[data-action="expand"]');
      expect(opened.getAttribute('aria-expanded')).toBe('true');
      expect(opened.textContent).toBe('Show less');
    });
  });

  describe('Sidepanel: When the toolbox assistant is on, as it is at first', () => {
    const layer = () => document.querySelector('.assistant-layer');
    const figure = () => document.querySelector('.assistant-figure');
    const toolbox = () => document.querySelector('.assistant-layer .toolbox');
    const bubbles = () => document.querySelector('.assistant-bubbles');
    // Where it stands, from the translate its button is moved by.
    const standsAt = () => {
      const [x, y] = figure()
        .style.transform.match(/-?[\d.]+/g)
        .map(Number);
      return { x, y };
    };
    const pointer = (type, x, y) =>
      figure().dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          button: 0,
          clientX: x,
          clientY: y,
        })
      );
    const press = (key) =>
      figure().dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
    const chatTabs = () =>
      document.querySelectorAll('.editor-tab-section').length;

    it('Sidepanel: Then it stands on its own in the bottom-right corner, above everything, and says the notifications', async () => {
      await bootSidePanel();

      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      expect(layer().getAttribute('popover')).toBe('manual');
      expect(layer().parentElement).toBe(document.body);
      expect(document.body.classList.contains('assistant-on')).toBe(true);
      // jsdom's window is 1024 × 768 and lays out nothing, so the footer is 0
      // high: 12 px from the right and 8 px from the bottom, less its size.
      expect(standsAt()).toEqual({ x: 1024 - 12 - 76, y: 768 - 8 - 85 });
      expect(document.getElementById('toastContainer').parentElement).toBe(
        bubbles()
      );
      expect(bubbles().classList.contains('above')).toBe(true);
      expect(bubbles().classList.contains('from-right')).toBe(true);
    });

    it('Sidepanel: Then it stands where it was last put, on any device', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.ASSISTANT]: {
          shown: true,
          place: { right: 100, bottom: 200 },
        },
      });

      await bootSidePanel();

      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      expect(standsAt()).toEqual({ x: 1024 - 100 - 76, y: 768 - 200 - 85 });
    });

    it('Sidepanel: Then it talks and reacts to what it says, and thinks while something works', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      const { Toast, signalBusy } =
        await import('../../chrome-extension/shared/components/index.js');

      Toast.show('Broke', 'error');
      signalBusy(true);

      expect(toolbox().classList.contains('do-talk')).toBe(true);
      expect(toolbox().classList.contains('do-error')).toBe(true);
      expect(toolbox().classList.contains('is-thinking')).toBe(true);
      expect(bubbles().textContent).toContain('Broke');
      signalBusy(false);
      expect(toolbox().classList.contains('is-thinking')).toBe(false);
    });

    it('Sidepanel: Then dragged, it is carried, stays where it is dropped, and the drop opens nothing', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      const from = standsAt();

      pointer('pointerdown', 500, 500);
      pointer('pointermove', 400, 300);
      expect(toolbox().classList.contains('is-carried')).toBe(true);
      pointer('pointerup', 400, 300);
      figure().click();

      expect(toolbox().classList.contains('is-carried')).toBe(false);
      expect(toolbox().classList.contains('do-land')).toBe(true);
      expect(standsAt()).toEqual({ x: from.x - 100, y: from.y - 200 });
      expect(chatTabs()).toBe(0);
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('sync')[STORAGE_KEYS.ASSISTANT].place
        ).toEqual({ right: 112, bottom: 208 })
      );
    });

    it('Sidepanel: Then shaken about and put down, it is dizzy rather than landing', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());

      pointer('pointerdown', 500, 500);
      for (let i = 0; i < 6; i += 1) {
        pointer('pointermove', 300, 500);
        pointer('pointermove', 500, 500);
      }
      pointer('pointerup', 500, 500);

      expect(toolbox().classList.contains('do-dizzy')).toBe(true);
      expect(toolbox().classList.contains('do-land')).toBe(false);
    });

    it('Sidepanel: Then clicked, it opens a chat', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());

      figure().click();

      expect(chatTabs()).toBe(1);
      expect(toolbox().classList.contains('do-giggle')).toBe(true);
    });

    it('Sidepanel: Then clicked with a coffee in hand, it throws the coffee away and opens nothing', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      // As the coffee scene leaves it: back at its spot, cup in hand.
      toolbox().classList.add('holds-coffee');

      figure().click();

      expect(toolbox().classList.contains('holds-coffee')).toBe(false);
      expect(toolbox().classList.contains('do-throw')).toBe(true);
      expect(chatTabs()).toBe(0);
      figure().click();
      expect(chatTabs()).toBe(1);
    });

    it('Sidepanel: Then Escape on it hushes a notification', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      const { Toast } =
        await import('../../chrome-extension/shared/components/index.js');
      Toast.show('Broke', 'error');

      press('Escape');

      await vi.waitFor(() =>
        expect(bubbles().querySelector('.toast')).toBeNull()
      );
    });

    it('Sidepanel: Then the arrow keys walk it, and Home sends it back to its corner', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      const home = standsAt();

      press('ArrowLeft');
      press('ArrowUp');

      expect(standsAt()).toEqual({ x: home.x - 24, y: home.y - 24 });
      expect(toolbox().classList.contains('is-walking')).toBe(true);
      expect(toolbox().classList.contains('faces-left')).toBe(false);
      press('Home');
      expect(standsAt()).toEqual(home);
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('sync')[STORAGE_KEYS.ASSISTANT].place
        ).toBeNull()
      );
    });

    it('Sidepanel: Then it never leaves the window', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());

      pointer('pointerdown', 500, 500);
      pointer('pointermove', 5000, 5000);
      pointer('pointerup', 5000, 5000);

      expect(standsAt()).toEqual({ x: 1024 - 76 - 6, y: 768 - 85 - 6 });
    });

    it('Sidepanel: Then turned off elsewhere, it goes and notifications are ordinary again', async () => {
      await bootSidePanel();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());

      await turnAssistantOffElsewhere();

      await vi.waitFor(() => expect(layer()).toBeNull());
      expect(document.body.classList.contains('assistant-on')).toBe(false);
      expect(
        document.getElementById('toastContainer').closest('.assistant-layer')
      ).toBeNull();
      expect(
        document.getElementById('toastContainer').nextElementSibling.tagName
      ).toBe('FOOTER');
    });

    it('Sidepanel: Then off from the start, nothing of it is drawn', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.ASSISTANT]: { shown: false },
      });

      await bootSidePanel();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(layer()).toBeNull();
      expect(document.body.classList.contains('assistant-on')).toBe(false);
    });
  });

  describe('Sidepanel: When the user moves between tabs', () => {
    it('Sidepanel: Then it switches the active section when a nav tab is clicked', async () => {
      const app = await bootSidePanel();

      document.getElementById('tab-history').click();

      await vi.waitFor(() => {
        expect(app.currentSection).toBe('history');
      });
      expect(
        document.getElementById('history').classList.contains('active')
      ).toBe(true);
      expect(
        document.getElementById('templates').classList.contains('active')
      ).toBe(false);
    });

    it('Sidepanel: Then it remembers the section across a reload', async () => {
      const app = await bootSidePanel();
      document.getElementById('tab-workflows').click();
      await vi.waitFor(() => {
        expect(app.currentSection).toBe('workflows');
      });

      const reopened = await bootSidePanel();

      expect(reopened.currentSection).toBe('workflows');
    });
  });

  describe('Sidepanel: When editors are open beside the lists', () => {
    const inTabOrder = (row) =>
      [...document.querySelectorAll(`${row} [role="tab"]`)].filter(
        (tab) => tab.tabIndex === 0
      );
    const editors = () => [...document.querySelectorAll('.nav-tab-editor')];

    async function openEditor() {
      const app = await bootSidePanel();
      document.getElementById('createTemplateBtn').click();
      await vi.waitFor(() =>
        expect(
          document.querySelector('[data-role="template-name"]')
        ).not.toBeNull()
      );
      await testUtils.waitFor(0);
      return app;
    }

    it('Sidepanel: Then each row of tabs can be reached with Tab', async () => {
      await openEditor();

      expect(inTabOrder('.nav-tabs')).toHaveLength(1);
      expect(inTabOrder('#editorTabsRow')).toHaveLength(1);

      document.getElementById('tab-history').click();
      expect(inTabOrder('.nav-tabs')).toEqual([
        document.getElementById('tab-history'),
      ]);
      expect(inTabOrder('#editorTabsRow')).toHaveLength(1);
    });

    it('Sidepanel: Then closing one with unsaved changes asks first', async () => {
      await openEditor();
      document.querySelector('[data-role="template-name"]').value = 'Half done';

      editors()[0].querySelector('.nav-tab-close').click();
      expect(document.querySelector('.modal-title').textContent).toBe(
        'Discard unsaved changes?'
      );
      document.querySelector('.cancel-btn').click();
      await testUtils.waitFor(0);
      expect(editors()).toHaveLength(1);

      editors()[0].querySelector('.nav-tab-close').click();
      [...document.querySelectorAll('.confirm-btn')].at(-1).click();
      await vi.waitFor(() => expect(editors()).toHaveLength(0));
    });

    it('Sidepanel: Then one nobody typed in closes without asking', async () => {
      const app = await openEditor();

      editors()[0].querySelector('.nav-tab-close').click();

      await vi.waitFor(() => expect(editors()).toHaveLength(0));
      expect(document.querySelector('.modal-overlay')).toBeNull();
      expect(app.currentSection).toBe('templates');
    });
  });

  describe('Sidepanel: When a list is narrowed by a search', () => {
    async function searchTemplates(text) {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [
          fixtures.templates.email,
          fixtures.templates.codeDoc,
        ],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      await bootSidePanel();
      const input = document.getElementById('templateSearch');
      await vi.waitFor(() => {
        input.value = text;
        input.dispatchEvent(new Event('input'));
        expect(input.getAttribute('aria-expanded')).toBe('true');
      });
      await testUtils.waitFor(350);
    }
    const cards = () => document.getElementById('templatesList').children;

    it('Sidepanel: Then a change made elsewhere leaves it narrowed', async () => {
      await searchTemplates('email');
      expect(cards()).toHaveLength(1);

      const { email, codeDoc } = fixtures.templates;
      const changed = [{ ...email, name: 'Email, renamed' }, codeDoc];
      await chromeMock.storage.local.set({ [STORAGE_KEYS.TEMPLATES]: changed });
      chromeMock.storage.onChanged._trigger(
        { [STORAGE_KEYS.TEMPLATES]: { newValue: changed } },
        'local'
      );

      await vi.waitFor(() =>
        expect(cards()[0].textContent).toContain('renamed')
      );
      expect(cards()).toHaveLength(1);
    });

    it('Sidepanel: Then finding nothing is not taken for having nothing', async () => {
      await searchTemplates('zebra');

      const noMatches = document.getElementById('templatesNoMatches');
      expect(noMatches.classList.contains('hidden')).toBe(false);
      expect(noMatches.textContent).toContain('“zebra”');
      expect(
        document.getElementById('templatesEmpty').classList.contains('hidden')
      ).toBe(true);
    });
  });

  describe('Sidepanel: When a change arrives from elsewhere', () => {
    it('Sidepanel: Then the lists it does not touch keep their elements and focus', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [
          fixtures.templates.email,
          fixtures.templates.codeDoc,
        ],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      const app = await bootSidePanel();
      await vi.waitFor(() => expect(app.templates).toHaveLength(2));
      await testUtils.waitFor(10);
      const card = document.getElementById('templatesList').children[1];
      const edit = card.querySelector('[data-action="edit"]');
      edit.focus();

      chromeMock.storage.onChanged._trigger({ history: {} }, 'local');
      await testUtils.waitFor(200);
      expect(document.getElementById('templatesList').children[1]).toBe(card);

      // And one that does keeps focus on the same button of the same card.
      const changed = [
        { ...fixtures.templates.email, name: 'Renamed' },
        fixtures.templates.codeDoc,
      ];
      await chromeMock.storage.local.set({ [STORAGE_KEYS.TEMPLATES]: changed });
      chromeMock.storage.onChanged._trigger({ templates: {} }, 'local');
      await vi.waitFor(() =>
        expect(document.getElementById('templatesList').textContent).toContain(
          'Renamed'
        )
      );
      expect(document.activeElement.getAttribute('aria-label')).toBe(
        'Edit template Code Documentation'
      );
    });
  });

  describe('Sidepanel: When a run is started from outside a form', () => {
    const workflow = {
      id: 'w1',
      name: 'Flow',
      description: '',
      createdAt: new Date(0).toISOString(),
      steps: [
        {
          id: 's1',
          name: 'Draft',
          type: 'prompt',
          outputKey: 'draft',
          prompt: 'On {topic}',
        },
      ],
    };

    it('Sidepanel: Then “Rerun” opens a workflow too, filled in as it was', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.WORKFLOWS]: [workflow],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      testUtils.setStorageState(
        {
          [STORAGE_KEYS.HISTORY]: [
            {
              id: 'h1',
              templateId: 'w1',
              templateName: 'Flow (workflow)',
              inputs: { topic: 'otters' },
              result: 'x',
              status: 'completed',
              timestamp: new Date().toISOString(),
            },
            {
              id: 'h2',
              templateId: 'gone',
              templateName: 'Old one',
              inputs: {},
              result: 'x',
              status: 'completed',
              timestamp: new Date(Date.now() - 86_400_000).toISOString(),
            },
          ],
        },
        'local'
      );
      await bootSidePanel();
      await testUtils.waitFor(10);
      const [flow, gone] = document.querySelectorAll('[data-action="rerun"]');

      flow.click();
      await vi.waitFor(() =>
        expect(document.querySelector('[name="topic"]')?.value).toBe('otters')
      );

      gone.click();
      await vi.waitFor(() =>
        expect(document.getElementById('toastContainer').textContent).toContain(
          'has been deleted'
        )
      );
    });

    it('Sidepanel: Then a template picked by right-click opens with the selection in it', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [fixtures.templates.email],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      await chromeMock.storage.session.set({
        run_request: {
          type: 'template',
          id: fixtures.templates.email.id,
          selectedText: 'Dear Ada',
          windowId: 1,
        },
      });

      await bootSidePanel();

      await vi.waitFor(() =>
        expect(document.querySelector('[name="email_content"]')?.value).toBe(
          'Dear Ada'
        )
      );
      expect(testUtils.getStorageState('session')).toEqual({});
    });
  });

  describe('Sidepanel: When Settings says what to open on', () => {
    // A fresh panel: nothing kept from a visit to Settings.
    beforeEach(() => {
      window.sessionStorage.clear();
    });

    // The email template, and `more` beside it; storage is replaced whole.
    function store(more = {}) {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES]: [fixtures.templates.email],
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
        ...more,
      });
    }

    function activeTitle() {
      return document.querySelector(
        '.editor-tab-section.active .editor-tab-title'
      )?.textContent;
    }

    it('Sidepanel: Then it opens on its lists while nothing is chosen', async () => {
      store();
      const app = await bootSidePanel();
      await testUtils.waitFor(10);

      expect(app.editorTabs.open.size).toBe(0);
    });

    it('Sidepanel: Then it opens the chosen template ready to run', async () => {
      store({
        [STORAGE_KEYS.QUICK_ACCESS]: {
          start: `template:${fixtures.templates.email.id}`,
        },
      });

      await bootSidePanel();

      await vi.waitFor(() =>
        expect(activeTitle()).toBe(`Run: ${fixtures.templates.email.name}`)
      );
    });

    it('Sidepanel: Then “last used” opens the run form opened last time', async () => {
      store({
        [STORAGE_KEYS.QUICK_ACCESS]: { start: 'last' },
      });
      const first = await bootSidePanel();
      first.editorTabs.add('template', 'run', fixtures.templates.email.id);
      await vi.waitFor(() =>
        expect(testUtils.getStorageState('local')[STORAGE_KEYS.LAST_USED]).toBe(
          `template:${fixtures.templates.email.id}`
        )
      );
      document.body.innerHTML = '';

      await bootSidePanel();

      await vi.waitFor(() =>
        expect(activeTitle()).toBe(`Run: ${fixtures.templates.email.name}`)
      );
    });

    it('Sidepanel: Then coming back from Settings does not open it again', async () => {
      store({
        [STORAGE_KEYS.QUICK_ACCESS]: {
          start: `template:${fixtures.templates.email.id}`,
        },
      });
      const first = await bootSidePanel();
      await vi.waitFor(() => expect(first.editorTabs.open.size).toBe(1));
      // What going to Settings keeps, after the tab was closed.
      window.sessionStorage.setItem('aiToolbox.openEditorTabs', '[]');
      document.body.innerHTML = '';

      const back = await bootSidePanel();
      await testUtils.waitFor(10);

      expect(back.editorTabs.open.size).toBe(0);
    });

    it('Sidepanel: Then a workflow asked for from a page opens with the selection in it', async () => {
      store({
        [STORAGE_KEYS.WORKFLOWS]: [
          {
            id: 'w1',
            name: 'Flow',
            createdAt: new Date(0).toISOString(),
            steps: [
              {
                id: 's1',
                name: 'Draft',
                type: 'prompt',
                outputKey: 'draft',
                prompt: 'On {topic}',
              },
            ],
          },
        ],
        [STORAGE_KEYS.QUICK_ACCESS]: {
          start: `template:${fixtures.templates.email.id}`,
        },
      });
      await chromeMock.storage.session.set({
        run_request: {
          type: 'workflow',
          id: 'w1',
          selectedText: 'otters',
          windowId: 1,
        },
      });

      const app = await bootSidePanel();

      await vi.waitFor(() =>
        expect(document.querySelector('[name="topic"]')?.value).toBe('otters')
      );
      // The run asked for, not the start entry beside it.
      expect(app.editorTabs.open.size).toBe(1);
    });
  });

  describe('Sidepanel: When it is opened in full screen', () => {
    afterEach(() => {
      window.history.replaceState(null, '', '/');
    });

    it('Sidepanel: Then it goes on with the editor that was open', async () => {
      const app = await bootSidePanel();
      const [template] = app.templates;
      app.editorTabs.add('template', 'run', template.id);
      const create = vi.spyOn(chrome.tabs, 'create');

      document.getElementById('expandBtn').click();

      const { search } = new URL(create.mock.calls[0][0].url);
      window.history.replaceState(null, '', `/${search}`);
      const fullScreen = await bootSidePanel();
      await vi.waitFor(() =>
        expect(
          document.querySelector('.editor-tab-section.active .editor-tab-title')
            .textContent
        ).toBe(`Run: ${template.name}`)
      );
      expect(fullScreen.editorTabs).toBeDefined();
      expect(
        document.getElementById('expandBtn').classList.contains('hidden')
      ).toBe(true);
    });

    it('Sidepanel: Then Settings opens beside what is open, not in its place', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('template', 'edit');
      const create = vi.spyOn(chromeMock.tabs, 'create');

      document.getElementById('settingsBtn').click();

      expect(create.mock.calls[0][0].url).toMatch(/settings\.html\?view=tab$/);
      expect(document.querySelector('.editor-tab-section')).not.toBeNull();
    });

    it('Sidepanel: Then a blank chat, as clicking the toolbox opens, does not send Settings to a tab of its own', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('chat', null);
      const create = vi.spyOn(chromeMock.tabs, 'create');
      // Opening in place navigates the page, which jsdom only reports.
      vi.spyOn(console, 'error').mockImplementation(() => {});

      document.getElementById('settingsBtn').click();

      expect(create).not.toHaveBeenCalled();
    });

    it('Sidepanel: Then from a list Settings opens in the panel, even with a tab open behind it', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('template', 'edit');
      document.getElementById('tab-history').click();
      const create = vi.spyOn(chromeMock.tabs, 'create');
      // Opening in place navigates the page, which jsdom only reports.
      vi.spyOn(console, 'error').mockImplementation(() => {});

      document.getElementById('settingsBtn').click();
      await testUtils.waitFor(0);

      expect(create).not.toHaveBeenCalled();
      expect(document.querySelector('.modal-overlay')).toBeNull();
    });

    it('Sidepanel: Then the tabs left open for Settings are there again on coming back, behind the list', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('template', 'edit');
      app.editorTabs.add('chat', null);
      document.getElementById('tab-history').click();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      document.getElementById('settingsBtn').click();
      await testUtils.waitFor(0);

      const back = await bootSidePanel();

      await vi.waitFor(() => expect(back.editorTabs.open.size).toBe(1));
      expect([...back.editorTabs.open.values()][0].tab.type).toBe('template');
      expect(back.currentSection).toBe('history');
    });

    it('Sidepanel: Then from a list, unsaved changes behind it are not lost without asking', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('template', 'edit');
      await app.editorTabs.get(app.currentSection).ready;
      document.querySelector('[data-role="template-name"]').value = 'Half done';
      document.getElementById('tab-templates').click();
      const create = vi.spyOn(chromeMock.tabs, 'create');

      document.getElementById('settingsBtn').click();

      expect(document.querySelector('.modal-title').textContent).toBe(
        'Discard unsaved changes?'
      );
      document.querySelector('.cancel-btn').click();
      await testUtils.waitFor(0);
      expect(create).not.toHaveBeenCalled();
      expect(document.querySelector('.editor-tab-section')).not.toBeNull();
    });

    it('Sidepanel: Then a chat with something typed in it is kept, and Settings opens beside it', async () => {
      const app = await bootSidePanel();
      app.editorTabs.add('chat', null);
      document.querySelector('[data-role="chat-input"]').value =
        'Half a thought';
      const create = vi.spyOn(chromeMock.tabs, 'create');

      document.getElementById('settingsBtn').click();

      expect(create.mock.calls[0][0].url).toMatch(/settings\.html\?view=tab$/);
    });

    it('Sidepanel: Then an address naming nothing known opens no editor', async () => {
      window.history.replaceState(
        null,
        '',
        '/?view=fullscreen&type=script&mode=edit&id=x'
      );

      await bootSidePanel();

      expect(document.querySelector('.editor-tab-section')).toBeNull();
    });
  });

  describe('Sidepanel: When Chrome’s built-in AI could be used and isn’t', () => {
    const hint = () => document.getElementById('browserAiHint');
    const shown = () => !hint().classList.contains('hidden');
    const action = () => hint().querySelector('[data-hint-action]');

    beforeEach(() => {
      browserIs('Google Chrome');
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('Sidepanel: Then it offers the download, and a finished download says so', async () => {
      installChromeModel({ status: 'downloadable' });
      await bootSidePanel();
      await vi.waitFor(() => expect(shown()).toBe(true));

      action().click();

      await vi.waitFor(() => expect(shown()).toBe(false));
      expect(document.getElementById('toastContainer').textContent).toContain(
        'ready'
      );
    });

    it('Sidepanel: Then with the toolbox on it is said by the toolbox, and a banner without', async () => {
      installChromeModel({ status: 'downloadable' });
      await bootSidePanel();
      await vi.waitFor(() => expect(shown()).toBe(true));

      expect(hint().parentElement.className).toContain('assistant-bubbles');

      await turnAssistantOffElsewhere();

      await vi.waitFor(() =>
        expect(hint().closest('.assistant-layer')).toBeNull()
      );
      expect(hint().nextElementSibling.tagName).toBe('MAIN');
    });

    it('Sidepanel: Then “No thanks” hides it for good on this computer', async () => {
      installChromeModel({ status: 'downloadable' });
      await bootSidePanel();
      await vi.waitFor(() => expect(shown()).toBe(true));

      hint().querySelector('[data-hint-hide]').click();

      expect(shown()).toBe(false);
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('local')[STORAGE_KEYS.BROWSER_AI]
        ).toMatchObject({ hintHidden: true })
      );
    });

    it('Sidepanel: Then an old Chrome is told to update', async () => {
      noChromeModel();
      browserIs('Google Chrome', 130);
      const open = vi.spyOn(chrome.tabs, 'create');
      await bootSidePanel();
      await vi.waitFor(() => expect(shown()).toBe(true));

      action().click();

      expect(action().textContent).toBe('Update Chrome');
      expect(open).toHaveBeenCalledWith({ url: 'chrome://settings/help' });
    });

    it.each([
      ['a ready model', () => installChromeModel()],
      [
        'Edge',
        () => {
          noChromeModel();
          browserIs('Microsoft Edge');
        },
      ],
    ])('Sidepanel: Then with %s nothing is offered', async (_, setUp) => {
      setUp();
      await bootSidePanel();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(shown()).toBe(false);
    });
  });
});
