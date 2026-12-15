import { textToolsHTML } from '../text-editing.js';
import { AGENT_TOOLS } from '../../agent-tools.js';
import { sanitizeText } from '../../helpers.js';
import { LIMITS, WORKFLOW_STEP_TYPES } from '../../constants.js';
import { AI_PROVIDERS } from '../../providers.js';
import { modelPickerHTML } from '../model-picker.js';
import { providerOptionsHTML } from '../provider-options.js';

const STEP_TYPES = {
  [WORKFLOW_STEP_TYPES.PROMPT]: {
    label: 'Ask the AI',
    help: 'Sends one prompt and passes the answer on.',
  },
  [WORKFLOW_STEP_TYPES.AGENT]: {
    label: 'Let an agent work on it',
    help: 'Works towards a goal, using the tools you allow.',
  },
  [WORKFLOW_STEP_TYPES.TEMPLATE]: {
    label: 'Run a saved template',
    help: 'Its variables are asked for when you run the workflow. One named {previous} gets the result of the step before.',
  },
};

function optionsHTML(options, selected) {
  return options
    .map(
      ([value, label]) =>
        `<option value="${sanitizeText(value)}"${value === selected ? ' selected' : ''}>${sanitizeText(label)}</option>`
    )
    .join('');
}

// `help` is the text under the control, and may be left out.
function fieldHTML(id, field, label, control, help = '') {
  const described = help ? ` aria-describedby="${id}-${field}-help"` : '';
  return `
    <div class="workflow-field">
      <label class="input-mini-label" for="${id}-${field}">${label}</label>
      ${control(`id="${id}-${field}" data-field="${field}"${described}`)}
      ${help ? `<p class="form-help" id="${id}-${field}-help">${help}</p>` : ''}
    </div>`;
}

function bodyHTML(step, id, templates) {
  if (step.type === WORKFLOW_STEP_TYPES.TEMPLATE) {
    return fieldHTML(
      id,
      'templateId',
      'Template',
      (attributes) => `
      <select class="form-input" ${attributes}>
        ${optionsHTML(
          [
            ['', 'Choose a template…'],
            ...templates.map((template) => [template.id, template.name]),
          ],
          step.templateId || ''
        )}
      </select>`
    );
  }

  const isAgent = step.type === WORKFLOW_STEP_TYPES.AGENT;
  const prompt = fieldHTML(
    id,
    'prompt',
    isAgent ? 'Goal' : 'Prompt',
    (attributes) =>
      `<textarea class="form-textarea" ${attributes} rows="4">${sanitizeText(step.prompt || '')}</textarea>${textToolsHTML(isAgent ? 'Goal' : 'Prompt')}`
  );

  // Filled in by workflow-references.js, which keeps it up to date.
  const references = `<div data-role="step-references" class="step-references"></div>`;
  return prompt + references + (isAgent ? toolsHTML(step, id) : '');
}

function toolsHTML(step, id) {
  const tools = Object.values(AGENT_TOOLS)
    .map(
      (tool) => `
      <label class="step-tool-label" title="${sanitizeText(tool.description)}">
        <input type="checkbox" class="step-tool" data-tool="${tool.name}"
          ${(step.tools || []).includes(tool.name) ? 'checked' : ''} />
        ${sanitizeText(tool.label)}
      </label>`
    )
    .join('');

  return `
    <div class="workflow-field" role="group" aria-labelledby="${id}-tools">
      <span class="input-mini-label" id="${id}-tools">Tools it may use</span>
      <div class="step-tools">${tools}</div>
    </div>`;
}

function roundsHTML(step, id) {
  const rounds = Array.from({ length: LIMITS.MAX_AGENT_ITERATIONS }, (_, i) =>
    String(i + 1)
  );
  return fieldHTML(
    id,
    'maxIterations',
    'Longest run',
    (attributes) => `
      <select class="form-input" ${attributes}>
        ${optionsHTML(
          rounds.map((count) => [
            count,
            `${count} round${count === '1' ? '' : 's'} of tool use`,
          ]),
          String(step.maxIterations || LIMITS.DEFAULT_AGENT_ITERATIONS)
        )}
      </select>`,
    'After that it has to answer with what it has found.'
  );
}

// The provider and model of one step, for running a cheap model on the easy
// steps. The model is only asked for once a provider is chosen: with none, both
// come from Settings.
function providerHTML(
  step,
  id,
  { providers, defaultProvider, defaultForTools }
) {
  const provider = providers.find((p) => p.id === step.provider);
  const isAgent = step.type === WORKFLOW_STEP_TYPES.AGENT;
  const missingKey = ({ requiresApiKey, hasKey, builtIn }) => {
    if (isAgent && builtIn) {
      return " — can't use tools";
    }
    return requiresApiKey && !hasKey ? ' — no key in Settings' : '';
  };

  return (
    fieldHTML(
      id,
      'provider',
      'AI provider',
      (attributes) => `
      <select class="form-input" ${attributes}>
        <option value="">Same as in Settings: ${sanitizeText(isAgent ? defaultForTools : defaultProvider)}</option>
        ${providerOptionsHTML(providers, step.provider, missingKey)}
      </select>`
    ) +
    (provider && provider.id !== AI_PROVIDERS.MOCK && !provider.builtIn
      ? `
    <div class="workflow-field">
      <label class="input-mini-label" for="${id}-model">Model</label>
      ${modelPickerHTML({
        id: `${id}-model`,
        value: step.model || '',
        attributes: `data-field="model" placeholder="${sanitizeText(provider.currentModel || 'Model id')}"`,
      })}
    </div>`
      : '')
  );
}

function optionsSectionHTML(step, id, context) {
  return `
    <details class="step-options" ${step.optionsOpen ? 'open' : ''}>
      <summary>More options</summary>
      <div class="workflow-step-fields">
        ${fieldHTML(
          id,
          'outputKey',
          'Result name',
          // Shown with the steps. it is referred to by, so the name typed
          // here and the {steps.name} in later prompts read as one thing.
          (attributes) =>
            `<div class="input-with-prefix">
               <span class="input-prefix" aria-hidden="true">steps.</span>
               <input type="text" class="form-input" ${attributes} spellcheck="false"
                 value="${sanitizeText(step.outputKey || '')}" placeholder="findings" />
             </div>`,
          'Later steps get this result as <code>{steps.name}</code>, from the Insert buttons under their prompts: the <code>steps.</code> keeps it apart from inputs asked for at the start. Letters, numbers, - and _.'
        )}
        ${step.type === WORKFLOW_STEP_TYPES.AGENT ? roundsHTML(step, id) : ''}
        ${providerHTML(step, id, context)}
      </div>
    </details>`;
}

/**
 * One step's card in the workflow editor. `id` namespaces the label/input ids;
 * `context` is what the dropdowns offer: { templates, providers,
 * defaultProvider }.
 */
export function workflowStepHTML(step, { id, index, isLast, context }) {
  const number = index + 1;
  const action = (name, label, disabled, content) =>
    `<button type="button" class="action-btn${name === 'remove' ? ' delete' : ''}"
       data-step-action="${name}" title="${label}"
       aria-label="${label}: step ${number}" ${disabled ? 'disabled' : ''}>${content}</button>`;

  return `
    <div class="workflow-step" data-index="${index}" role="group" aria-label="Step ${number}">
      <div class="workflow-step-header">
        <span class="workflow-step-index" aria-hidden="true">${number}</span>
        <input type="text" class="form-input workflow-step-name" data-field="name"
          aria-label="Step name"
          maxlength="50" value="${sanitizeText(step.name || '')}" placeholder="Step name" />
        <div class="template-card-actions workflow-step-actions">
          ${action('up', 'Move up', index === 0, '<span aria-hidden="true">↑</span>')}
          ${action('down', 'Move down', isLast, '<span aria-hidden="true">↓</span>')}
          ${action(
            'remove',
            'Remove',
            false,
            '<svg class="icon icon--sm" aria-hidden="true"><use href="#icon-delete"></use></svg>'
          )}
        </div>
      </div>
      <div class="workflow-step-fields">
        ${fieldHTML(
          id,
          'type',
          'What it does',
          (attributes) =>
            `<select class="form-input" ${attributes}>${optionsHTML(
              Object.entries(STEP_TYPES).map(([type, { label }]) => [
                type,
                label,
              ]),
              step.type
            )}</select>`,
          STEP_TYPES[step.type]?.help
        )}
        ${bodyHTML(step, id, context.templates)}
        ${optionsSectionHTML(step, id, context)}
      </div>
    </div>`;
}
