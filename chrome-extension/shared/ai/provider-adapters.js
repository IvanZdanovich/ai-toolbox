import { PROVIDER_KIND } from './providers.js';

/**
 * Neutral message shape used by every caller:
 *   { role: 'system' | 'user' | 'assistant' | 'tool',
 *     content: string,
 *     toolCalls?: [{ id, name, args }],   // assistant turns only
 *     replay?: opaque,                    // assistant turns only
 *     toolCallId?, name? }                // tool result turns only
 *
 * The adapters below translate that into each provider's wire format and parse
 * the reply back into { content, toolCalls, replay?, truncated, refusal }.
 * Everything else in the extension — templates, workflows, the agent loop —
 * speaks only the neutral shape.
 *
 * `replay` is the provider's own copy of a turn that called tools. Claude and
 * Gemini attach their thinking to it and reject the next request unless it
 * comes back exactly as sent, so it is passed on untouched.
 */

function safeParseJson(value, fallback = {}) {
  if (typeof value !== 'string') {
    return value || fallback;
  }
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

// Results of tools called side by side belong in one turn; everything else maps
// one to one.
function groupToolResults(messages) {
  const turns = [];
  for (const message of messages) {
    const last = turns.at(-1);
    if (message.role === 'tool' && last?.[0].role === 'tool') {
      last.push(message);
    } else {
      turns.push([message]);
    }
  }
  return turns;
}

const openAiAdapter = {
  buildRequest({
    provider,
    baseUrl,
    apiKey,
    model,
    messages,
    tools,
    toolChoice,
    maxTokens,
  }) {
    const body = {
      model,
      messages: messages.map((message) => {
        if (message.role === 'tool') {
          return {
            role: 'tool',
            tool_call_id: message.toolCallId,
            content: message.content,
          };
        }

        if (message.toolCalls?.length) {
          return {
            role: 'assistant',
            content: message.content || null,
            tool_calls: message.toolCalls.map((call) => ({
              id: call.id,
              type: 'function',
              function: {
                name: call.name,
                arguments: JSON.stringify(call.args ?? {}),
              },
            })),
          };
        }

        return { role: message.role, content: message.content };
      }),
    };

    body[provider.maxTokensParam || 'max_tokens'] = maxTokens;
    if (provider.supportsTemperature !== false) {
      body.temperature = 0.7;
    }

    // Withheld rather than sent with tool_choice "none", which local servers
    // speaking this protocol ignore.
    if (tools.length > 0 && toolChoice !== 'none') {
      if (provider.modelsWithToolsOnlyUnreasoned?.includes(model)) {
        body.reasoning_effort = 'none';
      }
      body.tools = tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      }));
    }

    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    return { url: `${baseUrl}/chat/completions`, headers, body };
  },

  parseResponse(data) {
    const choice = data.choices?.[0] || {};
    const message = choice.message || {};
    return {
      truncated: choice.finish_reason === 'length',
      refusal:
        message.refusal ||
        (choice.finish_reason === 'content_filter' ? 'content filter' : ''),
      content: message.content || '',
      toolCalls: (message.tool_calls || []).map((call) => ({
        id: call.id,
        name: call.function?.name,
        args: safeParseJson(call.function?.arguments),
      })),
    };
  },
};

const anthropicAdapter = {
  buildRequest({
    provider,
    baseUrl,
    apiKey,
    model,
    messages,
    tools,
    toolChoice,
    maxTokens,
  }) {
    const system = messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n');

    const body = {
      model,
      max_tokens: maxTokens,
      messages: groupToolResults(
        messages.filter((message) => message.role !== 'system')
      ).map(([message, ...rest]) => {
        if (message.role === 'tool') {
          return {
            role: 'user',
            content: [message, ...rest].map((result) => ({
              type: 'tool_result',
              tool_use_id: result.toolCallId,
              content: result.content,
            })),
          };
        }

        return {
          role: message.role,
          content: message.replay || message.content,
        };
      }),
    };

    if (system) {
      body.system = system;
    }

    if (tools.length > 0) {
      body.tools = tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      }));
      // The tools stay listed even when no more may be called: the history
      // still holds calls to them.
      if (toolChoice) {
        body.tool_choice = { type: toolChoice };
      }
    }

    return {
      url: `${baseUrl}/messages`,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': provider.apiVersion,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body,
    };
  },

  parseResponse(data) {
    const blocks = data.content || [];
    return {
      replay: blocks,
      truncated: ['max_tokens', 'model_context_window_exceeded'].includes(
        data.stop_reason
      ),
      refusal:
        data.stop_reason === 'refusal'
          ? data.stop_details?.category || 'safety policy'
          : '',
      content: blocks
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n'),
      toolCalls: blocks
        .filter((block) => block.type === 'tool_use')
        .map((block) => ({
          id: block.id,
          name: block.name,
          args: block.input || {},
        })),
    };
  },
};

const geminiAdapter = {
  buildRequest({
    baseUrl,
    apiKey,
    model,
    messages,
    tools,
    toolChoice,
    maxTokens,
  }) {
    const systemParts = messages
      .filter((message) => message.role === 'system')
      .map((message) => ({ text: message.content }));

    const body = {
      contents: groupToolResults(
        messages.filter((message) => message.role !== 'system')
      ).map(([message, ...rest]) => {
        if (message.role === 'tool') {
          return {
            role: 'user',
            parts: [message, ...rest].map(({ name, toolCallId, content }) => ({
              functionResponse: {
                // Only models that number their calls want the number back.
                ...(toolCallId !== name && { id: toolCallId }),
                name,
                response: { result: content },
              },
            })),
          };
        }

        return {
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: message.replay || [{ text: message.content }],
        };
      }),
      generationConfig: {
        temperature: 0.7,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: maxTokens,
      },
    };

    if (systemParts.length > 0) {
      body.systemInstruction = { parts: systemParts };
    }

    if (tools.length > 0) {
      body.tools = [
        {
          functionDeclarations: tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          })),
        },
      ];
      if (toolChoice) {
        body.toolConfig = {
          functionCallingConfig: { mode: toolChoice.toUpperCase() },
        };
      }
    }

    return {
      // The key goes in a header rather than the query string so it stays out
      // of any URL that might get logged.
      url: `${baseUrl}/models/${model}:generateContent`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body,
    };
  },

  parseResponse(data) {
    if (data.error) {
      throw new Error(data.error.message || 'Gemini API returned an error');
    }

    const candidate = data.candidates?.[0] || {};
    const parts = candidate.content?.parts || [];
    const finish = candidate.finishReason || 'STOP';
    const stoppedEarly =
      parts.length === 0 && !['STOP', 'MAX_TOKENS'].includes(finish);

    return {
      replay: parts,
      truncated: finish === 'MAX_TOKENS',
      refusal: data.promptFeedback?.blockReason || (stoppedEarly ? finish : ''),
      content: parts
        .filter((part) => typeof part.text === 'string' && !part.thought)
        .map((part) => part.text)
        .join(''),
      toolCalls: parts
        .filter((part) => part.functionCall)
        // Older models number no calls; the function name round-trips instead.
        .map(({ functionCall }) => ({
          id: functionCall.id || functionCall.name,
          name: functionCall.name,
          args: functionCall.args || {},
        })),
    };
  },
};

export const ADAPTERS = {
  [PROVIDER_KIND.OPENAI]: openAiAdapter,
  [PROVIDER_KIND.ANTHROPIC]: anthropicAdapter,
  [PROVIDER_KIND.GEMINI]: geminiAdapter,
};
