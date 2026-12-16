import workflowManager from '../../library/workflow-manager.js';
import {
  describeWorkflowInputs,
  normalizeStep,
} from '../../library/workflow-schema.js';
import templateManager from '../../library/template-manager.js';
import agentRuntime from '../../agent/agent-runtime.js';
import { copyToClipboard, sanitizeText } from '../../helpers.js';
import { EVENTS, HISTORY_STATUS } from '../../constants.js';
import {
  loadHistories,
  saveHistories,
  textToolsHTML,
} from '../text-editing.js';
import Toast from '../toast.js';
import { signalBusy } from '../assistant/assistant-signals.js';
import { formatSeconds } from './run-timeline.js';
import {
  BROWSER_PERMISSION,
  askForSiteAccess,
  assertIncognitoBrowsing,
  workflowNeedsBrowser,
  workflowNeedsSites,
} from '../../site-access.js';

export function workflowRunHTML() {
  return `
    <form data-role="run-form">
      <p data-role="run-description" class="form-help run-description"></p>
      <div data-role="run-inputs" class="execute-inputs"></div>

      <div class="editor-actions">
        <button type="button" class="btn btn-danger hidden" data-role="run-stop-btn">Stop</button>
        <button type="button" class="btn btn-primary hidden" data-role="run-continue-btn"></button>
        <button type="submit" class="btn btn-primary" data-role="run-start-btn">Run Workflow</button>
      </div>
      <p data-role="run-continue-note" class="form-help hidden"></p>

      <div data-role="run-error" class="execute-error hidden" role="alert">
        <p class="error-message"></p>
      </div>

      <!-- Steps land one at a time over a long run; polite queues them behind
           whatever the user is reading instead of interrupting per step. -->
      <div data-role="run-timeline" class="run-timeline hidden" aria-live="polite"></div>

      <div data-role="run-result" class="execute-result hidden" aria-live="polite">
        <div class="result-header">
          <h3>Result</h3>
          <button type="button" class="btn btn-small btn-secondary" data-role="copy-run-result-btn">Copy</button>
        </div>
        <div data-role="run-result-content" class="result-content"></div>
        <div data-role="run-result-meta" class="result-meta"></div>
      </div>
    </form>
  `;
}

function finishedStepsUnchanged(resume, workflow) {
  const shape = (step, index) =>
    step && JSON.stringify(normalizeStep(step, index));
  return (
    workflow.steps.length > resume.steps.length &&
    resume.steps.every(
      (_, index) =>
        shape(workflow.steps[index], index) ===
        shape(resume.workflow.steps[index], index)
    )
  );
}

export const workflowRunMethods = {
  async initWorkflowRun() {
    this.currentWorkflow = this.id
      ? await workflowManager.getWorkflow(this.id)
      : null;

    if (!this.currentWorkflow) {
      this.setTitle('Workflow not found');
      Toast.show(
        'This workflow no longer exists. Pick another one under Workflows.',
        'error'
      );
      return;
    }

    this.offerEdit();
    await this.showRunWorkflow(this.prefillInputs);
    this.resetRunUi(this.currentWorkflow);

    // Edited meanwhile, most likely to mend the step that failed.
    this.stopFollowing = workflowManager.on(
      EVENTS.WORKFLOW_UPDATED,
      (workflow) => {
        if (workflow.id === this.id) {
          void this.followWorkflow(workflow);
        }
      }
    );

    this.q('[data-role="run-form"]').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.runWorkflow();
    });

    this.q('[data-role="run-continue-btn"]').addEventListener('click', () => {
      void this.runWorkflow(this.resume);
    });

    // Whether there is anything to continue depends on what is typed here.
    this.q('[data-role="run-inputs"]').addEventListener('input', () =>
      this.showRunButtons()
    );

    this.q('[data-role="run-stop-btn"]').addEventListener('click', () => {
      this.runController?.abort();
    });

    this.q('[data-role="copy-run-result-btn"]').addEventListener(
      'click',
      () => {
        const content = this.q('[data-role="run-result-content"]').textContent;
        copyToClipboard(content)
          .then(() => Toast.show('Result copied to clipboard', 'success'))
          .catch(() =>
            Toast.show(
              'Could not copy the result. Select it and copy it yourself.',
              'error'
            )
          );
      }
    );
  },

  // The workflow's name, description and one field per input, filled from
  // `values`.
  async showRunWorkflow(values) {
    const workflow = this.currentWorkflow;
    const fields = describeWorkflowInputs(
      workflow,
      await templateManager.getAllTemplates()
    );
    if (!this.root) {
      return;
    }

    this.setTitle(`Run: ${workflow.name}`);
    this.q('[data-role="run-description"]').textContent =
      workflow.description || '';
    const container = this.q('[data-role="run-inputs"]');
    const histories = new Map();
    saveHistories(container, histories, ({ name }) => name);
    container.innerHTML =
      fields.length > 0
        ? fields
            .map((field) => {
              const name = sanitizeText(field.name);
              const value = values?.[field.name] ?? field.defaultValue;
              return `
        <div class="form-group">
          <label class="form-label" for="${this.uid}-in-${name}">${sanitizeText(field.label)}</label>
          <textarea name="${name}"
            class="form-textarea" rows="2"
            id="${this.uid}-in-${name}"
            placeholder="${sanitizeText(field.placeholder)}">${sanitizeText(String(value))}</textarea>
          ${textToolsHTML(field.label)}
        </div>`;
            })
            .join('')
        : '<p>This workflow takes no inputs — just run it.</p>';
    loadHistories(container, histories, ({ name }) => name);
  },

  // A run under way finishes with the workflow it was started with.
  async followWorkflow(workflow) {
    if (this.runController) {
      this.changedWorkflow = workflow;
      return;
    }

    this.currentWorkflow = workflow;
    try {
      await this.showRunWorkflow(this.readRunInputs());
    } catch (error) {
      console.error('Failed to show the edited workflow:', error);
    }
    if (!this.root) {
      return;
    }

    if (this.resume && !finishedStepsUnchanged(this.resume, workflow)) {
      this.resume = null;
    }
    // A result already there is still the result of that run.
    if (this.q('[data-role="run-result"]').classList.contains('hidden')) {
      this.resetRunUi(workflow, this.resume?.steps);
    }
    this.showRunButtons();
  },

  readRunInputs() {
    return Object.fromEntries(
      new FormData(this.q('[data-role="run-form"]')).entries()
    );
  },

  // What an interrupted run needs to go on later, or null if nothing was
  // finished and it might as well start again.
  async keepForContinuing(workflow, inputs, resume) {
    if (!resume?.steps.length) {
      return null;
    }
    const used = describeWorkflowInputs(
      { steps: workflow.steps.slice(0, resume.steps.length) },
      await templateManager.getAllTemplates()
    );
    return { ...resume, workflow, inputs, usedInputs: used };
  },

  // Run; then Stop; then Restart, beside Continue if some steps were finished.
  showRunButtons(running = Boolean(this.runController)) {
    const startBtn = this.q('[data-role="run-start-btn"]');
    const stopBtn = this.q('[data-role="run-stop-btn"]');
    const continueBtn = this.q('[data-role="run-continue-btn"]');
    const note = this.q('[data-role="run-continue-note"]');
    const focused = document.activeElement;

    const resume = running ? null : this.resume;
    const inputs = this.readRunInputs();
    const changed = resume?.usedInputs.find(
      ({ name }) => inputs[name] !== resume.inputs[name]
    );
    const canContinue = Boolean(resume && !changed);

    const idleLabel = this.hasRun ? 'Restart' : 'Run Workflow';
    this.showRunning(
      startBtn,
      stopBtn,
      running,
      running ? 'Running…' : idleLabel
    );
    startBtn.classList.toggle('btn-primary', !canContinue);
    startBtn.classList.toggle('btn-secondary', canContinue);
    continueBtn.classList.toggle('hidden', !canContinue);

    note.classList.toggle('hidden', !resume);
    if (resume) {
      const count = resume.steps.length;
      continueBtn.textContent = `Continue from step ${count + 1}`;
      note.textContent = changed
        ? `“${changed.label}” is not what the finished steps were given, so the run has to start again.`
        : `Continue keeps what ${count === 1 ? 'step 1' : `steps 1 to ${count}`} wrote. To change a step first, press Edit and save.`;
    }

    // Focus goes from a button that is now gone to the one in its place.
    if (running && focused === continueBtn) {
      stopBtn.focus();
    } else if (canContinue && focused === stopBtn) {
      continueBtn.focus();
    }
  },

  // From the start, or going on from `resume`.
  async runWorkflow(resume = null) {
    const workflow = this.currentWorkflow;
    if (!workflow || this.runController) {
      return;
    }

    const inputs = this.readRunInputs();
    const errorEl = this.q('[data-role="run-error"]');
    const resultEl = this.q('[data-role="run-result"]');

    const controller = new AbortController();
    this.runController = controller;
    signalBusy(true);
    this.resume = null;
    this.hasRun = true;
    this.runEntryId = null;
    this.resetRunUi(workflow, resume?.steps);
    this.showRunButtons();

    try {
      // First, while Chrome still counts the click that started the run.
      if (workflowNeedsSites(workflow)) {
        await askForSiteAccess(
          undefined,
          workflowNeedsBrowser(workflow) ? [BROWSER_PERMISSION] : []
        );
      }
      await assertIncognitoBrowsing(workflow);
      const run = await agentRuntime.runWorkflow(workflow, inputs, {
        signal: controller.signal,
        resume,
        onEvent: (event) => this.handleRunEvent(event),
        confirm: (request) => {
          Toast.show(
            `“${workflow.name}” is waiting for you to allow a step`,
            'warning'
          );
          return this.confirmAction(request);
        },
      });

      const entry = await this.recordRun(
        workflow.id,
        `${workflow.name} (workflow)`,
        inputs,
        run.output,
        HISTORY_STATUS.COMPLETED,
        run.duration
      );
      if (!this.root) {
        return;
      }

      this.q('[data-role="run-result-content"]').textContent = run.output;
      this.q('[data-role="run-result-meta"]').innerHTML = `
        <span>Steps: ${run.steps.length}</span>
        <span>Duration: ${formatSeconds(run.duration)}</span>
      `;
      resultEl.classList.remove('hidden');

      Toast.show(`“${workflow.name}” is done`, 'success');

      const inputEntries = Object.entries(inputs);
      const inputsSummary = inputEntries.length
        ? inputEntries.map(([name, value]) => `${name}: ${value}`).join('\n')
        : '(no inputs)';
      this.initChatThread([
        {
          role: 'system',
          content: `You just ran the workflow "${workflow.name}". Its inputs and result follow. Answer the follow-up questions from them. When a question needs something they do not hold, say so before you answer from general knowledge.`,
        },
        { role: 'user', content: `Workflow inputs:\n${inputsSummary}` },
        { role: 'assistant', content: run.output },
      ]);
      this.runEntryId = entry?.id ?? null;
      void this.keepRunConversation();
    } catch (error) {
      const stopped = controller.signal.aborted;
      if (!stopped) {
        console.error('Workflow run failed:', error);
      }
      this.resume = await this.keepForContinuing(
        workflow,
        inputs,
        error.resume
      );

      await this.recordRun(
        workflow.id,
        `${workflow.name} (workflow)`,
        inputs,
        '',
        stopped ? HISTORY_STATUS.CANCELLED : HISTORY_STATUS.FAILED,
        0,
        stopped ? '' : error.message
      );
      if (!this.root) {
        return;
      }

      errorEl.querySelector('.error-message').textContent = stopped
        ? 'Run stopped.'
        : error.message;
      errorEl.classList.remove('hidden');
    } finally {
      this.runController = null;
      signalBusy(false);
      if (this.root) {
        this.showRunButtons();
        if (this.changedWorkflow) {
          void this.followWorkflow(this.changedWorkflow);
          this.changedWorkflow = null;
        }
      }
    }
  },
};
