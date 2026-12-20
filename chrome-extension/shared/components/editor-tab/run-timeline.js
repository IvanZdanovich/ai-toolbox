import { AGENT_TOOLS } from '../../agent/agent-tools.js';
import { sanitizeText, truncateText } from '../../helpers.js';
import { RUN_STATUS } from '../../constants.js';

// The list of steps in the workflow run view, following the run as it goes.

export function formatSeconds(ms) {
  return `${Math.round(ms / 100) / 10}s`;
}

function toolLabel(name) {
  return AGENT_TOOLS[name]?.label || name;
}

export const runTimelineMethods = {
  // `results` are those of steps that are not going to run again.
  resetRunUi(workflow, results = []) {
    void this.stopShowcase();
    const timeline = this.q('[data-role="run-timeline"]');
    timeline.classList.remove('hidden');
    timeline.innerHTML = workflow.steps
      .map(
        (step, index) => `
      <div class="run-step" data-step-id="${sanitizeText(String(step.id))}">
        <span class="run-step-status" data-status="${RUN_STATUS.PENDING}" aria-hidden="true">${index + 1}</span>
        <div class="run-step-body">
          <span class="run-step-name">${sanitizeText(step.name)}</span>
          <span class="run-step-detail"></span>
        </div>
      </div>`
      )
      .join('');

    results.forEach((result) => this.showStepDone(result));

    this.q('[data-role="run-result"]').classList.add('hidden');
    this.q('[data-role="run-error"]').classList.add('hidden');
    this.q('[data-role="chat-section"]').classList.add('hidden');
  },

  updateRunStep(stepId, status, detail) {
    // Events still arrive while a closed tab's run winds down.
    if (!this.root) {
      return;
    }

    const element = [...this.qa('.run-step')].find(
      ({ dataset }) => dataset.stepId === String(stepId)
    );
    if (!element) {
      return;
    }

    // The step's number until it has come to an end; the spinner is CSS.
    const statusEl = element.querySelector('.run-step-status');
    statusEl.dataset.status = status;
    statusEl.textContent =
      { [RUN_STATUS.COMPLETED]: '✓', [RUN_STATUS.FAILED]: '✕' }[status] ??
      statusEl.textContent;

    if (detail !== undefined) {
      element.querySelector('.run-step-detail').textContent = detail;
    }
  },

  showStepDone(result) {
    this.updateRunStep(
      result.stepId,
      RUN_STATUS.COMPLETED,
      `done in ${formatSeconds(result.duration)}`
    );
    this.showStepOutput(result);
    this.showStepShowcase(result);
  },

  // What a finished step made, to be opened when wanted. The last step's is the
  // result shown below.
  showStepOutput({ stepId, output }) {
    const steps = this.root ? [...this.qa('.run-step')] : [];
    const element = steps.find(
      ({ dataset }) => dataset.stepId === String(stepId)
    );
    if (!element || !output || element === steps.at(-1)) {
      return;
    }

    const details = document.createElement('details');
    details.className = 'run-step-output';
    details.innerHTML = `
      <summary>Show what it wrote</summary>
      <div class="result-content">${sanitizeText(output)}</div>`;
    element.querySelector('.run-step-body').append(details);
  },

  /**
   * Asks, in the step's row, whether the agent may go ahead with an action,
   * such as a click that sends a form. Answers false if the run is stopped
   * or its tab closed before the user answers.
   */
  confirmAction({ step, question }) {
    const element = this.root
      ? [...this.qa('.run-step')].find(
          ({ dataset }) => dataset.stepId === String(step.id)
        )
      : null;
    const signal = this.runController?.signal;
    if (!element || signal?.aborted) {
      return Promise.resolve(false);
    }

    const ask = document.createElement('div');
    ask.className = 'run-step-ask';
    ask.setAttribute('role', 'group');
    ask.setAttribute('aria-label', 'The agent asks to go ahead');
    ask.innerHTML = `
      <p class="run-step-question" tabindex="-1">${sanitizeText(question)}</p>
      <div class="run-step-ask-actions">
        <button type="button" class="btn btn-small btn-primary" data-answer="allow">Allow</button>
        <button type="button" class="btn btn-small btn-secondary" data-answer="deny">Don't allow</button>
      </div>`;
    element.querySelector('.run-step-body').append(ask);
    this.updateRunStep(step.id, RUN_STATUS.RUNNING, 'waiting for you…');
    ask.querySelector('.run-step-question').focus();

    return new Promise((resolve) => {
      const answer = (allowed) => {
        signal?.removeEventListener('abort', stopped);
        ask.remove();
        resolve(allowed);
      };
      const stopped = () => answer(false);
      signal?.addEventListener('abort', stopped, { once: true });
      ask.addEventListener('click', (event) => {
        const choice = event.target.closest('[data-answer]')?.dataset.answer;
        if (choice) {
          answer(choice === 'allow');
        }
      });
    });
  },

  handleRunEvent(event) {
    switch (event.type) {
      case 'step-start':
        this.updateRunStep(event.step.id, RUN_STATUS.RUNNING, 'working…');
        break;
      case 'step-complete':
        this.showStepDone(event.result);
        break;
      case 'step-error':
        // Stopping is not the step's failure.
        if (this.runController?.signal.aborted) {
          this.updateRunStep(event.step.id, RUN_STATUS.PENDING, 'stopped');
        } else {
          this.updateRunStep(
            event.step.id,
            RUN_STATUS.FAILED,
            event.result.error
          );
        }
        break;
      case 'agent-iteration':
        this.updateRunStep(
          event.step.id,
          RUN_STATUS.RUNNING,
          `thinking, round ${event.iteration} of up to ${event.maxIterations}…`
        );
        break;
      case 'request-wait':
        this.updateRunStep(
          event.step.id,
          RUN_STATUS.RUNNING,
          `the AI provider is busy — trying again in ${Math.ceil(event.ms / 1000)} s`
        );
        break;
      case 'tool-call':
        this.updateRunStep(
          event.step.id,
          RUN_STATUS.RUNNING,
          `${toolLabel(event.tool)}…`
        );
        break;
      case 'tool-error':
        this.updateRunStep(
          event.step.id,
          RUN_STATUS.RUNNING,
          `“${toolLabel(event.tool)}” failed: ${truncateText(event.error, 80)}`
        );
        break;
    }
  },
};
