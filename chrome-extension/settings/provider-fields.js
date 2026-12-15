import { AI_PROVIDERS } from '../shared/index.js';

// Which of the provider fields the chosen provider needs, and what they say.
export function showProviderFields(provider) {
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
  document.getElementById('connectionGroup').classList.toggle('hidden', isMock);
  document
    .getElementById('refreshModelsBtn')
    .classList.toggle('hidden', !provider.supportsModelListing);
  document.getElementById('modelHelp').textContent = provider.local
    ? 'Type a model you have pulled locally, or press Refresh to list them.'
    : 'Pick a model, or type any other id the provider supports.';
}
