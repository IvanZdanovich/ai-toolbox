import storage from '../storage/storage.js';
import { MOCK_NOTE, MOCK_RESPONSES, STORAGE_KEYS } from '../constants.js';
import {
  AI_PROVIDERS,
  PROVIDER_KIND,
  getProvider,
  listProviders,
  normalizeProviderId,
  setupProblem,
} from './providers.js';
import { ADAPTERS } from './provider-adapters.js';
import { requestJson } from './provider-http.js';
import {
  defaultInputs,
  replaceVariables,
  sleep,
  stripTrailingSlash,
} from '../helpers.js';
import { chromeModelFirst, promptChromeModel } from './chrome-ai.js';
import {
  MAX_OUTPUT_TOKENS,
  MAX_REQUESTS_PER_WINDOW,
  MOCK_FAILURE_RATE,
  REQUEST_WINDOW_MS,
} from '../../constraints/provider.constraints.js';

const TRUNCATION_NOTE = '[Cut off: the reply reached its length limit]';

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
      if (
        !keys.has(STORAGE_KEYS.SETTINGS) &&
        !keys.has(STORAGE_KEYS.API_KEYS)
      ) {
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
    responseConstraint,
  }) {
    const settings = candidate || (await this.ensureSettings());

    const provider = getProvider(
      providerId ||
        (candidate ? settings.provider : await this.defaultProviderId(tools))
    );
    const model = modelOverride || this.resolveModel(provider.id, settings);

    if (provider.kind === PROVIDER_KIND.MOCK) {
      return {
        content: await this.processWithMock(signal),
        toolCalls: [],
        provider: provider.id,
        model,
      };
    }

    if (provider.kind === PROVIDER_KIND.CHROME) {
      const content = await promptChromeModel({
        messages,
        tools,
        signal,
        responseConstraint,
      });
      return { content, toolCalls: [], provider: provider.id, model };
    }

    const apiKey = this.getApiKey(provider.id, settings);
    const baseUrl = this.resolveBaseUrl(provider.id, settings);
    const problem = setupProblem(provider, { apiKey, baseUrl, model, tools });
    if (problem) {
      throw new Error(problem);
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

    const data = await requestJson({ provider, baseUrl, signal, onWait }, url, {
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
    const provider = getProvider(
      options.provider ||
        (options.settings ? settings.provider : await this.defaultProviderId())
    );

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

  async processWithMock(signal) {
    await sleep(Math.random() * 2000 + 500, signal);

    if (Math.random() < this.mockFailureRate) {
      throw new Error('Simulated AI service error for testing');
    }

    const reply =
      MOCK_RESPONSES[Math.floor(Math.random() * MOCK_RESPONSES.length)];
    return `${reply}\n\n${MOCK_NOTE}`;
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

  // Chrome's model when this computer has it on and ready and the request needs
  // no tools; otherwise the provider chosen in Settings, remote or the demo.
  async defaultProviderId(tools = []) {
    const settings = await this.ensureSettings();
    return tools.length === 0 && (await chromeModelFirst())
      ? AI_PROVIDERS.CHROME
      : settings.provider;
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
      builtIn: !!provider.builtIn,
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
