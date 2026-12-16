import aiService from '../ai/ai-service.js';
import templateManager from '../library/template-manager.js';
import { AI_PROVIDERS, getProvider } from '../ai/providers.js';
import {
  extractVariables,
  replaceVariables,
  truncateText,
} from '../helpers.js';
import { MAX_TEMPLATE_USES_PER_REPLY } from '../../constraints/agent.constraints.js';

/**
 * The user's templates as skills of the chat: the model is told what each one
 * is for, and when a request fits one it calls `use_template` with the values
 * of its variables, taken from the conversation. What comes back is the
 * filled-in prompt, which the model then carries out in the conversation, so
 * the answer has everything said before; a value it could not find is asked
 * for instead of guessed.
 */

const TOOL = 'use_template';
// What the model answers, without tools, when no template fits.
const NO_TEMPLATE = '(none)';

// How much of a prompt stands in for a description that was never written.
const SUMMARY_CHARS = 160;

function variablesOf(template) {
  return template.inputs?.length
    ? template.inputs
    : extractVariables(template.prompt).map((name) => ({ name, label: name }));
}

function instructions(templates) {
  const list = templates.map((template) => {
    const about =
      template.description || truncateText(template.prompt, SUMMARY_CHARS);
    const names = variablesOf(template).map(({ name }) => name);
    return `- "${template.name}": ${about}${names.length ? ` (variables: ${names.join(', ')})` : ''}`;
  });
  return `The user has saved prompt templates. When a request fits one, call ${TOOL} with its name and each variable's value from this conversation. Then do what it returns. Leave out any value the conversation does not give, rather than inventing one. Each description says when its template fits, and may name a template to use instead. When no template fits, answer directly.

Templates:
${list.join('\n')}`;
}

function toolFor(templates) {
  return {
    name: TOOL,
    description:
      "Use one of the user's saved prompt templates. Returns its prompt with the variables filled in, to be carried out, or which values are still missing.",
    parameters: {
      type: 'object',
      properties: {
        template_name: {
          type: 'string',
          enum: templates.map(({ name }) => name),
          description: 'Name of the template.',
        },
        variables: {
          // Pairs, since free-form object keys are not something every
          // provider's schema dialect can express.
          type: 'array',
          description: 'Values for the template variables.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              value: { type: 'string' },
            },
            required: ['name', 'value'],
          },
        },
      },
      required: ['template_name'],
    },
  };
}

/**
 * The template filled in with `given` (pairs or an object) and its defaults.
 * @returns {{ prompt: string, values: object, missing: object[] }}
 */
export function fillTemplate(template, given = []) {
  const pairs = Array.isArray(given)
    ? given.map(({ name, value }) => [name, value])
    : Object.entries(given || {});
  const said = Object.fromEntries(
    pairs.filter(([, value]) => String(value ?? '').trim() !== '')
  );

  const values = {};
  const missing = [];
  for (const variable of variablesOf(template)) {
    const value = said[variable.name] ?? variable.defaultValue;
    if (value) {
      values[variable.name] = String(value);
    } else {
      missing.push(variable);
    }
  }
  return {
    prompt: replaceVariables(template.prompt, values),
    values,
    missing,
  };
}

function useTemplate(call, templates) {
  const wanted = String(call.args?.template_name || '').toLowerCase();
  const template = templates.find(({ name }) => name.toLowerCase() === wanted);
  if (!template) {
    return {
      content: `No template is called "${call.args?.template_name}". Answer without one.`,
    };
  }

  const { prompt, values, missing } = fillTemplate(
    template,
    call.args?.variables
  );
  if (missing.length > 0) {
    return {
      content: `"${template.name}" still needs: ${missing
        .map(({ name, label }) => `${label || name} (${name})`)
        .join(
          ', '
        )}. Ask the user for these in one short message, then use the template again.`,
    };
  }
  return {
    content: `"${template.name}", filled in. Carry it out now and reply with the result:\n\n${prompt}`,
    // For the conversation shown to the user; providers are not sent it.
    used: { name: template.name, values },
  };
}

// How the model can be offered templates: as a tool, by answering in a given
// JSON shape (Chrome's model, which has no tools), or not at all.
async function offerBy() {
  const settings = await aiService.ensureSettings();
  const provider = getProvider(await aiService.defaultProviderId());
  // The demo provider repeats what it is sent, list of templates included.
  if (provider.id === AI_PROVIDERS.MOCK) {
    return null;
  }
  if (provider.builtIn) {
    return 'schema';
  }
  const model = aiService.resolveModel(provider.id, settings);
  return provider.modelsWithoutTools?.includes(model) ? null : 'tool';
}

// Without tools: one request picks a template and its values as JSON, then the
// reply is asked for with the template filled in, as the tool would give it.
async function replyChoosingFirst(conversation, templates, { signal, onUse }) {
  const { parameters } = toolFor(templates);
  const names = parameters.properties.template_name;
  const choice = await aiService.chat({
    messages: [
      {
        role: 'system',
        content: `${instructions(templates).replace(`call ${TOOL} with`, 'answer with')}\n\nAnswer with template_name "${NO_TEMPLATE}" when none fits.`,
      },
      ...conversation,
    ],
    responseConstraint: {
      ...parameters,
      properties: {
        ...parameters.properties,
        template_name: { ...names, enum: [NO_TEMPLATE, ...names.enum] },
      },
    },
    signal,
  });

  let args;
  try {
    args = JSON.parse(choice.content);
  } catch {
    args = { template_name: NO_TEMPLATE };
  }
  const added = [];
  const guidance = [];
  if (args.template_name !== NO_TEMPLATE) {
    const result = useTemplate({ args }, templates);
    if (result.used) {
      onUse?.(result.used.name);
      // Kept, so that later messages know what was asked of the model.
      added.push({
        role: 'user',
        content: result.content,
        usedTemplate: result.used,
      });
    } else {
      guidance.push({ role: 'user', content: result.content });
    }
  }

  const { content } = await aiService.chat({
    messages: [...conversation, ...added, ...guidance],
    signal,
  });
  return [...added, { role: 'assistant', content }];
}

/**
 * The next reply to `conversation`, using a template where one fits.
 * Resolves to the messages to add to it: the turns that used templates, then
 * the reply itself. `onUse(name)` hears of each template as it is used.
 */
export async function replyUsingTemplates(conversation, { signal, onUse }) {
  const templates = await templateManager.getAllTemplates();
  const by = templates.length > 0 ? await offerBy() : null;
  if (!by) {
    const { content } = await aiService.chat({
      messages: conversation,
      signal,
    });
    return [{ role: 'assistant', content }];
  }
  if (by === 'schema') {
    return replyChoosingFirst(conversation, templates, { signal, onUse });
  }

  const tools = [toolFor(templates)];
  const system = { role: 'system', content: instructions(templates) };
  const added = [];
  for (let use = 0; ; use += 1) {
    const response = await aiService.chat({
      messages: [system, ...conversation, ...added],
      tools,
      // Once the budget is spent, it has to answer.
      toolChoice: use < MAX_TEMPLATE_USES_PER_REPLY ? undefined : 'none',
      signal,
    });
    if (!response.toolCalls?.length) {
      added.push({ role: 'assistant', content: response.content });
      return added;
    }

    added.push({
      role: 'assistant',
      content: response.content || '',
      toolCalls: response.toolCalls,
      replay: response.replay,
    });
    for (const call of response.toolCalls) {
      const result = useTemplate(call, templates);
      if (result.used) {
        onUse?.(result.used.name);
      }
      added.push({
        role: 'tool',
        toolCallId: call.id,
        name: call.name,
        content: result.content,
        usedTemplate: result.used,
      });
    }
  }
}
