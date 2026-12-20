import {
  extractVariables,
  sanitizeText,
  variableLabel,
  variablePlaceholder,
} from '../../helpers.js';
import { LIMITS } from '../../constants.js';
import { loadHistories, saveHistories } from '../text-editing.js';
import { NEW_INPUT, chipHTML, insertReference } from './workflow-references.js';

// The {variables} of the template being edited: inserting them into the prompt,
// and the fields they become when the template is run.

function sameNames(inputs, names) {
  return (
    inputs.length === names.length &&
    inputs.every(({ name }, index) => name === names[index])
  );
}

const VARIABLE_FIELDS = [
  ['label', 'Label'],
  ['placeholder', 'Hint in the empty field'],
  ['defaultValue', 'Filled in to start with'],
];

function variableFieldKey(field) {
  const { variable } = field.closest('.variable-group').dataset;
  return `${variable} ${field.dataset.field}`;
}

// What the closed row says: what the field is called and what it starts with.
function summaryText({ label, defaultValue }) {
  return defaultValue ? `${label}: “${defaultValue}”` : label;
}

function variableHTML(id, input, open) {
  const name = sanitizeText(input.name);
  return `
    <details class="variable-group" data-variable="${name}" ${open ? 'open' : ''}>
      <summary>
        <code>{${name}}</code>
        <span data-role="variable-summary">${sanitizeText(summaryText(input))}</span>
      </summary>
      <div class="variable-inputs">
        ${VARIABLE_FIELDS.map(
          ([field, label]) => `
        <div class="variable-input-wrapper">
          <label class="input-mini-label" for="${id}-${field}">${label}</label>
          <input type="text" class="form-input" id="${id}-${field}"
                 data-field="${field}" value="${sanitizeText(input[field])}">
        </div>`
        ).join('')}
      </div>
    </details>
  `;
}

function promptReferencesHTML(variables) {
  return `
    <div class="reference-chips" role="group" aria-label="Insert into the prompt">
      <span class="reference-chips-label" aria-hidden="true">Insert:</span>
      ${variables.map((name) => chipHTML(name, `{${name}}`)).join('')}
      ${chipHTML(NEW_INPUT, '+ New variable')}
    </div>`;
}

export const templateVariablesMethods = {
  bindTemplateVariables() {
    this.q('[data-role="prompt-references"]').addEventListener(
      'click',
      ({ target }) => {
        if (target.dataset.insert) {
          insertReference(
            this.q('[data-role="template-prompt"]'),
            target.dataset.insert
          );
        }
      }
    );

    this.q('[data-role="template-variables"]').addEventListener(
      'input',
      ({ target }) => {
        const group = target.closest('.variable-group');
        const input = this.readTemplateVariables().find(
          ({ name }) => name === group.dataset.variable
        );
        group.querySelector('[data-role="variable-summary"]').textContent =
          summaryText(input);
      }
    );
  },

  // Said only near the limit, where it starts to matter.
  showPromptLength({ length }) {
    const max = LIMITS.MAX_TEMPLATE_PROMPT_LENGTH;
    const element = this.q('[data-role="prompt-length"]');
    element.classList.toggle('hidden', length < max * 0.8);
    element.classList.toggle('over-limit', length > max);
    element.textContent =
      length > max
        ? `${length - max} characters too long, the limit is ${max}`
        : `${length} of ${max} characters`;
  },

  // What the variable fields hold now, as the template's `inputs`.
  readTemplateVariables() {
    return [...this.qa('.variable-group')].map((group) => {
      const name = group.dataset.variable;
      const value = (field) =>
        group.querySelector(`[data-field="${field}"]`).value.trim();

      return {
        name,
        label: value('label') || variableLabel(name),
        placeholder: value('placeholder') || variablePlaceholder(name),
        defaultValue: value('defaultValue'),
      };
    });
  },

  updateTemplateVariables(prompt) {
    const container = this.q('[data-role="template-variables"]');
    const variables = extractVariables(prompt);
    this.showPromptLength(prompt);
    const shown = this.readTemplateVariables();
    if (shown.length > 0 && sameNames(shown, variables)) {
      return;
    }
    shown.forEach((input) => this.variableDetails.set(input.name, input));
    saveHistories(container, this.variableHistories, variableFieldKey);
    const open = new Set(
      [...this.qa('.variable-group[open]')].map(
        ({ dataset }) => dataset.variable
      )
    );
    this.q('[data-role="prompt-references"]').innerHTML =
      promptReferencesHTML(variables);

    if (variables.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = `
      <div class="variables-header">
        <h4>Fields to fill in</h4>
        <p class="form-help">One for each {variable}. Open it to change its label, hint or starting value.</p>
      </div>
      ${variables
        .map((name, index) =>
          variableHTML(
            `${this.uid}-var-${index}`,
            {
              label: variableLabel(name),
              placeholder: variablePlaceholder(name),
              defaultValue: '',
              ...this.variableDetails.get(name),
              name,
            },
            open.has(name)
          )
        )
        .join('')}
    `;
    loadHistories(container, this.variableHistories, variableFieldKey);
  },
};
