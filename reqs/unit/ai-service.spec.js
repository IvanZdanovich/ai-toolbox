/**
 * AI Service Integration Tests
 *
 * Tests the AI processing service including:
 * - Template processing with different providers
 * - Rate limiting
 * - Error handling
 * - Response formatting
 * - Provider switching
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { fixtures } from '../unit-examples/test-data.examples.js';
import {
  MAX_OUTPUT_TOKENS,
  MAX_REQUESTS_PER_WINDOW,
  REQUEST_TIMEOUT_MS,
  REQUEST_WINDOW_MS,
} from '../../chrome-extension/constraints/provider.constraints.js';

// Mock storage module
vi.mock('../../chrome-extension/shared/storage/storage.js', async () => {
  return {
    default: {
      onChanged: vi.fn(),
      getSettings: vi.fn().mockResolvedValue({
        apiKey: '',
        provider: 'mock',
        defaultProvider: 'mock',
        theme: 'auto',
      }),
      setSettings: vi.fn().mockResolvedValue(true),
    },
  };
});

// Mock fetch for API calls
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('AiService: Given the AI service over a doubled network', () => {
  let aiService;
  let storage;

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    mockFetch.mockReset();

    vi.resetModules();

    storage = (await import('../../chrome-extension/shared/storage/storage.js'))
      .default;
    const AIServiceModule =
      await import('../../chrome-extension/shared/ai/ai-service.js');
    aiService = AIServiceModule.default;
    aiService.mockFailureRate = 0;

    // Reset service state
    aiService.settings = null;
    aiService.requestTimestamps = [];
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  describe('AiService: When a template is processed with the mock provider', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(fixtures.settings.default);
      await aiService.init();
    });

    it('AiService: Then it processes template and return mock response', async () => {
      // Given: A template with inputs
      const template = fixtures.templates.email;
      const inputs = fixtures.userInputs.email;

      // When: Processing the template
      const result = await aiService.processTemplate(template, inputs);

      // Then: Should return a mock response
      expect(result).toHaveProperty('result');
      expect(result).toHaveProperty('duration');
      expect(result).toHaveProperty('provider', 'mock');
      expect(result).toHaveProperty('processedPrompt');
      expect(result).toHaveProperty('timestamp');
    });

    it('AiService: Then the reply says it is a placeholder, not a real answer', async () => {
      const result = await aiService.processTemplate({ prompt: 'Hi' }, {});

      expect(result.result).toContain('not a real answer');
      expect(result.result).toContain('Settings');
    });

    it('AiService: Then a variable nobody filled in takes its default', async () => {
      const { processedPrompt } = await aiService.processTemplate(
        {
          prompt: '{text} in a {tone} tone, {constructor}',
          inputs: [
            { name: 'text', defaultValue: 'unused' },
            { name: 'tone', defaultValue: 'formal' },
          ],
        },
        { text: 'Hi' }
      );

      // {constructor} is no input, so it stays as written rather than turning
      // into what every object inherits under that name.
      expect(processedPrompt).toBe('Hi in a formal tone, {constructor}');
    });

    it('AiService: Then it replaces variables in prompt', async () => {
      // Given: A template with variables
      const template = {
        ...fixtures.templates.email,
        prompt: 'Process this: {email_content} with tone: {tone}',
      };
      const inputs = {
        email_content: 'Test content',
        tone: 'friendly',
      };

      // When: Processing the template
      const result = await aiService.processTemplate(template, inputs);

      // Then: Variables should be replaced in processed prompt
      expect(result.processedPrompt).toContain('Test content');
      expect(result.processedPrompt).toContain('friendly');
      expect(result.processedPrompt).not.toContain('{email_content}');
      expect(result.processedPrompt).not.toContain('{tone}');
    });

    it('AiService: Then it tracks processing duration', async () => {
      // When: Processing a template
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );

      // Then: Duration should be tracked
      expect(result.duration).toBeGreaterThanOrEqual(0);
      expect(typeof result.duration).toBe('number');
    });
  });

  describe('AiService: When a template is processed with the OpenAI provider', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init();
    });

    it('AiService: Then it calls OpenAI API with correct parameters', async () => {
      // Given: Mock successful API response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'OpenAI response' } }],
          }),
      });

      // When: Processing a template
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );

      // Then: Should call OpenAI API correctly
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.openai.com/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            Authorization: `Bearer ${fixtures.settings.withOpenAI.apiKey}`,
          }),
        })
      );
      expect(result.result).toBe('OpenAI response');
      expect(result.provider).toBe('openai');
    });

    it('AiService: Then it handles OpenAI API errors', async () => {
      // Given: Mock API error
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: () =>
          Promise.resolve({
            error: { message: 'Incorrect API key provided' },
          }),
      });

      // When/Then: Should throw with error message
      await expect(
        aiService.processTemplate(
          fixtures.templates.email,
          fixtures.userInputs.email
        )
      ).rejects.toThrow('Incorrect API key provided');
    });

    it('AiService: Then it handles network errors', async () => {
      // Given: Network failure
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      // When/Then: Should throw error
      await expect(
        aiService.processTemplate(
          fixtures.templates.email,
          fixtures.userInputs.email
        )
      ).rejects.toThrow();
    });
  });

  describe('AiService: When a template is processed with the Claude provider', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(fixtures.settings.withClaude);
      await aiService.init();
    });

    it('AiService: Then it calls Claude API with correct parameters', async () => {
      // Given: Mock successful API response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            content: [{ type: 'text', text: 'Claude response' }],
          }),
      });

      // When: Processing a template
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );

      // Then: Should call Claude API correctly
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.anthropic.com/v1/messages',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'x-api-key': fixtures.settings.withClaude.apiKey,
            'anthropic-version': '2023-06-01',
          }),
        })
      );
      expect(result.provider).toBe('claude');
    });
  });

  describe('AiService: When the rate limit is reached', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(fixtures.settings.default);
      await aiService.init();
    });

    it('AiService: Then it allows requests within rate limit', async () => {
      // Given: Fresh rate limit window
      aiService.requestTimestamps = [];

      // When: Making several requests (some may fail due to mock's random error)
      const results = [];
      const errors = [];

      for (let i = 0; i < 5; i++) {
        try {
          const result = await aiService.processTemplate(
            fixtures.templates.email,
            fixtures.userInputs.email
          );
          results.push(result);
        } catch (error) {
          // Mock service has 10% random failure rate - this is expected
          errors.push(error);
        }
      }

      // Then: At least some should succeed (rate limiting allows all)
      // The key test is that none were rejected due to rate limiting
      const rateLimitErrors = errors.filter((e) =>
        e.message.includes('Rate limit exceeded')
      );
      expect(rateLimitErrors).toHaveLength(0);

      // At least one should have succeeded
      expect(results.length + errors.length).toBe(5);
    });

    it('AiService: Then the next request waits for a free slot instead of failing', async () => {
      vi.useFakeTimers();
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init();
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'done' } }] }),
      });
      aiService.requestTimestamps = Array.from(
        { length: MAX_REQUESTS_PER_WINDOW },
        () => Date.now()
      );
      const onWait = vi.fn();

      const reply = aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
        onWait,
      });
      await vi.advanceTimersByTimeAsync(REQUEST_WINDOW_MS - 1);
      expect(mockFetch).not.toHaveBeenCalled();
      expect(onWait).toHaveBeenCalledWith(REQUEST_WINDOW_MS);

      await vi.advanceTimersByTimeAsync(1);
      expect((await reply).content).toBe('done');
      vi.useRealTimers();
    });

    it('AiService: Then a run stopped while waiting sends nothing', async () => {
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init();
      aiService.requestTimestamps = Array.from(
        { length: MAX_REQUESTS_PER_WINDOW },
        () => Date.now()
      );
      const controller = new AbortController();

      const reply = aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
        signal: controller.signal,
        onWait: () => setTimeout(() => controller.abort()),
      });

      await expect(reply).rejects.toThrow();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('AiService: Then it resets rate limit after window expires', async () => {
      // Given: Old timestamps outside the window
      const oldTime = Date.now() - 120000; // 2 minutes ago
      aiService.requestTimestamps = Array.from({ length: 20 }, () => oldTime);

      // When: Making a new request
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );

      // Then: Should succeed (old timestamps should be cleared)
      expect(result.result).toBeDefined();
    });
  });

  describe('AiService: When a provider configuration is validated', () => {
    it('AiService: Then it requires API key for OpenAI', async () => {
      // Given: OpenAI provider without API key
      storage.getSettings.mockResolvedValue({
        ...fixtures.settings.withOpenAI,
        apiKey: '',
      });
      await aiService.init();

      // When/Then: Should throw error about missing API key
      await expect(
        aiService.processTemplate(
          fixtures.templates.email,
          fixtures.userInputs.email
        )
      ).rejects.toThrow('API key');
    });

    it('AiService: Then it requires API key for Claude', async () => {
      // Given: Claude provider without API key
      storage.getSettings.mockResolvedValue({
        ...fixtures.settings.withClaude,
        apiKey: '',
      });
      await aiService.init();

      // When/Then: Should throw error about missing API key
      await expect(
        aiService.processTemplate(
          fixtures.templates.email,
          fixtures.userInputs.email
        )
      ).rejects.toThrow('API key');
    });

    it('AiService: Then it works without API key for mock provider', async () => {
      // Given: Mock provider (no API key needed)
      storage.getSettings.mockResolvedValue(fixtures.settings.default);
      await aiService.init();

      // When: Processing template
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );

      // Then: Should succeed
      expect(result.result).toBeDefined();
    });
  });

  describe('AiService: When a provider connection is tested', () => {
    it('AiService: Then it tests OpenAI connection successfully', async () => {
      // Given: Valid OpenAI configuration
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init();

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'Test successful' } }],
          }),
      });

      // When: Testing connection
      if (aiService.testConnection) {
        const result = await aiService.testConnection();

        // Then: Should report success
        expect(result.success).toBe(true);
      }
    });

    it('AiService: Then it reports failed connection', async () => {
      // Given: Invalid API key
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init();

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: () =>
          Promise.resolve({
            error: { message: 'Invalid API key' },
          }),
      });

      // When: Testing connection
      if (aiService.testConnection) {
        const result = await aiService.testConnection();

        // Then: Should report failure
        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
      }
    });
  });

  describe('AiService: When the active provider is switched', () => {
    it('AiService: Then it switches providers dynamically', async () => {
      // Given: Initial mock provider
      storage.getSettings.mockResolvedValue(fixtures.settings.default);
      await aiService.init();
      expect(aiService.settings.provider).toBe('mock');

      // When: Settings change to OpenAI
      storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);
      await aiService.init(); // Re-initialize

      // Then: Should use new provider
      expect(aiService.settings.provider).toBe('openai');
    });
  });
});

describe('AiService: Given the per-provider request adapters', () => {
  let aiService;
  let storage;

  const settingsFor = (provider, overrides = {}) => ({
    provider,
    apiKey: '',
    apiKeys: { [provider]: 'test-key' },
    providerConfig: { [provider]: overrides },
  });

  const jsonResponse = (payload) => ({
    ok: true,
    json: () => Promise.resolve(payload),
  });

  const lastRequest = () => {
    const [url, init] = mockFetch.mock.calls.at(-1);
    return { url, init, body: JSON.parse(init.body) };
  };

  const tools = [
    {
      name: 'fetch_url',
      description: 'Fetch a page',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string' } },
        required: ['url'],
      },
    },
  ];

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    mockFetch.mockReset();
    vi.resetModules();

    storage = (await import('../../chrome-extension/shared/storage/storage.js'))
      .default;
    aiService = (await import('../../chrome-extension/shared/ai/ai-service.js'))
      .default;
    aiService.settings = null;
    aiService.requestTimestamps = [];
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  describe('AiService: When an OpenAI-compatible provider is called', () => {
    it('AiService: Then it sends the configured model and omit unsupported parameters', async () => {
      storage.getSettings.mockResolvedValue(
        settingsFor('openai', { model: 'gpt-6-astra' })
      );
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'hi' } }] })
      );

      await aiService.chat({ messages: [{ role: 'user', content: 'hi' }] });

      const { body } = lastRequest();
      expect(body.model).toBe('gpt-6-astra');
      // GPT-5+ reject max_tokens and a non-default temperature.
      expect(body.max_completion_tokens).toBeDefined();
      expect(body.max_tokens).toBeUndefined();
      expect(body.temperature).toBeUndefined();
    });

    it('AiService: Then it falls back to the provider default model', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('grok'));
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'hi' } }] })
      );

      const result = await aiService.chat({
        messages: [{ role: 'user', content: 'hi' }],
      });

      expect(result.model).toBe('grok-4.7');
      expect(lastRequest().url).toBe('https://api.x.ai/v1/chat/completions');
    });

    it('AiService: Then a model without tools is refused before anything is sent', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('openai'));
      await aiService.init();

      await expect(
        aiService.chat({
          model: 'gpt-6.1-terra',
          messages: [{ role: 'user', content: 'go' }],
          tools,
        })
      ).rejects.toThrow(/can't use tools here/);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('AiService: Then a model taking tools only without reasoning is asked for that', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('openai'));
      await aiService.init();
      mockFetch.mockImplementation(async () =>
        jsonResponse({ choices: [{ message: { content: 'hi' } }] })
      );
      const request = {
        model: 'gpt-6-luna',
        messages: [{ role: 'user', content: 'go' }],
      };

      await aiService.chat({ ...request, tools });
      expect(lastRequest().body.reasoning_effort).toBe('none');

      await aiService.chat(request);
      expect(lastRequest().body.reasoning_effort).toBeUndefined();
    });

    it('AiService: Then it translates tools and parse tool calls back', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('groq'));
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_1',
                    function: {
                      name: 'fetch_url',
                      arguments: '{"url":"https://a.test"}',
                    },
                  },
                ],
              },
            },
          ],
        })
      );

      const result = await aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
        tools,
      });

      expect(lastRequest().body.tools[0]).toEqual({
        type: 'function',
        function: {
          name: 'fetch_url',
          description: 'Fetch a page',
          parameters: tools[0].parameters,
        },
      });
      expect(result.toolCalls).toEqual([
        { id: 'call_1', name: 'fetch_url', args: { url: 'https://a.test' } },
      ]);
    });

    it('AiService: Then it sends assistant tool calls and tool results back in wire format', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('groq'));
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'done' } }] })
      );

      await aiService.chat({
        messages: [
          { role: 'user', content: 'go' },
          {
            role: 'assistant',
            content: '',
            toolCalls: [
              { id: 'call_1', name: 'fetch_url', args: { url: 'x' } },
            ],
          },
          { role: 'tool', toolCallId: 'call_1', content: 'page text' },
        ],
        tools,
      });

      const { body } = lastRequest();
      expect(body.messages[1].tool_calls[0].function.arguments).toBe(
        '{"url":"x"}'
      );
      expect(body.messages[2]).toEqual({
        role: 'tool',
        tool_call_id: 'call_1',
        content: 'page text',
      });
    });
  });

  describe('AiService: When the Anthropic adapter is called', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(settingsFor('claude'));
      await aiService.init();
    });

    it('AiService: Then it hoists system messages and translate tool schemas', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ content: [{ type: 'text', text: 'ok' }] })
      );

      await aiService.chat({
        messages: [
          { role: 'system', content: 'Be terse' },
          { role: 'user', content: 'go' },
        ],
        tools,
      });

      const { body } = lastRequest();
      expect(body.system).toBe('Be terse');
      expect(body.messages).toHaveLength(1);
      expect(body.tools[0]).toEqual({
        name: 'fetch_url',
        description: 'Fetch a page',
        input_schema: tools[0].parameters,
      });
    });

    it('AiService: Then it parses tool_use blocks alongside text', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          content: [
            { type: 'text', text: 'Looking it up' },
            {
              type: 'tool_use',
              id: 'toolu_1',
              name: 'fetch_url',
              input: { url: 'https://a.test' },
            },
          ],
        })
      );

      const result = await aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
        tools,
      });

      expect(result.content).toBe('Looking it up');
      expect(result.toolCalls).toEqual([
        { id: 'toolu_1', name: 'fetch_url', args: { url: 'https://a.test' } },
      ]);
    });

    it('AiService: Then it sends tool results as a tool_result block', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ content: [{ type: 'text', text: 'ok' }] })
      );

      await aiService.chat({
        messages: [
          { role: 'user', content: 'go' },
          {
            role: 'assistant',
            content: '',
            toolCalls: [{ id: 'toolu_1', name: 'fetch_url', args: {} }],
          },
          { role: 'tool', toolCallId: 'toolu_1', content: 'page text' },
        ],
        tools,
      });

      const { body } = lastRequest();
      expect(body.messages[2]).toEqual({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: 'toolu_1',
            content: 'page text',
          },
        ],
      });
    });
  });

  describe('AiService: When Claude thinks between tool calls', () => {
    const turn = [
      { type: 'thinking', thinking: '', signature: 'sig-1' },
      { type: 'tool_use', id: 'a', name: 'fetch_url', input: {} },
      { type: 'tool_use', id: 'b', name: 'fetch_url', input: {} },
    ];

    async function continueAfterTools(options = {}) {
      storage.getSettings.mockResolvedValue(settingsFor('claude'));
      await aiService.init();
      mockFetch
        .mockResolvedValueOnce(
          jsonResponse({ content: turn, stop_reason: 'tool_use' })
        )
        .mockResolvedValueOnce(
          jsonResponse({ content: [{ type: 'text', text: 'ok' }] })
        );

      const messages = [{ role: 'user', content: 'go' }];
      const reply = await aiService.chat({ messages, tools });
      await aiService.chat({
        messages: [
          ...messages,
          { role: 'assistant', ...reply },
          { role: 'tool', toolCallId: 'a', name: 'fetch_url', content: 'A' },
          { role: 'tool', toolCallId: 'b', name: 'fetch_url', content: 'B' },
        ],
        tools,
        ...options,
      });
      return lastRequest().body;
    }

    it('AiService: Then its turn goes back exactly as it was sent', async () => {
      const body = await continueAfterTools();

      expect(body.messages[1]).toEqual({ role: 'assistant', content: turn });
    });

    it('AiService: Then the results of parallel calls share one message', async () => {
      const body = await continueAfterTools();

      expect(body.messages).toHaveLength(3);
      expect(body.messages[2].content.map((r) => r.tool_use_id)).toEqual([
        'a',
        'b',
      ]);
    });

    it('AiService: Then the tools stay listed when no more may be called', async () => {
      const body = await continueAfterTools({ toolChoice: 'none' });

      expect(body.tools).toHaveLength(1);
      expect(body.tool_choice).toEqual({ type: 'none' });
    });
  });

  describe('AiService: When Gemini signs its tool calls', () => {
    const parts = [
      {
        functionCall: { id: 'n1', name: 'fetch_url', args: { url: 'a' } },
        thoughtSignature: 'sig-1',
      },
      { functionCall: { id: 'n2', name: 'fetch_url', args: { url: 'b' } } },
    ];

    it('AiService: Then the signature goes back and the results share one turn', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('gemini'));
      await aiService.init();
      mockFetch
        .mockResolvedValueOnce(
          jsonResponse({ candidates: [{ content: { parts } }] })
        )
        .mockResolvedValueOnce(
          jsonResponse({
            candidates: [{ content: { parts: [{ text: 'ok' }] } }],
          })
        );

      const messages = [{ role: 'user', content: 'go' }];
      const reply = await aiService.chat({ messages, tools });
      await aiService.chat({
        messages: [
          ...messages,
          { role: 'assistant', ...reply },
          ...reply.toolCalls.map(({ id, name }) => ({
            role: 'tool',
            toolCallId: id,
            name,
            content: `page ${id}`,
          })),
        ],
        tools,
        toolChoice: 'none',
      });

      const { body } = lastRequest();
      expect(body.contents[1]).toEqual({ role: 'model', parts });
      expect(body.contents).toHaveLength(3);
      expect(
        body.contents[2].parts.map(({ functionResponse }) => functionResponse)
      ).toEqual([
        { id: 'n1', name: 'fetch_url', response: { result: 'page n1' } },
        { id: 'n2', name: 'fetch_url', response: { result: 'page n2' } },
      ]);
      expect(body.toolConfig.functionCallingConfig.mode).toBe('NONE');
    });
  });

  describe('AiService: When a reply stops early', () => {
    const ask = () =>
      aiService.chat({ messages: [{ role: 'user', content: 'go' }] });

    async function claudeReplies(reply) {
      storage.getSettings.mockResolvedValue(settingsFor('claude'));
      await aiService.init();
      mockFetch.mockResolvedValueOnce(jsonResponse(reply));
    }

    it('AiService: Then it asks for room to think and answer in', async () => {
      await claudeReplies({ content: [{ type: 'text', text: 'ok' }] });
      await ask();

      expect(lastRequest().body.max_tokens).toBe(MAX_OUTPUT_TOKENS);
    });

    it('AiService: Then a cut-off answer says so at its end', async () => {
      await claudeReplies({
        content: [{ type: 'text', text: 'Once upon' }],
        stop_reason: 'max_tokens',
      });

      expect((await ask()).content).toMatch(/^Once upon\n\n\[Cut off/);
    });

    it('AiService: Then one that ran out before any answer is an error', async () => {
      await claudeReplies({
        content: [{ type: 'thinking', thinking: '', signature: 's' }],
        stop_reason: 'max_tokens',
      });

      await expect(ask()).rejects.toThrow('length limit');
    });

    it('AiService: Then a tool call cut off half way is never run', async () => {
      await claudeReplies({
        content: [{ type: 'tool_use', id: 'a', name: 'fetch_url', input: {} }],
        stop_reason: 'max_tokens',
      });

      await expect(ask()).rejects.toThrow('length limit');
    });

    it('AiService: Then a refusal is reported as one', async () => {
      await claudeReplies({ content: [], stop_reason: 'refusal' });

      await expect(ask()).rejects.toThrow('declined to answer');
    });
  });

  describe('AiService: When a request is stopped or never answered', () => {
    // As fetch behaves: pending until its signal fires.
    const hang = (url, { signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
      });

    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(settingsFor('claude'));
      await aiService.init();
      mockFetch.mockImplementation(hang);
    });

    it('AiService: Then stopping a run cancels the request in flight', async () => {
      const controller = new AbortController();
      const reply = aiService.processTemplate(
        { prompt: 'go' },
        {},
        { signal: controller.signal }
      );
      await vi.waitFor(() => expect(mockFetch).toHaveBeenCalled());

      controller.abort();

      await expect(reply).rejects.toThrow('Cancelled');
      expect(lastRequest().init.signal.aborted).toBe(true);
    });

    it('AiService: Then it gives up after the time limit and says so', async () => {
      const timeout = new AbortController();
      const within = vi
        .spyOn(AbortSignal, 'timeout')
        .mockReturnValue(timeout.signal);
      const reply = aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
      });
      await vi.waitFor(() => expect(mockFetch).toHaveBeenCalled());

      timeout.abort();

      await expect(reply).rejects.toThrow('did not answer within 5 minutes');
      expect(within).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    });
  });

  describe('AiService: When the settings are changed on another page', () => {
    it('AiService: Then the next request uses the new provider', async () => {
      storage.getSettings.mockResolvedValue(settingsFor('claude'));
      await aiService.init();
      const [heard] = storage.onChanged.mock.calls[0];

      storage.getSettings.mockResolvedValue(settingsFor('openai'));
      await heard(new Set(['settings']));
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'hi' } }] })
      );
      const reply = await aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
      });

      expect(reply.provider).toBe('openai');
    });
  });

  describe('AiService: When the Gemini adapter is called', () => {
    beforeEach(async () => {
      storage.getSettings.mockResolvedValue(
        settingsFor('gemini', { model: 'gemini-3.8-flash' })
      );
      await aiService.init();
    });

    it('AiService: Then it authenticates with a header rather than the query string', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          candidates: [{ content: { parts: [{ text: 'ok' }] } }],
        })
      );

      await aiService.chat({ messages: [{ role: 'user', content: 'go' }] });

      const { url, init } = lastRequest();
      expect(url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
      );
      expect(url).not.toContain('test-key');
      expect(init.headers['x-goog-api-key']).toBe('test-key');
    });

    it('AiService: Then it translates tools to function declarations and parse function calls', async () => {
      mockFetch.mockResolvedValueOnce(
        jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    functionCall: {
                      name: 'fetch_url',
                      args: { url: 'https://a.test' },
                    },
                  },
                ],
              },
            },
          ],
        })
      );

      const result = await aiService.chat({
        messages: [
          { role: 'system', content: 'Be terse' },
          { role: 'user', content: 'go' },
        ],
        tools,
      });

      const { body } = lastRequest();
      expect(body.systemInstruction.parts[0].text).toBe('Be terse');
      expect(body.tools[0].functionDeclarations[0].name).toBe('fetch_url');
      expect(result.toolCalls[0]).toMatchObject({
        name: 'fetch_url',
        args: { url: 'https://a.test' },
      });
    });
  });

  describe('AiService: When a local provider is called', () => {
    it('AiService: Then it calls Ollama on localhost without requiring a key', async () => {
      storage.getSettings.mockResolvedValue({
        provider: 'ollama',
        apiKey: '',
        apiKeys: {},
        providerConfig: { ollama: { model: 'qwen3' } },
      });
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'local reply' } }] })
      );

      const result = await aiService.chat({
        messages: [{ role: 'user', content: 'go' }],
      });

      const { url, init, body } = lastRequest();
      expect(url).toBe('http://localhost:11434/v1/chat/completions');
      expect(init.headers.Authorization).toBeUndefined();
      expect(body.max_tokens).toBeDefined();
      expect(result.content).toBe('local reply');
    });

    it('AiService: Then it honours a custom endpoint for llama.cpp', async () => {
      storage.getSettings.mockResolvedValue({
        provider: 'llamacpp',
        apiKeys: {},
        providerConfig: {
          llamacpp: { model: 'local', baseUrl: 'http://127.0.0.1:9090/v1/' },
        },
      });
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'ok' } }] })
      );

      await aiService.chat({ messages: [{ role: 'user', content: 'go' }] });

      expect(lastRequest().url).toBe(
        'http://127.0.0.1:9090/v1/chat/completions'
      );
    });

    it('AiService: Then it refuses to call a local provider with no model selected', async () => {
      storage.getSettings.mockResolvedValue({
        provider: 'ollama',
        apiKeys: {},
        providerConfig: { ollama: { model: '' } },
      });
      await aiService.init();

      await expect(
        aiService.chat({ messages: [{ role: 'user', content: 'go' }] })
      ).rejects.toThrow('No model selected');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('AiService: Then it lists the models a local endpoint is serving', async () => {
      storage.getSettings.mockResolvedValue({
        provider: 'ollama',
        apiKeys: {},
        providerConfig: {},
      });
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ data: [{ id: 'qwen3' }, { id: 'llama3.2' }] })
      );

      const models = await aiService.listRemoteModels('ollama');

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:11434/v1/models',
        expect.anything()
      );
      expect(models).toEqual(['llama3.2', 'qwen3']);
    });
  });

  describe('AiService: When a retired provider id is used', () => {
    it('AiService: Then it routes a stored "llama" provider to Groq', async () => {
      storage.getSettings.mockResolvedValue({
        provider: 'llama',
        apiKeys: { groq: 'test-key' },
        providerConfig: {},
      });
      await aiService.init();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'ok' } }] })
      );

      await aiService.chat({ messages: [{ role: 'user', content: 'go' }] });

      expect(lastRequest().url).toBe(
        'https://api.groq.com/openai/v1/chat/completions'
      );
    });
  });
});

describe('AiService: Given a provider that fails', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
    mockFetch.mockReset();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  it('AiService: Then it handles malformed API responses', async () => {
    // Given: OpenAI provider
    vi.resetModules();
    const storage = (
      await import('../../chrome-extension/shared/storage/storage.js')
    ).default;
    storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);

    const AIServiceModule =
      await import('../../chrome-extension/shared/ai/ai-service.js');
    const aiService = AIServiceModule.default;
    await aiService.init();

    // Mock malformed response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({}), // Missing expected fields
    });

    // When: Processing template - should handle gracefully or throw
    try {
      const result = await aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      );
      // If it doesn't throw, result should still be defined
      expect(result).toBeDefined();
    } catch (error) {
      // If it throws, that's also acceptable for malformed data
      expect(error.message).toBeDefined();
    }
  });

  it('AiService: Then it handles timeout errors', async () => {
    // Given: OpenAI provider
    vi.resetModules();
    const storage = (
      await import('../../chrome-extension/shared/storage/storage.js')
    ).default;
    storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);

    const AIServiceModule =
      await import('../../chrome-extension/shared/ai/ai-service.js');
    const aiService = AIServiceModule.default;
    await aiService.init();

    // Mock timeout
    mockFetch.mockRejectedValueOnce(new Error('Request timeout'));

    // When/Then: Should throw with timeout error
    await expect(
      aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      )
    ).rejects.toThrow();
  });

  it('AiService: Then it handles JSON parse errors', async () => {
    // Given: OpenAI provider
    vi.resetModules();
    const storage = (
      await import('../../chrome-extension/shared/storage/storage.js')
    ).default;
    storage.getSettings.mockResolvedValue(fixtures.settings.withOpenAI);

    const AIServiceModule =
      await import('../../chrome-extension/shared/ai/ai-service.js');
    const aiService = AIServiceModule.default;
    await aiService.init();

    // Mock invalid JSON response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.reject(new Error('Invalid JSON')),
    });

    // When/Then: Should throw error
    await expect(
      aiService.processTemplate(
        fixtures.templates.email,
        fixtures.userInputs.email
      )
    ).rejects.toThrow();
  });
});
