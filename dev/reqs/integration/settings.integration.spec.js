/**
 * Settings page — integration.
 *
 * Primary module: chrome-extension/settings/settings.js, whose contract is
 * with the page's own markup and with the shared modules it drives —
 * providers.js (what a provider declares), ai-service.js (settings updates,
 * connection tests, model listing) and storage.js (what is persisted). All of
 * them stay real, and the page's real settings.html is mounted rather than a
 * hand-written stand-in, so a renamed field fails here instead of passing
 * against stale markup. Only the platform edge is doubled: chrome.* from the
 * mock, and `fetch` for the provider endpoint.
 *
 * The module constructs itself on import and exposes window.settingsPage,
 * which is the handle every case drives it through.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  browserIs,
  installChromeModel,
  noChromeModel,
} from '../support/chrome-model.mock.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';
import {
  MAX_HISTORY_ENTRIES,
  HISTORY_ENTRY_CHOICES,
  HISTORY_AGE_CHOICES_DAYS,
  DEFAULT_HISTORY_AGE_DAYS,
} from '../../../chrome-extension/constraints/history.constraints.js';
import { AI_PROVIDERS } from '../../../chrome-extension/shared/ai/providers.js';
import { LIMITS } from '../../../chrome-extension/shared/constants.js';
import { SHORTCUT_COMMAND } from '../../../chrome-extension/constraints/quick-access.constraints.js';
import {
  ollamaOnAnotherComputer,
  researchWorkflow,
  templatesPastTheMenu,
} from '../integration-examples/settings.examples.js';

const SETTINGS = '../../../chrome-extension/settings/settings.js';

const PAGE_HTML = readFileSync(
  resolve(__dirname, '../../../chrome-extension/settings/settings.html'),
  'utf8'
);

function mountPage() {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(PAGE_HTML);
  if (!body) {
    throw new Error('settings.html has no <body> to mount');
  }
  document.body.innerHTML = body[1].replace(/<script[\s\S]*?<\/script>/gi, '');
}

async function bootSettings() {
  mountPage();
  vi.resetModules();
  await import(SETTINGS);
  await vi.waitFor(() => {
    expect(window.settingsPage?.settings).toBeTruthy();
    expect(
      document.getElementById('aiProvider').options.length
    ).toBeGreaterThan(0);
  });
  return window.settingsPage;
}

function field(id) {
  return document.getElementById(id);
}

async function chooseProvider(id) {
  const select = field('aiProvider');
  select.value = id;
  select.dispatchEvent(new Event('change'));
  await vi.waitFor(() => {
    expect(field('aiProvider').value).toBe(id);
  });
}

// As choosing a file in the picker does; resolves once the page has answered.
async function importFile(file) {
  const input = field('importFileInput');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
  await vi.waitFor(() => {
    expect(field('toastContainer').textContent).not.toBe('');
  });
}

// What is synced, with the API keys kept on this device put back in.
function storedSettings() {
  const synced = testUtils.getStorageState()[STORAGE_KEYS.SETTINGS];
  const apiKeys = testUtils.getStorageState('local')[STORAGE_KEYS.API_KEYS];
  return synced && { ...synced, apiKeys };
}

// What opening the model dropdown offers.
function suggestedModels() {
  field('model').click();
  return [...field('model-list').querySelectorAll('[role="option"]')].map(
    (option) => option.dataset.value
  );
}

describe('Settings: Given the settings page booted against its real markup', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    uninstallChromeMock();
    document.body.innerHTML = '';
    delete window.settingsPage;
    delete globalThis.fetch;
    vi.restoreAllMocks();
  });

  describe('Settings: When the page boots', () => {
    it('Settings: Then it offers every provider the service knows about', async () => {
      await bootSettings();

      const ids = [...field('aiProvider').options].map(
        (option) => option.value
      );
      expect(ids).toContain(AI_PROVIDERS.OPENAI);
      expect(ids).toContain(AI_PROVIDERS.OLLAMA);
      expect(ids).toContain(AI_PROVIDERS.MOCK);
    });

    it('Settings: Then it opens on the provider the stored settings name', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: { provider: AI_PROVIDERS.CLAUDE },
      });

      await bootSettings();

      expect(field('aiProvider').value).toBe(AI_PROVIDERS.CLAUDE);
    });

    it('Settings: Then it shows the key that was saved for the selected provider', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: {
          provider: AI_PROVIDERS.OPENAI,
        },
      });
      testUtils.addStorageState(
        { [STORAGE_KEYS.API_KEYS]: { openai: 'sk-saved', claude: 'sk-other' } },
        'local'
      );

      await bootSettings();

      expect(field('apiKey').value).toBe('sk-saved');
    });

    it('Settings: Then it reports how much of the sync quota is in use', async () => {
      await bootSettings();

      await vi.waitFor(() => {
        expect(field('storageInfo').textContent).toMatch(/KB/);
      });
    });

    it('Settings: Then it says templates and workflows are kept here only once they no longer fit in sync', async () => {
      const { default: storage } =
        await import('../../../chrome-extension/shared/storage/storage.js');
      await storage.setTemplates([{ id: 'big', prompt: 'y'.repeat(150000) }]);

      await bootSettings();

      await vi.waitFor(() =>
        expect(field('librarySyncStatus').textContent).toContain(
          'kept on this computer only'
        )
      );
    });
  });

  describe('Settings: When the selected provider changes', () => {
    it('Settings: Then it offers an endpoint field only for a provider whose URL is configurable', async () => {
      await bootSettings();

      await chooseProvider(AI_PROVIDERS.OLLAMA);
      expect(field('baseUrlGroup').classList.contains('hidden')).toBe(false);

      await chooseProvider(AI_PROVIDERS.OPENAI);
      expect(field('baseUrlGroup').classList.contains('hidden')).toBe(true);
    });

    it('Settings: Then it offers model listing only for a provider that supports it', async () => {
      await bootSettings();

      await chooseProvider(AI_PROVIDERS.OLLAMA);
      expect(field('refreshModelsBtn').classList.contains('hidden')).toBe(
        false
      );

      await chooseProvider(AI_PROVIDERS.CLAUDE);
      expect(field('refreshModelsBtn').classList.contains('hidden')).toBe(true);
    });

    it('Settings: Then it hides the model field for the demo provider, which has no models', async () => {
      await bootSettings();

      await chooseProvider(AI_PROVIDERS.MOCK);

      expect(field('modelGroup').classList.contains('hidden')).toBe(true);
    });

    it('Settings: Then it suggests the models the chosen provider declares', async () => {
      await bootSettings();

      await chooseProvider(AI_PROVIDERS.CLAUDE);

      const suggestions = suggestedModels();
      expect(suggestions.length).toBeGreaterThan(0);
      expect(field('model').value).toBe('claude-sonnet-5-5');
    });

    it('Settings: Then it carries each provider its own key when the selection changes', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: {
          provider: AI_PROVIDERS.OPENAI,
        },
      });
      testUtils.addStorageState(
        {
          [STORAGE_KEYS.API_KEYS]: { openai: 'sk-openai', claude: 'sk-claude' },
        },
        'local'
      );
      await bootSettings();

      await chooseProvider(AI_PROVIDERS.CLAUDE);

      expect(field('apiKey').value).toBe('sk-claude');
    });
  });

  describe('Settings: When a provider is saved', () => {
    it.each([
      [AI_PROVIDERS.OPENAI, 'apiKey', 'OpenAI API key'],
      [AI_PROVIDERS.CUSTOM, 'baseUrl', 'endpoint URL'],
      [AI_PROVIDERS.OLLAMA, 'model', 'model'],
    ])(
      'Settings: Then %s without its %s is saved, and the gap pointed out',
      async (provider, id, what) => {
        const page = await bootSettings();
        await chooseProvider(provider);

        await page.saveSettings();

        expect(storedSettings().provider).toBe(provider);
        expect(field('connectionStatus').textContent).toContain(what);
        expect(document.activeElement).toBe(field(id));
        expect(field('toastContainer').textContent).not.toContain(
          'successfully'
        );
      }
    );

    it('Settings: Then the list of providers says its key is there', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-new';

      await page.saveSettings();

      expect(field('aiProvider').selectedOptions[0].textContent).toContain(
        'key saved'
      );
    });
  });

  describe('Settings: When the API key is to be checked by eye', () => {
    it('Settings: Then it can be shown, and is hidden again for another provider', async () => {
      await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      expect(field('apiKey').type).toBe('password');

      field('showApiKeyBtn').click();
      expect(field('apiKey').type).toBe('text');

      await chooseProvider(AI_PROVIDERS.CLAUDE);
      expect(field('apiKey').type).toBe('password');
    });
  });

  describe('Settings: When another provider is looked at before saving', () => {
    it('Settings: Then what was typed is there again on the way back', async () => {
      await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-typed';

      await chooseProvider(AI_PROVIDERS.CLAUDE);
      await chooseProvider(AI_PROVIDERS.OPENAI);

      expect(field('apiKey').value).toBe('sk-typed');
    });

    it('Settings: Then saving keeps what was typed for both', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-one';
      await chooseProvider(AI_PROVIDERS.CLAUDE);
      field('apiKey').value = 'sk-two';

      await page.saveSettings();

      expect(storedSettings()).toMatchObject({
        provider: AI_PROVIDERS.CLAUDE,
        apiKeys: { openai: 'sk-one', claude: 'sk-two' },
      });
      expect(page.hasUnsavedChanges()).toBe(false);
    });

    it('Settings: Then leaving with unsaved changes asks first', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-typed';

      page.goBack();

      expect(document.querySelector('.modal-title').textContent).toBe(
        'Discard unsaved changes?'
      );
      document.querySelector('.cancel-btn').click();
    });

    it('Settings: Then going back from a tab of its own closes that tab', async () => {
      const page = await bootSettings();
      window.history.replaceState(null, '', '/?view=tab');
      vi.spyOn(globalThis.chrome.tabs, 'getCurrent').mockResolvedValue({
        id: 7,
      });
      const remove = vi.spyOn(globalThis.chrome.tabs, 'remove');

      await page.goBack();

      expect(remove).toHaveBeenCalledWith(7);
      window.history.replaceState(null, '', '/');
    });
  });

  describe('Settings: When settings are saved', () => {
    it('Settings: Then it asks Chrome for access to a provider address the user typed', async () => {
      const request = vi.spyOn(chromeMock.permissions, 'request');
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('baseUrl').value = ollamaOnAnotherComputer;

      await page.saveSettings();

      expect(request).toHaveBeenCalledWith({
        origins: ['http://my-box.lan/*'],
      });
    });

    it('Settings: Then it says so when the user refuses that access', async () => {
      vi.spyOn(chromeMock.permissions, 'request').mockResolvedValue(false);
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('baseUrl').value = ollamaOnAnotherComputer;

      await page.saveSettings();

      expect(field('toastContainer').textContent).toContain(
        'Chrome was not allowed to reach'
      );
    });

    it('Settings: Then it stores the key under the provider it was entered for', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-new';

      await page.saveSettings();

      expect(storedSettings().apiKeys.openai).toBe('sk-new');
      expect(storedSettings().provider).toBe(AI_PROVIDERS.OPENAI);
    });

    it('Settings: Then it leaves the other providers’ keys in place', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: {
          provider: AI_PROVIDERS.OPENAI,
        },
      });
      testUtils.addStorageState(
        { [STORAGE_KEYS.API_KEYS]: { openai: '', claude: 'sk-claude' } },
        'local'
      );
      const page = await bootSettings();
      field('apiKey').value = 'sk-openai';

      await page.saveSettings();

      expect(storedSettings().apiKeys.claude).toBe('sk-claude');
    });

    it('Settings: Then it stores the endpoint and model against the selected provider', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('baseUrl').value = 'http://localhost:9999/v1';
      field('model').value = 'llama3.2';

      await page.saveSettings();

      expect(storedSettings().providerConfig.ollama).toMatchObject({
        baseUrl: 'http://localhost:9999/v1',
        model: 'llama3.2',
      });
    });

    it('Settings: Then it says the save failed when Chrome refuses it, and keeps what was stored', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-first';
      await page.saveSettings();
      field('toastContainer').innerHTML = '';

      vi.spyOn(chromeMock.storage.local, 'set').mockRejectedValueOnce(
        new Error('QUOTA_BYTES quota exceeded')
      );
      field('apiKey').value = 'sk-second';
      await page.saveSettings();

      expect(field('toastContainer').textContent).toContain(
        'Settings could not be saved'
      );
      expect(field('toastContainer').textContent).not.toContain(
        'Settings saved'
      );
      expect(storedSettings().apiKeys.openai).toBe('sk-first');
    });

    it('Settings: Then it saves when the form is submitted, not only from the button handler', async () => {
      await bootSettings();
      await chooseProvider(AI_PROVIDERS.CLAUDE);
      field('apiKey').value = 'sk-submitted';

      field('settingsForm').dispatchEvent(
        new Event('submit', { cancelable: true, bubbles: true })
      );

      await vi.waitFor(() => {
        expect(storedSettings()?.apiKeys?.claude).toBe('sk-submitted');
      });
    });
  });

  describe('Settings: When a connection is tested', () => {
    it('Settings: Then it reports success against the values in the form', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-unsaved';
      globalThis.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Connection successful' } }],
        }),
      });

      await page.testConnection();

      expect(field('connectionStatus').textContent).toMatch(/successful/i);
      const [, init] = globalThis.fetch.mock.calls[0];
      expect(init.headers.Authorization).toBe('Bearer sk-unsaved');
    });

    it('Settings: Then it does not persist the key it was asked to test', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: {
          provider: AI_PROVIDERS.OPENAI,
        },
      });
      testUtils.addStorageState(
        { [STORAGE_KEYS.API_KEYS]: { openai: 'sk-saved' } },
        'local'
      );
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-unsaved';
      globalThis.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      });

      await page.testConnection();

      expect(storedSettings().apiKeys.openai).toBe('sk-saved');
    });

    it('Settings: Then it shows what the provider said when the test fails', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-bad';
      globalThis.fetch.mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({
          error: { message: 'Incorrect API key provided' },
        }),
      });

      await page.testConnection();

      expect(field('connectionStatus').textContent).toMatch(
        /Incorrect API key/
      );
      expect(field('connectionStatus').className).toMatch(/error/);
    });

    it('Settings: Then it reports the provider’s own message, not the wrapper around it', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-bad';
      globalThis.fetch.mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({
          error: { message: 'Incorrect API key provided' },
        }),
      });

      await page.testConnection();

      expect(field('connectionStatus').textContent).not.toMatch(
        /AI processing failed/
      );
    });

    it('Settings: Then it names the endpoint when a local server cannot be reached', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('model').value = 'llama3.2';
      globalThis.fetch.mockRejectedValue(new TypeError('Failed to fetch'));

      await page.testConnection();

      const status = field('connectionStatus').textContent;
      expect(status).toContain('localhost:11434');
      expect(status).toMatch(/Is the server running/);
    });

    it('Settings: Then it re-enables the Test button after a failed test', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      globalThis.fetch.mockRejectedValue(new Error('network down'));

      await page.testConnection();

      expect(field('testConnectionBtn').disabled).toBe(false);
      expect(field('testConnectionBtn').textContent).toBe('Test connection');
    });

    it('Settings: Then the result goes away once it is about something else', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-bad';
      globalThis.fetch.mockRejectedValue(new Error('network down'));
      const hidden = () =>
        field('connectionStatus').classList.contains('hidden');

      await page.testConnection();
      expect(hidden()).toBe(false);
      field('apiKey').dispatchEvent(new Event('input'));
      expect(hidden()).toBe(true);

      await page.testConnection();
      await chooseProvider(AI_PROVIDERS.CLAUDE);
      expect(hidden()).toBe(true);
    });

    it('Settings: Then a result arriving after the provider changed is not shown', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);
      field('apiKey').value = 'sk-test';
      let answer;
      globalThis.fetch.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );

      const test = page.testConnection();
      await chooseProvider(AI_PROVIDERS.CLAUDE);
      answer({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      });
      await test;

      expect(field('connectionStatus').textContent).toBe('');
      expect(field('testConnectionBtn').disabled).toBe(false);
    });

    it('Settings: Then without a key it asks for one and sends nothing', async () => {
      await bootSettings();
      await chooseProvider(AI_PROVIDERS.OPENAI);

      field('testConnectionBtn').click();

      expect(field('connectionStatus').textContent).toContain(
        'Enter your OpenAI API key'
      );
      expect(document.activeElement).toBe(field('apiKey'));
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  });

  describe('Settings: When how much History keeps is changed', () => {
    const entry = (id, daysAgo) => ({
      id,
      templateId: 't',
      templateName: id,
      inputs: {},
      result: '',
      status: 'completed',
      timestamp: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
    });

    const keptIds = () => {
      const history = testUtils.getStorageState('local')[STORAGE_KEYS.HISTORY];
      return history.map(({ id }) => id);
    };

    function choose(id, value) {
      field(id).value = String(value);
      field(id).dispatchEvent(new Event('change', { bubbles: true }));
    }

    it('Settings: Then it offers every choice, starting from the default', async () => {
      await bootSettings();

      await vi.waitFor(() =>
        expect(
          [...field('historyMaxEntries').options].map((o) => Number(o.value))
        ).toEqual(HISTORY_ENTRY_CHOICES)
      );
      expect(Number(field('historyMaxEntries').value)).toBe(
        MAX_HISTORY_ENTRIES
      );
      expect(Number(field('historyMaxAge').value)).toBe(
        DEFAULT_HISTORY_AGE_DAYS
      );
    });

    it('Settings: Then the limit is saved for every device and older entries go at once', async () => {
      testUtils.setStorageState(
        {
          [STORAGE_KEYS.HISTORY]: [
            entry('today', 0),
            entry('last-month', 29),
            entry('last-year', 300),
          ],
        },
        'local'
      );
      await bootSettings();
      await vi.waitFor(() =>
        expect(field('historyMaxAge').options.length).toBeGreaterThan(0)
      );

      choose('historyMaxAge', HISTORY_AGE_CHOICES_DAYS[3]);

      await vi.waitFor(() =>
        expect(keptIds()).toEqual(['today', 'last-month'])
      );
      expect(
        testUtils.getStorageState('sync')[STORAGE_KEYS.HISTORY_LIMITS]
      ).toEqual({
        maxEntries: MAX_HISTORY_ENTRIES,
        maxAgeDays: HISTORY_AGE_CHOICES_DAYS[3],
      });
      expect(document.getElementById('toastContainer').textContent).toContain(
        '1 older entry deleted'
      );
    });
  });

  describe('Settings: When the toolbox assistant is switched', () => {
    const toolbox = () => document.querySelector('.assistant-layer .toolbox');

    it('Settings: Then it is on at first, and off is kept for every device', async () => {
      await bootSettings();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());
      expect(field('assistantShown').checked).toBe(true);

      field('assistantShown').click();

      await vi.waitFor(() =>
        expect(document.querySelector('.assistant-layer')).toBeNull()
      );
      expect(document.body.classList.contains('assistant-on')).toBe(false);
      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('sync')[STORAGE_KEYS.ASSISTANT]
        ).toMatchObject({ shown: false })
      );
    });

    it('Settings: Then opened in a tab of its own, beside the panel’s toolbox, it draws none', async () => {
      window.history.replaceState(null, '', '/?view=tab');
      try {
        await bootSettings();
        await new Promise((resolve) => setTimeout(resolve, 20));

        expect(document.querySelector('.assistant-layer')).toBeNull();
        expect(document.body.classList.contains('assistant-on')).toBe(false);
        expect(field('assistantShown').checked).toBe(true);
      } finally {
        window.history.replaceState(null, '', '/');
      }
    });

    it('Settings: Then “Back to its corner” forgets where it was put', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.ASSISTANT]: {
          shown: true,
          place: { right: 300, bottom: 300 },
        },
      });
      await bootSettings();
      await vi.waitFor(() => expect(toolbox()).not.toBeNull());

      field('assistantHomeBtn').click();

      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('sync')[STORAGE_KEYS.ASSISTANT].place
        ).toBeNull()
      );
      expect(document.querySelector('.assistant-figure').style.transform).toBe(
        'translate(936px, 671px)'
      );
    });
  });

  describe('Settings: When the browser may have Chrome’s built-in AI', () => {
    const shown = (id) => !field(id).classList.contains('hidden');
    const ready = () =>
      vi.waitFor(() =>
        expect(field('chromeModelStatus').textContent).toContain('Ready')
      );

    beforeEach(() => {
      browserIs('Google Chrome');
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('Settings: Then a ready model gets its own section, used first, and leaves the provider list', async () => {
      installChromeModel();
      await bootSettings();

      await ready();

      expect(shown('browserAiSection')).toBe(true);
      expect(field('browserAiUseFirst').checked).toBe(true);
      expect(shown('chromeModelDownloadBtn')).toBe(false);
      expect(field('aiProvider').querySelector('[value="chrome"]')).toBeNull();
    });

    it('Settings: Then a model not yet downloaded can be downloaded from a click', async () => {
      const model = installChromeModel({ status: 'downloadable' });
      await bootSettings();
      await vi.waitFor(() =>
        expect(shown('chromeModelDownloadBtn')).toBe(true)
      );

      field('chromeModelDownloadBtn').click();

      await ready();
      expect(model.create).toHaveBeenCalledOnce();
      expect(shown('chromeModelDownloadBtn')).toBe(false);
      expect(shown('chromeModelProgress')).toBe(false);
    });

    it('Settings: Then turning “use it first” off is kept on this computer only', async () => {
      installChromeModel();
      await bootSettings();
      await ready();

      field('browserAiUseFirst').click();

      await vi.waitFor(() =>
        expect(
          testUtils.getStorageState('local')[STORAGE_KEYS.BROWSER_AI]
        ).toMatchObject({ useFirst: false })
      );
      expect(
        testUtils.getStorageState('sync')[STORAGE_KEYS.BROWSER_AI]
      ).toBeUndefined();
    });

    it('Settings: Then a Chrome that has it turned off says how to turn it on', async () => {
      noChromeModel();
      const open = vi.spyOn(chrome.tabs, 'create');
      await bootSettings();
      await vi.waitFor(() => expect(shown('browserAiSection')).toBe(true));

      field('chromeModelOpenBtn').click();

      expect(field('chromeModelStatus').textContent).toContain('turned off');
      expect(shown('browserAiUseFirstGroup')).toBe(false);
      expect(open).toHaveBeenCalledWith({
        url: 'chrome://flags/#prompt-api',
      });
    });

    it('Settings: Then a computer that can’t run it is sent to Chrome’s AI settings', async () => {
      installChromeModel({ status: 'unavailable' });
      await bootSettings();

      await vi.waitFor(() =>
        expect(field('chromeModelStatus').textContent).toContain('On-device AI')
      );
      expect(field('chromeModelOpenBtn').textContent).toContain('AI settings');
    });

    it('Settings: Then another browser without it never mentions it', async () => {
      noChromeModel();
      browserIs('Microsoft Edge');
      await bootSettings();
      // Nothing to wait for: the section never appears.
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(shown('browserAiSection')).toBe(false);
    });
  });

  describe('Settings: When models are listed from an endpoint', () => {
    it('Settings: Then it lists what the endpoint currently in the form is serving', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('baseUrl').value = 'http://localhost:9999/v1';
      globalThis.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ id: 'qwen3' }, { id: 'llama3.2' }] }),
      });

      await page.refreshModels();

      expect(globalThis.fetch.mock.calls[0][0]).toBe(
        'http://localhost:9999/v1/models'
      );
      const suggestions = suggestedModels();
      expect(suggestions).toEqual(['llama3.2', 'qwen3']);
    });

    it('Settings: Then it lists a model id holding markup as plain text', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      const id = '"></option></datalist><img id="injected">';
      globalThis.fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ id }] }),
      });

      await page.refreshModels();

      expect(field('injected')).toBeNull();
      expect(suggestedModels()[0]).toBe(id);
    });

    it('Settings: Then it says which endpoint it could not reach', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      field('baseUrl').value = 'http://localhost:9999/v1';
      globalThis.fetch.mockRejectedValue(new TypeError('Failed to fetch'));

      await page.refreshModels();

      expect(field('toastContainer').textContent).toContain(
        'http://localhost:9999/v1'
      );
    });

    it('Settings: Then it keeps the button usable when the endpoint cannot be reached', async () => {
      const page = await bootSettings();
      await chooseProvider(AI_PROVIDERS.OLLAMA);
      globalThis.fetch.mockRejectedValue(new Error('connection refused'));

      await page.refreshModels();

      expect(field('refreshModelsBtn').disabled).toBe(false);
    });
  });

  describe('Settings: When the user sets up the button on pages', () => {
    const stored = () =>
      testUtils.getStorageState('local')[STORAGE_KEYS.PAGE_BUTTON];

    async function turnOn(address) {
      field('pageSiteAddress').value = address;
      field('pageSiteAddBtn').click();
    }

    it.each([
      ['example.com', 'https://example.com/*'],
      ['http://example.com:8080/a?b=1', 'http://example.com/*'],
    ])(
      'Settings: Then typing %s turns it on for that site',
      async (typed, pattern) => {
        const request = vi.spyOn(chromeMock.permissions, 'request');
        await bootSettings();

        await turnOn(typed);

        await vi.waitFor(() => expect(stored()?.sites).toEqual([pattern]));
        expect(request).toHaveBeenCalledWith({ origins: [pattern] });
        await vi.waitFor(() =>
          expect(field('pageSites').textContent).toContain('example.com')
        );
      }
    );

    it('Settings: Then a site Chrome was not allowed to reach stays off', async () => {
      vi.spyOn(chromeMock.permissions, 'request').mockResolvedValue(false);
      await bootSettings();

      await turnOn('example.com');

      await vi.waitFor(() =>
        expect(field('toastContainer').textContent).toContain('choose Allow')
      );
      expect(stored()).toBeUndefined();
    });

    it.each(['', 'not a site', 'ftp://a', 'file:///etc/hosts'])(
      'Settings: Then "%s" is not taken for a site',
      async (typed) => {
        const request = vi.spyOn(chromeMock.permissions, 'request');
        await bootSettings();

        await turnOn(typed);

        await vi.waitFor(() =>
          expect(field('toastContainer').textContent).toContain(
            'Type a web address'
          )
        );
        expect(request).not.toHaveBeenCalled();
      }
    );

    it('Settings: Then the actions listed come first, and keep their order when one is added', async () => {
      testUtils.setStorageState(
        {
          [STORAGE_KEYS.TEMPLATES]: templatesPastTheMenu,
          [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
          [STORAGE_KEYS.PAGE_BUTTON]: {
            actions: ['template:t3', 'template:t2'],
          },
        },
        'local'
      );
      await bootSettings();
      const boxes = () => [...field('pageActions').querySelectorAll('input')];
      await vi.waitFor(() => expect(boxes()).not.toHaveLength(0));

      const added = boxes()[2];
      added.checked = true;
      added.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() =>
        expect(stored().actions).toEqual([
          'template:t3',
          'template:t2',
          added.value,
        ])
      );
    });

    it('Settings: Then a site can be turned off again, which gives its access back', async () => {
      const remove = vi.spyOn(chromeMock.permissions, 'remove');
      vi.spyOn(chromeMock.permissions, 'contains').mockResolvedValue(false);
      await bootSettings();
      await turnOn('example.com');
      await vi.waitFor(() =>
        expect(field('pageSites').querySelector('button')).not.toBeNull()
      );

      field('pageSites').querySelector('button').click();

      await vi.waitFor(() => expect(stored().sites).toEqual([]));
      await vi.waitFor(() =>
        expect(remove).toHaveBeenCalledWith({
          origins: ['https://example.com/*'],
        })
      );
    });
  });

  describe('Settings: When the user chooses what to reach without the lists', () => {
    const templates = templatesPastTheMenu;
    const workflow = researchWorkflow;

    async function bootWithLibrary() {
      testUtils.setStorageState(
        {
          [STORAGE_KEYS.TEMPLATES]: templates,
          [STORAGE_KEYS.WORKFLOWS]: [workflow],
          [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
          [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
        },
        'local'
      );
      await bootSettings();
      await vi.waitFor(() =>
        expect(field('startEntry').options.length).toBeGreaterThan(2)
      );
    }

    function choose(id, value) {
      field(id).value = value;
      field(id).dispatchEvent(new Event('change', { bubbles: true }));
    }

    function storedChoices() {
      return testUtils.getStorageState()[STORAGE_KEYS.QUICK_ACCESS];
    }

    function menuBoxes() {
      return [...field('menuEntries').querySelectorAll('input')];
    }

    it('Settings: Then the panel’s start can be a workflow', async () => {
      await bootWithLibrary();

      choose('startEntry', 'workflow:w1');

      await vi.waitFor(() =>
        expect(storedChoices()?.start).toBe('workflow:w1')
      );
    });

    it('Settings: Then the menu shows what it lists before any choice is made', async () => {
      await bootWithLibrary();

      expect(
        menuBoxes()
          .filter(({ checked }) => checked)
          .map(({ value }) => value)
      ).toEqual(
        templates
          .slice(0, LIMITS.MAX_MENU_TEMPLATES)
          .map(({ id }) => `template:${id}`)
      );
    });

    it('Settings: Then ticking a workflow adds it to the menu', async () => {
      await bootWithLibrary();
      const box = menuBoxes().find(({ value }) => value === 'workflow:w1');

      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() =>
        expect(storedChoices()?.menu).toContain('workflow:w1')
      );
    });

    it('Settings: Then no more than MAX_MENU_ENTRIES can be ticked', async () => {
      await bootWithLibrary();
      const boxes = menuBoxes();
      boxes
        .slice(0, LIMITS.MAX_MENU_ENTRIES)
        .forEach((box) => (box.checked = true));

      boxes[0].dispatchEvent(new Event('change', { bubbles: true }));

      expect(boxes.at(-1).disabled).toBe(true);
    });

    it('Settings: Then the shortcut is set to run a template', async () => {
      await bootWithLibrary();

      choose('shortcutEntry', 'template:t3');

      await vi.waitFor(() =>
        expect(storedChoices()?.shortcut).toBe('template:t3')
      );
    });

    it('Settings: Then it shows the key Chrome bound to the shortcut', async () => {
      vi.spyOn(chromeMock.commands, 'getAll').mockResolvedValue([
        { name: SHORTCUT_COMMAND, shortcut: '⌥⇧A' },
      ]);

      await bootWithLibrary();

      expect(field('shortcutKey').textContent).toBe('⌥⇧A');
    });

    it('Settings: Then “Change the keys” opens Chrome’s own shortcut page', async () => {
      await bootWithLibrary();
      const create = vi.spyOn(chromeMock.tabs, 'create');

      field('shortcutKeysBtn').click();

      expect(create).toHaveBeenCalledWith({
        url: 'chrome://extensions/shortcuts',
      });
    });
  });

  describe('Settings: When a backup is imported', () => {
    it('Settings: Then it adds the templates and workflows a backup file holds', async () => {
      await bootSettings();
      const backup = {
        templates: [{ name: 'Imported greeter', prompt: 'Hi {name}' }],
        workflows: [
          {
            name: 'Imported flow',
            steps: [
              {
                name: 'Draft',
                type: 'prompt',
                outputKey: 'draft',
                prompt: 'Write {thing}',
              },
            ],
          },
        ],
      };

      await importFile(
        new File([JSON.stringify(backup)], 'backup.json', {
          type: 'application/json',
        })
      );

      const templateManager = (
        await import('../../../chrome-extension/shared/library/template-manager.js')
      ).default;
      const workflowManager = (
        await import('../../../chrome-extension/shared/library/workflow-manager.js')
      ).default;
      expect(
        (await templateManager.getAllTemplates()).some(
          (template) => template.name === 'Imported greeter'
        )
      ).toBe(true);
      expect(
        (await workflowManager.getAllWorkflows()).some(
          (workflow) => workflow.name === 'Imported flow'
        )
      ).toBe(true);
    });

    it('Settings: Then an imported workflow runs the template imported with it', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
        [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
      });
      await bootSettings();
      const backup = {
        templates: [{ id: 'old-id', name: 'Greeter', prompt: 'Hi {name}' }],
        workflows: [
          {
            name: 'Flow',
            steps: [
              {
                name: 'Greet',
                type: 'template',
                outputKey: 'greeting',
                templateId: 'old-id',
              },
            ],
          },
        ],
      };

      await importFile(new File([JSON.stringify(backup)], 'b.json'));

      const stored = testUtils.getStorageState('local');
      const template = stored[STORAGE_KEYS.TEMPLATES].find(
        ({ name }) => name === 'Greeter'
      );
      const workflow = stored[STORAGE_KEYS.WORKFLOWS].find(
        ({ name }) => name === 'Flow'
      );
      expect(template.id).not.toBe('old-id');
      expect(workflow.steps[0].templateId).toBe(template.id);
    });

    it('Settings: Then a file with nothing to import says so', async () => {
      await bootSettings();

      await importFile(new File(['{"notes": []}'], 'other.json'));

      expect(field('toastContainer').textContent).toContain(
        'no templates or workflows'
      );
    });

    it('Settings: Then it reports a backup file it cannot read instead of failing silently', async () => {
      await bootSettings();

      await importFile(
        new File(['not json at all'], 'broken.json', {
          type: 'application/json',
        })
      );

      expect(field('toastContainer').textContent).toMatch(/Failed to import/i);
    });
  });
});
