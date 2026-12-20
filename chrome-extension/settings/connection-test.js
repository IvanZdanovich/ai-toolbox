import { aiService, askForSiteAccess, sitePattern } from '../shared/index.js';

/**
 * Asks Chrome for access to the address a provider is called at: one the
 * user typed, or its own, which the user can revoke under the extension's
 * site access. Resolves to whether it may be reached; one already allowed
 * asks nothing.
 * Called on a click, before anything else is awaited.
 */
export function reachProvider(baseUrl) {
  let pattern;
  try {
    pattern = sitePattern(baseUrl);
  } catch {
    return Promise.resolve(true); // no address typed, or none to reach
  }
  return askForSiteAccess([pattern]);
}

/**
 * What a provider can't work without and the form doesn't have yet.
 * @returns {{id: string, message: string} | null} `id` is the field's.
 */
export function missingField(provider, { apiKey, baseUrl, model }) {
  if (provider.requiresApiKey && !apiKey) {
    return { id: 'apiKey', message: `Enter your ${provider.name} API key` };
  }
  if (provider.configurableBaseUrl && !baseUrl && !provider.defaultBaseUrl) {
    return { id: 'baseUrl', message: 'Enter the endpoint URL' };
  }
  // Only the demo provider has no models at all.
  const needsModel = provider.requiresApiKey || provider.configurableBaseUrl;
  if (needsModel && !model && !provider.defaultModel) {
    return { id: 'model', message: 'Choose a model' };
  }
  return null;
}

/**
 * The "Test connection" button and what it found out. The answer is about the
 * provider, key, endpoint and model it was asked for, so it goes away as soon as
 * one of those changes, even if it only arrives afterwards.
 */
export class ConnectionTest {
  constructor() {
    this.button = document.getElementById('testConnectionBtn');
    this.status = document.getElementById('connectionStatus');
    this.asked = 0;
  }

  clear() {
    this.asked += 1;
    this.status.textContent = '';
    this.status.className = 'connection-status hidden';
  }

  show(valid, message) {
    this.status.textContent = message;
    this.status.className = `connection-status ${valid ? 'success' : 'error'}`;
  }

  async run(provider, { apiKey, baseUrl, model }) {
    const reached = reachProvider(baseUrl || provider.defaultBaseUrl);
    this.clear();
    const asked = this.asked;
    this.button.disabled = true;
    this.button.textContent = 'Testing…';

    let valid = false;
    let message;
    try {
      if (!(await reached)) {
        throw new Error(`Chrome was not allowed to reach ${baseUrl}`);
      }
      // Validates against a temporary copy of the settings — testing must not
      // persist an unsaved provider/key the user never confirmed with Save.
      ({ valid, message } = await aiService.validateApiKey(provider, apiKey, {
        model,
        baseUrl,
      }));
    } catch (error) {
      message = `Test failed: ${error.message}`;
    } finally {
      this.button.disabled = false;
      this.button.textContent = 'Test connection';
    }

    if (asked === this.asked) {
      this.show(valid, valid ? 'Connection successful' : message);
    }
  }
}
