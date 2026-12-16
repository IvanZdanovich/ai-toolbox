import { sanitizeText } from '../../helpers.js';
import { LIMITS, WORKFLOW_STEP_TYPES } from '../../constants.js';
import Toast from '../toast.js';
import { bindModelPicker } from '../model-picker.js';
import { loadHistories, saveHistories, writeText } from '../text-editing.js';
import { templateFields, workflowStepHTML } from './workflow-step.js';
import {
  insertReference,
  renameReferences,
  showReferences,
} from './workflow-references.js';

const fieldKey = ({ dataset }) => dataset.field;

// The list of steps inside the workflow editor: adding, changing, moving and
// removing them. `workflowDraftSteps` is the truth while editing, and the cards
// are drawn from it.
export const workflowStepsMethods = {
  // Numbered after its position, or the next number free: an earlier step may
  // have been removed, and two steps can't share an output key.
  blankStep() {
    const taken = new Set(
      this.workflowDraftSteps.map(({ outputKey }) => outputKey)
    );
    let number = this.workflowDraftSteps.length + 1;
    while (taken.has(`step_${number}`)) {
      number += 1;
    }

    return {
      name: `Step ${number}`,
      type: WORKFLOW_STEP_TYPES.PROMPT,
      outputKey: `step_${number}`,
      prompt: '',
      tools: [],
      maxIterations: LIMITS.DEFAULT_AGENT_ITERATIONS,
      templateId: '',
    };
  },

  addWorkflowStep() {
    this.syncWorkflowStepsFromDom();

    if (this.workflowDraftSteps.length >= LIMITS.MAX_WORKFLOW_STEPS) {
      Toast.show(
        `A workflow can have at most ${LIMITS.MAX_WORKFLOW_STEPS} steps`,
        'warning'
      );
      return;
    }

    this.workflowDraftSteps.push(this.blankStep());
    this.removedStep = null;
    this.renderWorkflowSteps();
    this.focusStep(this.workflowDraftSteps.length - 1, '[data-field="name"]');
  },

  syncWorkflowStepsFromDom() {
    this.qa('[data-role="workflow-steps"] .workflow-step').forEach(
      (element) => {
        const step = this.workflowDraftSteps[Number(element.dataset.index)];
        if (!step) {
          return;
        }

        element.querySelectorAll('[data-field]').forEach((field) => {
          step[field.dataset.field] = field.value;
        });
        const fills = [...element.querySelectorAll('[data-fill]')];
        if (fills.length > 0) {
          step.fill = Object.fromEntries(
            fills
              .filter(({ value }) => value)
              .map(({ dataset, value }) => [dataset.fill, value])
          );
        }

        if (!this.stepHistories.has(step)) {
          this.stepHistories.set(step, new Map());
        }
        saveHistories(element, this.stepHistories.get(step), fieldKey);

        step.optionsOpen = element.querySelector('.step-options').open;

        const tools = element.querySelectorAll('.step-tool:checked');
        if (element.querySelector('.step-tool')) {
          step.tools = Array.from(tools).map((tool) => tool.dataset.tool);
        }
        const signedIn = element.querySelector('.step-signed-in');
        if (signedIn) {
          step.browserSignedIn = signedIn.checked;
        }
      }
    );
  },

  // Rendering replaces every control, so whoever asked for it has to put focus
  // back where the user was. Takes the first selector that can hold it.
  focusStep(index, ...selectors) {
    const step = this.qa('.workflow-step')[index];
    const control = selectors
      .map((selector) => step?.querySelector(selector))
      .find((candidate) => candidate && !candidate.disabled);
    const options = control?.closest('details');
    if (options) {
      options.open = true;
    }
    control?.focus();
  },

  renderWorkflowSteps() {
    const container = this.q('[data-role="workflow-steps"]');
    const steps = this.workflowDraftSteps;
    const cards = steps.map((step, index) =>
      workflowStepHTML(step, {
        id: `${this.uid}-step-${index}`,
        index,
        isLast: index === steps.length - 1,
        context: this.stepContext,
        earlier: steps.slice(0, index),
      })
    );
    if (this.removedStep) {
      cards.splice(
        this.removedStep.index,
        0,
        `<div class="workflow-step-removed">
          <span>Removed “${sanitizeText(this.removedStep.step.name)}”</span>
          <button type="button" class="btn btn-small btn-secondary" data-step-undo
            aria-label="Undo removing ${sanitizeText(this.removedStep.step.name)}">Undo</button>
        </div>`
      );
    }
    container.innerHTML = cards.join('');

    container.querySelectorAll('.workflow-step').forEach((element, index) => {
      const histories = this.stepHistories.get(steps[index]);
      if (histories) {
        loadHistories(element, histories, fieldKey);
      }
    });

    container.querySelectorAll('[data-field="model"]').forEach((input) => {
      const { provider } = steps[input.closest('.workflow-step').dataset.index];
      bindModelPicker(
        input,
        () =>
          this.stepContext.providers.find(({ id }) => id === provider).models
      );
    });
    this.refreshReferences();
    this.refreshProblems();
  },

  refreshReferences() {
    showReferences(
      this.root,
      this.workflowDraftSteps,
      this.stepContext.templates
    );
  },

  // Delegated, so it goes on working however often the steps are redrawn.
  bindWorkflowSteps() {
    const container = this.q('[data-role="workflow-steps"]');
    const indexOf = (element) =>
      Number(element.closest('.workflow-step').dataset.index);

    container.addEventListener('input', () => {
      this.syncWorkflowStepsFromDom();
      this.refreshReferences();
    });

    container.addEventListener('change', ({ target }) => {
      if (target.dataset.fill) {
        this.syncWorkflowStepsFromDom();
        this.refreshReferences();
        return;
      }
      this.changeStepField(target, indexOf(target));
    });

    container.addEventListener('click', ({ target }) => {
      const button = target.closest('button');
      if (!button) {
        return;
      }
      if (button.dataset.insert) {
        insertReference(
          button
            .closest('.workflow-step')
            .querySelector('[data-field="prompt"]'),
          button.dataset.insert
        );
      } else if (button.dataset.stepAction) {
        this.syncWorkflowStepsFromDom();
        this.changeStepOrder(button.dataset.stepAction, indexOf(button));
      } else if ('stepUndo' in button.dataset) {
        this.undoRemoveStep();
      } else if (button.dataset.role === 'generate-step-btn') {
        this.generateStepPrompt(indexOf(button), button);
      }
    });
  },

  // For the fields that decide what else the step's card shows.
  changeStepField(target, index) {
    const { field } = target.dataset;
    const step = this.workflowDraftSteps[index];

    if (field === 'outputKey') {
      this.changeOutputKey(target, index);
      return;
    }
    if (field === 'provider') {
      // Another provider's model would only fail there.
      step.model = '';
      this.stepHistories.get(step)?.delete('model');
      const model = this.q(`[data-index="${index}"] [data-field="model"]`);
      model?.closest('.workflow-field').remove();
    } else if (field !== 'type' && field !== 'templateId') {
      return;
    }

    this.syncWorkflowStepsFromDom();
    if (field === 'templateId') {
      step.fill = this.startingFill(step, index);
    }
    this.renderWorkflowSteps();
    this.focusStep(index, `[data-field="${field}"]`);
  },

  // A template picked after another step most likely works on its result:
  // its first field starts filled with that, which the user can change.
  startingFill(step, index) {
    const template = this.stepContext.templates.find(
      ({ id }) => id === step.templateId
    );
    const before = this.workflowDraftSteps[index - 1];
    const first = template && templateFields(template)[0];
    if (!before || !first || first.name === 'previous') {
      return {};
    }
    return { [first.name]: `steps.${before.outputKey}` };
  },

  // Later prompts follow the new name. Written into the fields in place:
  // redrawing here would take focus from whatever the user went on to.
  changeOutputKey(input, index) {
    const previous = input.defaultValue;
    const name = input.value.trim();
    const steps = this.workflowDraftSteps;
    // A name another step has would mix up the two steps' references for good.
    const taken = steps.some(
      ({ outputKey }, i) => i !== index && outputKey === name
    );
    if (!name || !previous || name === previous || taken) {
      return;
    }

    renameReferences(steps.slice(index + 1), previous, name);
    // A dropdown that offers the result keeps offering it, by its new name.
    this.qa(`[data-fill] option[value="steps.${previous}"]`).forEach(
      (option) => {
        option.value = `steps.${name}`;
      }
    );
    // All looked up first: writing one reads the steps back from the fields.
    const renamed = [...this.qa('.workflow-step')]
      .map((element, i) => [
        element.querySelector('[data-field="prompt"]'),
        steps[i].prompt,
      ])
      .filter(([field, prompt]) => field && field.value !== prompt);
    renamed.forEach(([field, prompt]) => writeText(field, prompt));
    input.defaultValue = name;
    this.refreshReferences();
  },

  changeStepOrder(action, index) {
    const steps = this.workflowDraftSteps;

    if (action === 'remove') {
      if (steps.length === 1) {
        Toast.show('A workflow needs at least one step', 'warning');
        return;
      }
      this.removedStep = { step: steps[index], index };
      steps.splice(index, 1);
      this.renderWorkflowSteps();
      this.q('[data-step-undo]').focus();
      return;
    }

    const target = action === 'up' ? index - 1 : index + 1;
    [steps[target], steps[index]] = [steps[index], steps[target]];
    this.removedStep = null;
    this.renderWorkflowSteps();
    // The same button on the step that moved, or its counterpart once the
    // step has reached the end of the list.
    this.focusStep(
      target,
      `[data-step-action="${action}"]`,
      '[data-step-action="up"]',
      '[data-step-action="down"]'
    );
  },

  undoRemoveStep() {
    this.syncWorkflowStepsFromDom();
    const { step, index } = this.removedStep;
    this.workflowDraftSteps.splice(index, 0, step);
    this.removedStep = null;
    this.renderWorkflowSteps();
    this.focusStep(index, '[data-step-action="remove"]');
  },
};
