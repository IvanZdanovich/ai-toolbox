import {
  aiService,
  storage,
  EMPTY_API_KEYS,
  AI_PROVIDERS,
  normalizeProviderId,
} from '../shared/index.js';
import {
  bindModelPicker,
  enableTextEditing,
  forgetHistory,
  Modal,
  providerOptionsHTML,
  Toast,
} from '../shared/components/index.js';
import { exportBackup, importBackup } from './backup.js';
import { ConnectionTest, missingField } from './connection-test.js';
import { showStorageUsage } from './storage-usage.js';

class SettingsPage {
  constructor() {
    this.settings = null;
    // Edits not saved yet, per provider, so looking at another provider and
    // coming back doesn't lose them.
    this.drafts = {};
    // What the Model list offers: the known models, or those just listed.
    this.models = [];
    this.connectionTest = new ConnectionTest();
    this.init();
  }

  async init() {
    try {
      // Setup event listeners first, so buttons always work
      this.setupEventListeners();

      await Promise.all([aiService.init(), this.loadSettings()]);

      this.populateForm();
    } catch (error) {
      console.error('Failed to initialize SettingsPage:', error);
      Toast.show('Failed to initialize settings page', 'error');
    }
  }

  async loadSettings() {
    this.settings = await storage.getSettings();
  }

  setupEventListeners() {
    const on = (id, event, handler) =>
      document.getElementById(id).addEventListener(event, handler);

    on('backBtn', 'click', () => this.goBack());

    // Covers the Save button too: it is this form's submit button.
    on('settingsForm', 'submit', (e) => {
      e.preventDefault();
      this.saveSettings();
    });

    on('aiProvider', 'change', (e) => {
      this.keepDraft();
      this.selectProvider(e.target.value);
    });
    bindModelPicker(document.getElementById('model'), () => this.models);
    on('refreshModelsBtn', 'click', () => this.refreshModels());
    on('testConnectionBtn', 'click', async () => {
      if (!this.askForMissing('to test the connection')) {
        await this.testConnection();
      }
    });
    on('showApiKeyBtn', 'click', () => this.toggleApiKey());
    for (const id of ['apiKey', 'baseUrl', 'model']) {
      on(id, 'input', () => this.connectionTest.clear());
      on(id, 'change', () => this.connectionTest.clear());
    }

    on('exportDataBtn', 'click', () => this.exportData());
    on('importDataBtn', 'click', () =>
      document.getElementById('importFileInput').click()
    );
    on('importFileInput', 'change', (e) => this.importData(e.target.files[0]));
  }

  populateForm() {
    const currentProvider = normalizeProviderId(this.settings.provider);
    this.showProviders(currentProvider);
    this.selectProvider(currentProvider);
    showStorageUsage();
  }

  // Marks which providers have a key saved, so drawn again after saving.
  showProviders(selected) {
    const providerSelect = document.getElementById('aiProvider');
    const providers = aiService.getAvailableProviders();

    providerSelect.innerHTML = providerOptionsHTML(
      providers,
      selected,
      ({ id, requiresApiKey }) =>
        requiresApiKey && aiService.getApiKey(id, this.settings)
          ? ' ✓ key saved'
          : ''
    );
  }

  // Loads every provider-scoped field — key, endpoint, model — for one provider.
  selectProvider(providerId) {
    const provider = aiService
      .getAvailableProviders()
      .find((candidate) => candidate.id === providerId);
    if (!provider) {
      return;
    }

    const config = this.settings.providerConfig?.[providerId] || {};
    this.selectedProvider = providerId;
    this.toggleApiKey(false);
    this.fillProviderFields({
      apiKey: aiService.getApiKey(providerId, this.settings),
      baseUrl: config.baseUrl || '',
      model: config.model || provider.defaultModel || '',
    });
    this.savedFields = this.readProviderFields();
    if (this.drafts[providerId]) {
      this.fillProviderFields(this.drafts[providerId]);
    }

    document.getElementById('baseUrl').placeholder =
      provider.defaultBaseUrl || 'https://api.example.com/v1';

    this.models = provider.models;
    this.connectionTest.clear();
    this.updateProviderVisibility(provider);
  }

  // Says so next to the fields and leads to the one to fill in.
  askForMissing(purpose, before = '') {
    const missing = missingField(
      aiService
        .getAvailableProviders()
        .find(({ id }) => id === this.selectedProvider),
      this.readProviderFields()
    );
    if (missing) {
      this.connectionTest.clear();
      this.connectionTest.show(false, `${before}${missing.message} ${purpose}`);
      document.getElementById(missing.id).focus();
    }
    return Boolean(missing);
  }

  toggleApiKey(show = document.getElementById('apiKey').type === 'password') {
    const button = document.getElementById('showApiKeyBtn');
    document.getElementById('apiKey').type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} API key`);
  }

  fillProviderFields(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const field = document.getElementById(id);
      field.value = value;
      // Or undo could bring one provider's key into another's field.
      forgetHistory(field);
    }
  }

  readProviderFields() {
    return Object.fromEntries(
      ['apiKey', 'baseUrl', 'model'].map((id) => [
        id,
        document.getElementById(id).value.trim(),
      ])
    );
  }

  // Remembers what is in the form for the selected provider, if it was edited.
  keepDraft() {
    const fields = this.readProviderFields();
    const edited = Object.keys(fields).some(
      (id) => fields[id] !== this.savedFields[id]
    );
    if (edited) {
      this.drafts[this.selectedProvider] = fields;
    } else {
      delete this.drafts[this.selectedProvider];
    }
  }

  // The saved settings with the form's provider and every draft applied.
  editedSettings() {
    this.keepDraft();
    const settings = {
      ...this.settings,
      provider: this.selectedProvider,
      apiKeys: { ...EMPTY_API_KEYS, ...this.settings.apiKeys },
      providerConfig: { ...this.settings.providerConfig },
    };
    // The single-key field of old settings has served its purpose once its key
    // is under its own provider.
    const legacyProvider = normalizeProviderId(this.settings.provider);
    settings.apiKeys[legacyProvider] ||= this.settings.apiKey || '';

    const { apiKey, ...shown } = this.readProviderFields();
    const edits = {
      [this.selectedProvider]: { apiKey, ...shown },
      ...this.drafts,
    };
    for (const [id, { apiKey: key, ...config }] of Object.entries(edits)) {
      settings.apiKeys[id] = key;
      settings.providerConfig[id] = {
        ...settings.providerConfig[id],
        ...config,
      };
    }
    settings.apiKey = settings.apiKeys[settings.provider];
    return settings;
  }

  hasUnsavedChanges() {
    if (!this.settings) {
      return false;
    }
    this.keepDraft();
    return (
      Object.keys(this.drafts).length > 0 ||
      this.selectedProvider !== normalizeProviderId(this.settings.provider)
    );
  }

  async refreshModels() {
    const providerId = document.getElementById('aiProvider').value;
    const button = document.getElementById('refreshModelsBtn');

    button.disabled = true;
    try {
      // Read the endpoint and key currently in the form rather than the saved
      // ones, so listing works before the user hits Save.
      const models = await aiService.listRemoteModels(
        providerId,
        this.editedSettings()
      );

      this.models = models;
      Toast.show(
        models.length > 0
          ? `Found ${models.length} model${models.length === 1 ? '' : 's'}`
          : 'The endpoint reported no models',
        models.length > 0 ? 'success' : 'warning'
      );
    } catch (error) {
      console.error('Failed to list models:', error);
      Toast.show(`Could not list models: ${error.message}`, 'error');
    } finally {
      button.disabled = false;
    }
  }

  updateProviderVisibility(provider) {
    const apiKeyGroup = document.getElementById('apiKeyGroup');
    const apiKeyHelp = document.getElementById('apiKeyHelp');
    const providerDescription = document.getElementById('providerDescription');

    providerDescription.textContent = provider.description || '';
    providerDescription.style.display = provider.description ? 'block' : 'none';

    // Local endpoints take an optional key (some proxies want one), so the
    // field stays available whenever a key could plausibly be used.
    const showApiKey = provider.requiresApiKey || provider.configurableBaseUrl;
    apiKeyGroup.style.display = showApiKey ? 'block' : 'none';
    apiKeyGroup.querySelector('#apiKey').placeholder = provider.requiresApiKey
      ? 'Enter your API key...'
      : 'Optional for this endpoint';

    if (showApiKey && provider.apiKeyUrl) {
      apiKeyHelp.href = provider.apiKeyUrl;
      apiKeyHelp.textContent = provider.local ? 'Setup guide' : 'Get a key';
      apiKeyHelp.style.display = 'inline';
    } else {
      apiKeyHelp.style.display = 'none';
    }

    document
      .getElementById('baseUrlGroup')
      .classList.toggle('hidden', !provider.configurableBaseUrl);

    document.getElementById('baseUrlHelp').textContent = provider.local
      ? 'Leave empty unless your server listens somewhere else.'
      : 'Where the server answers, up to and including /v1.';

    const isMock = provider.id === AI_PROVIDERS.MOCK;
    document.getElementById('modelGroup').classList.toggle('hidden', isMock);
    document
      .getElementById('connectionGroup')
      .classList.toggle('hidden', isMock);
    document
      .getElementById('refreshModelsBtn')
      .classList.toggle('hidden', !provider.supportsModelListing);
    document.getElementById('modelHelp').textContent = provider.local
      ? 'Type a model you have pulled locally, or press Refresh to list them.'
      : 'Pick a model, or type any other id the provider supports.';
  }

  testConnection() {
    return this.connectionTest.run(
      this.selectedProvider,
      this.readProviderFields()
    );
  }

  async saveSettings() {
    try {
      const saved = await storage.setSettings(this.editedSettings());
      if (!saved) {
        throw new Error('Chrome storage refused the settings');
      }

      await aiService.init();
      this.settings = await storage.getSettings();
      this.drafts = {};
      this.savedFields = this.readProviderFields();
      this.showProviders(this.selectedProvider);
      if (!this.askForMissing('before running anything with it', 'Saved. ')) {
        Toast.show('Settings saved successfully', 'success');
      }
    } catch (error) {
      console.error('Failed to save settings:', error);
      Toast.show('Failed to save settings', 'error');
    }
  }

  async exportData() {
    try {
      await exportBackup();
      Toast.show('Data exported successfully', 'success');
    } catch (error) {
      console.error('Export failed:', error);
      Toast.show('Failed to export data', 'error');
    }
  }

  async importData(file) {
    if (!file) {
      return;
    }

    try {
      const { added, errors } = await importBackup(file);
      if (added.length > 0) {
        Toast.show(`Imported ${added.join(' and ')}`, 'success');
        showStorageUsage();
      }
      if (errors.length > 0) {
        console.warn('Import errors:', errors);
        Toast.show(
          errors.length === 1
            ? errors[0]
            : `${errors.length} items failed to import. First: ${errors[0]}`,
          'warning'
        );
      }
    } catch (error) {
      console.error('Import failed:', error);
      Toast.show(`Failed to import data: ${error.message}`, 'error');
    } finally {
      document.getElementById('importFileInput').value = '';
    }
  }

  // A fresh navigation, not history.back(): the panel has to boot again to
  // pick up the settings saved here.
  async goBack() {
    const leave =
      !this.hasUnsavedChanges() ||
      (await Modal.confirm(
        'Discard unsaved changes?',
        'Your changes to the AI provider settings have not been saved.',
        { confirmText: 'Discard', confirmClass: 'btn-danger' }
      ));
    if (!leave) {
      return;
    }
    // Opened beside a panel that is still there.
    if (new URLSearchParams(window.location.search).get('view') === 'tab') {
      const tab = await chrome.tabs.getCurrent();
      await chrome.tabs.remove(tab.id);
      return;
    }
    // Carries ?view=fullscreen back to where it came from.
    window.location.href = `../sidepanel/sidepanel.html${window.location.search}`;
  }
}

// Module scripts are deferred, so the DOM is ready by the time this runs.
enableTextEditing();
window.settingsPage = new SettingsPage();
