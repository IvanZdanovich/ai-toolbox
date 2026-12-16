import { extractVariables, sanitizeText } from '../../helpers.js';
import { WORKFLOW_STEP_TYPES } from '../../constants.js';
import { describeWorkflowInputs } from '../../library/workflow-schema.js';
import { writeText } from '../text-editing.js';

// What a prompt in the workflow editor can refer to: the results of the steps
// before it and the inputs asked for at the start. Offered as buttons, so
// nobody has to know or remember the {braces}.

export const NEW_INPUT = 'input_name';

export function chipHTML(reference, label) {
  return `<button type="button" class="reference-chip" data-insert="${sanitizeText(reference)}"
    title="Insert {${sanitizeText(reference)}}">${sanitizeText(label)}</button>`;
}

/** References to step results that no earlier step produces. */
function brokenReferences(steps, index) {
  const available = new Set(
    steps.slice(0, index).map(({ outputKey }) => `steps.${outputKey}`)
  );
  return extractVariables(steps[index].prompt || '').filter(
    (name) =>
      (name.startsWith('steps.') && !available.has(name)) ||
      (name === 'previous' && index === 0)
  );
}

function referencesHTML(steps, index, inputs) {
  const results = steps
    .slice(0, index)
    .map(({ name, outputKey }, i) =>
      chipHTML(`steps.${outputKey}`, `Result of ${i + 1}. ${name}`)
    );
  const broken = brokenReferences(steps, index);

  return `
    <div class="reference-chips" role="group" aria-label="Insert into the prompt of step ${index + 1}">
      <span class="reference-chips-label" aria-hidden="true">Insert:</span>
      ${results.join('')}
      ${inputs.map(({ name, label }) => chipHTML(name, label)).join('')}
      ${chipHTML(NEW_INPUT, '+ New input')}
    </div>
    ${
      broken.length > 0
        ? `<p class="field-warning">No earlier step has a result for ${broken
            .map((name) => `<code>{${sanitizeText(name)}}</code>`)
            .join(', ')}, so it will be sent as it is written.</p>`
        : ''
    }`;
}

/**
 * Shows, under every prompt, what can be inserted, and at the end what a run
 * will ask for. Called after every edit; touches only what changed, so as not
 * to take focus from a button just used.
 */
export function showReferences(root, steps, templates) {
  const inputs = describeWorkflowInputs({ steps }, templates);

  root.querySelectorAll('.workflow-step').forEach((element, index) => {
    const container = element.querySelector('[data-role="step-references"]');
    if (!container) {
      return;
    }
    const html = referencesHTML(steps, index, inputs);
    if (container.shownHTML !== html) {
      container.shownHTML = html;
      container.innerHTML = html;
    }
  });

  root.querySelector('[data-role="workflow-inputs"]').textContent =
    inputs.length > 0
      ? `Asked for on every run: ${inputs.map(({ label }) => label).join(', ')}.`
      : 'Runs without asking for anything. To ask for something, insert a new input into a prompt.';
}

/** Puts {reference} at the cursor; a new input's name is left selected. */
export function insertReference(textarea, reference) {
  const { selectionStart: start, selectionEnd: end } = textarea;
  writeText(textarea, `{${reference}}`, start, end);
  textarea.focus();
  if (reference === NEW_INPUT) {
    textarea.setSelectionRange(start + 1, start + 1 + reference.length);
  }
}

/**
 * Keeps prompts pointing at a result whose name was changed. Changes the
 * editor's draft steps it is given in place: the editor keeps each field's
 * undo history by step object, and new objects would lose it.
 */
export function renameReferences(steps, from, to) {
  for (const step of steps) {
    for (const [field, value] of Object.entries(step.fill || {})) {
      if (value === `steps.${from}`) {
        step.fill[field] = `steps.${to}`;
      }
    }
    if (step.type !== WORKFLOW_STEP_TYPES.TEMPLATE) {
      step.prompt = (step.prompt || '').replaceAll(
        `{steps.${from}}`,
        `{steps.${to}}`
      );
    }
  }
}
