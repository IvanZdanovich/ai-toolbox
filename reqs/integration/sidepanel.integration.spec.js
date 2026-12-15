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
} from '../support/chrome-model.double.js';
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
      await chromeMock.storage.sync.set({ [STORAGE_KEYS.TEMPLATES]: changed });
      chromeMock.storage.onChanged._trigger(
        { [STORAGE_KEYS.TEMPLATES]: { newValue: changed } },
        'sync'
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
      await chromeMock.storage.sync.set({ [STORAGE_KEYS.TEMPLATES]: changed });
      chromeMock.storage.onChanged._trigger({ templates: {} }, 'sync');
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
              timestamp: new Date(0).toISOString(),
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
          templateId: fixtures.templates.email.id,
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
