import storage from './storage.js';
import { MOCK_RESPONSES, STORAGE_KEYS } from './constants.js';
import {
  AI_PROVIDERS,
  PROVIDER_KIND,
  getProvider,
  listProviders,
  normalizeProviderId,
} from './providers.js';
import { ADAPTERS } from './provider-adapters.js';
import { requestJson } from './provider-http.js';
import { defaultInputs, replaceVariables, sleep } from './helpers.js';
import {
  MAX_OUTPUT_TOKENS,
  MAX_REQUESTS_PER_WINDOW,
  MOCK_FAILURE_RATE,
  REQUEST_WINDOW_MS,
} from '../constraints/provider.constraints.js';

export const TRUNCATION_NOTE = '[Cut off: the reply reached its length limit]';

function stripTrailingSlash(url) {
  return typeof url === 'string' ? url.replace(/\/+$/, '') : url;
}

class AIService {
  constructor() {
    this.settings = null;
    this.requestTimestamps = [];
    // Share of mock-provider calls that fail, to demo error handling.
    // Set to 0 in tests so assertions on the mock path are deterministic.
    this.mockFailureRate = MOCK_FAILURE_RATE;
  }

  // Settings are edited on another page, so a copy read once would keep calling
  // the old provider with the old key until this page is reopened.
  async init() {
    this.stopWatching ??= storage.onChanged(async (keys) => {
      if (!keys.has(STORAGE_KEYS.SETTINGS)) {
        return;
      }
      try {
        this.settings = await storage.getSettings();
      } catch (error) {
        console.error('Failed to reload settings:', error);
      }
    });
    this.settings = await storage.getSettings();
  }

  async ensureSettings() {
    if (!this.settings) {
      await this.init();
    }
    return this.settings;
  }

  /**
   * The single entry point every provider call goes through.
   * Returns { content, toolCalls, replay, provider, model }.
   *
   * `signal` cancels the request; `onWait(ms)` hears about a pause for the
   * request limit; `settings` replaces the saved ones, for trying out values
   * nobody has saved yet.
   */
  async chat({
    messages,
    tools = [],
    toolChoice,
    provider: providerId,
    model: modelOverride,
    maxTokens = MAX_OUTPUT_TOKENS,
    signal,
    onWait,
    settings: candidate,
  }) {
    const settings = candidate || (await this.ensureSettings());

    const provider = getProvider(providerId || settings.provider);
    const model = modelOverride || this.resolveModel(provider.id, settings);

    if (provider.kind === PROVIDER_KIND.MOCK) {
      return {
        content: await this.processWithMock(
          messages.map((message) => message.content).join('\n'),
          signal
        ),
        toolCalls: [],
        provider: provider.id,
        model,
      };
    }

    const apiKey = this.getApiKey(provider.id, settings);
    if (provider.requiresApiKey && !apiKey) {
      throw new Error(
        `${provider.name} API key not configured. Please add your API key in settings.`
      );
    }

    const baseUrl = this.resolveBaseUrl(provider.id, settings);
    if (!baseUrl) {
      throw new Error(
        `${provider.name} endpoint not configured. Please set a base URL in settings.`
      );
    }

    if (!model) {
      throw new Error(
        `No model selected for ${provider.name}. Please choose a model in settings.`
      );
    }

    if (tools.length > 0 && provider.modelsWithoutTools?.includes(model)) {
      throw new Error(
        `${model} can't use tools here. Choose another ${provider.name} model for this step, such as ${provider.defaultModel}.`
      );
    }

    const adapter = ADAPTERS[provider.kind];
    const { url, headers, body } = adapter.buildRequest({
      provider,
      baseUrl,
      apiKey,
      model,
      messages,
      tools,
      toolChoice,
      maxTokens,
    });

    // The throttle exists to protect paid quotas; a local server has none.
    if (!provider.local) {
      await this.waitForSlot(signal, onWait);
    }

    const data = await requestJson({ provider, baseUrl, signal }, url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const { content, toolCalls, replay } = this.checkReply(
      provider,
      adapter.parseResponse(data)
    );
    return { content, toolCalls, replay, provider: provider.id, model };
  }

  // A reply that stopped early must not pass for a finished answer, nor run a
  // tool with half of its arguments.
  checkReply(provider, reply) {
    if (reply.refusal) {
      throw new Error(
        `${provider.name} declined to answer (${reply.refusal}).`
      );
    }
    if (!reply.truncated) {
      return reply;
    }
    if (reply.toolCalls.length > 0 || !reply.content.trim()) {
      throw new Error(
        `${provider.name} reached its length limit before finishing. Try a shorter input or another model.`
      );
    }
    return { ...reply, content: `${reply.content}\n\n${TRUNCATION_NOTE}` };
  }

  async processTemplate(template, inputs, options = {}) {
    const settings = options.settings || (await this.ensureSettings());

    const processedPrompt = replaceVariables(template.prompt, {
      ...defaultInputs(template),
      ...inputs,
    });
    const provider = getProvider(options.provider || settings.provider);

    try {
      const startTime = Date.now();
      const messages = [];
      if (template.systemPrompt) {
        messages.push({ role: 'system', content: template.systemPrompt });
      }
      messages.push({ role: 'user', content: processedPrompt });

      const { content, model } = await this.chat({
        ...options,
        messages,
        settings,
        provider: provider.id,
      });
      if (!content.trim()) {
        throw new Error(`${provider.name} returned an empty reply`);
      }

      return {
        result: content,
        duration: Date.now() - startTime,
        provider: provider.id,
        model,
        processedPrompt,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      if (!options.signal?.aborted) {
        console.error('AI processing failed:', error);
      }
      throw new Error(`AI processing failed: ${error.message}`, {
        cause: error,
      });
    }
  }

  async processWithMock(prompt, signal) {
    await sleep(Math.random() * 2000 + 500, signal);

    if (Math.random() < this.mockFailureRate) {
      throw new Error('Simulated AI service error for testing');
    }

    const responses = [
      ...MOCK_RESPONSES,
      `Mock AI Response: Processing completed for your prompt. This is a simulated response that would normally come from an AI service.`,
      `Demo Response: Your template has been processed successfully. Original prompt length: ${prompt.length} characters.`,
      `Simulated Output: This response demonstrates how the AI would interpret and respond to your template inputs.`,
    ];

    return responses[Math.floor(Math.random() * responses.length)];
  }

  // Past the limit, requests queue instead of failing: a long agent run would
  // otherwise lose everything it had done so far.
  async waitForSlot(signal, onWait) {
    for (;;) {
      const now = Date.now();
      this.requestTimestamps = this.requestTimestamps.filter(
        (timestamp) => now - timestamp < REQUEST_WINDOW_MS
      );
      if (this.requestTimestamps.length < MAX_REQUESTS_PER_WINDOW) {
        this.requestTimestamps.push(now);
        return;
      }

      const wait = this.requestTimestamps[0] + REQUEST_WINDOW_MS - now;
      onWait?.(wait);
      await sleep(wait, signal);
    }
  }

  async testConnection(candidate) {
    const settings = candidate || (await this.ensureSettings());

    try {
      const testPrompt =
        'Hello, this is a connection test. Please respond with "Connection successful".';
      const result = await this.processTemplate(
        { prompt: testPrompt },
        {},
        { settings }
      );
      return {
        success: true,
        provider: settings.provider,
        model: result.model,
        response: result.result,
      };
    } catch (error) {
      return {
        success: false,
        provider: settings.provider,
        // processTemplate wraps its cause in "AI processing failed: …", which
        // reads as noise once validateApiKey prefixes "Connection failed: ".
        error: error.cause?.message || error.message,
      };
    }
  }

  /** Lists the models a local or aggregating endpoint is actually serving. */
  async listRemoteModels(providerId, candidate) {
    const settings = candidate || (await this.ensureSettings());

    const provider = getProvider(providerId);
    if (!provider.supportsModelListing) {
      return provider.models;
    }

    const baseUrl = this.resolveBaseUrl(provider.id, settings);
    if (!baseUrl) {
      throw new Error(`No endpoint configured for ${provider.name}`);
    }

    const apiKey = this.getApiKey(provider.id, settings);
    const data = await requestJson({ provider, baseUrl }, `${baseUrl}/models`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });

    return (data.data || data.models || [])
      .map((entry) => entry.id || entry.name)
      .filter(Boolean)
      .sort();
  }

  getApiKey(provider, settings = this.settings) {
    const targetProvider = normalizeProviderId(provider || settings.provider);

    // Check new apiKeys structure first
    if (settings.apiKeys && settings.apiKeys[targetProvider]) {
      return settings.apiKeys[targetProvider];
    }

    // Fallback to legacy apiKey field if it matches current provider
    if (
      settings.apiKey &&
      targetProvider === normalizeProviderId(settings.provider)
    ) {
      return settings.apiKey;
    }

    return '';
  }

  resolveModel(providerId, settings = this.settings) {
    const provider = getProvider(providerId);
    const configured = settings?.providerConfig?.[provider.id]?.model;
    return (configured || '').trim() || provider.defaultModel;
  }

  resolveBaseUrl(providerId, settings = this.settings) {
    const provider = getProvider(providerId);
    const configured = settings?.providerConfig?.[provider.id]?.baseUrl;
    return stripTrailingSlash((configured || '').trim() || provider.baseUrl);
  }

  getAvailableProviders() {
    return listProviders().map((provider) => ({
      id: provider.id,
      name: provider.name,
      description: provider.description,
      requiresApiKey: provider.requiresApiKey,
      apiKeyUrl: provider.apiKeyUrl || provider.setupUrl,
      configurableBaseUrl: !!provider.configurableBaseUrl,
      supportsModelListing: !!provider.supportsModelListing,
      local: !!provider.local,
      models: provider.models,
      defaultModel: provider.defaultModel,
      defaultBaseUrl: provider.baseUrl || '',
    }));
  }

  async validateApiKey(provider, apiKey, overrides = {}) {
    if (provider === AI_PROVIDERS.MOCK) {
      return {
        valid: true,
        message: 'Mock provider does not require API key validation',
      };
    }

    const definition = getProvider(provider);
    if (definition.requiresApiKey && (!apiKey || apiKey.trim().length === 0)) {
      return { valid: false, message: 'API key is required' };
    }

    // getApiKey() reads apiKeys[provider] before the legacy apiKey field, so
    // the candidate key has to be set in both or the stored one wins.
    const tempSettings = {
      ...this.settings,
      provider,
      apiKey,
      apiKeys: { ...this.settings?.apiKeys, [provider]: apiKey },
      providerConfig: {
        ...this.settings?.providerConfig,
        [provider]: {
          ...this.settings?.providerConfig?.[provider],
          ...overrides,
        },
      },
    };

    const result = await this.testConnection(tempSettings);
    return {
      valid: result.success,
      message: result.success
        ? 'Connection is valid and working'
        : `Connection failed: ${result.error}`,
    };
  }
}

export default new AIService();
