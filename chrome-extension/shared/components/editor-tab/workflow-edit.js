import workflowManager from '../../library/workflow-manager.js';
import templateManager from '../../library/template-manager.js';
import aiService from '../../ai/ai-service.js';
import { downloadAsJson } from '../../helpers.js';
import { normalizeProviderId } from '../../ai/providers.js';
import {
  findWorkflowProblems,
  normalizeStep,
} from '../../library/workflow-schema.js';
import { LIMITS } from '../../constants.js';
import Toast from '../toast.js';
import { formProblemsHTML } from './form-problems.js';
import { generateButtonHTML } from './ai-generate.js';

// `uid` namespaces the label/input ids — see templateEditHTML.
export function workflowEditHTML(uid) {
  return `
    <form data-role="workflow-form">
      <div class="form-group">
        <label class="form-label" for="${uid}-wf-name">Workflow Name</label>
        <input type="text" id="${uid}-wf-name" data-role="workflow-name" class="form-input" required maxlength="${LIMITS.MAX_TEMPLATE_NAME_LENGTH}" />
      </div>

      <div class="form-group">
        <div class="form-label-group">
          <label class="form-label" for="${uid}-wf-description">Description (optional)</label>
          ${generateButtonHTML({
            role: 'generate-workflow-description-btn',
            label: 'Generate description',
            undoRole: 'undo-workflow-description-btn',
          })}
        </div>
        <input type="text" id="${uid}-wf-description" data-role="workflow-description" class="form-input" />
      </div>

      <div class="workflow-steps-header">
        <h4>Steps</h4>
        <p class="form-help">They run from top to bottom. Each one can use the results of those before it.</p>
      </div>

      <div data-role="workflow-steps" class="workflow-steps"></div>
      <button type="button" class="btn btn-secondary add-step-btn" data-role="add-step-btn">
        <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-add"></use></svg>Add step
      </button>

      <p class="workflow-inputs-summary" data-role="workflow-inputs"></p>

      ${formProblemsHTML()}

      <div class="editor-actions">
        <button type="submit" class="btn btn-primary" data-role="workflow-save-btn">Save Workflow</button>
        <button type="submit" class="btn btn-secondary" data-role="save-run-btn">Save and run</button>
      </div>
    </form>
  `;
}

export const workflowEditMethods = {
  async initWorkflowEdit() {
    if (this.id) {
      this.currentWorkflow = await workflowManager.getWorkflow(this.id);
      if (!this.currentWorkflow) {
        this.setTitle('Workflow not found');
        Toast.show(
          'This workflow no longer exists. Pick another one under Workflows.',
          'error'
        );
        return;
      }
    }

    this.setTitle(
      this.currentWorkflow
        ? `Edit: ${this.currentWorkflow.name}`
        : 'Create Workflow'
    );
    this.updateEditHeaderActions();

    if (this.currentWorkflow) {
      this.q('[data-role="workflow-name"]').value = this.currentWorkflow.name;
      this.q('[data-role="workflow-description"]').value =
        this.currentWorkflow.description || '';
    }

    // A copy all the way down: the editor changes its steps in place, and the
    // saved workflow must not change with them before it is saved.
    this.workflowDraftSteps = this.currentWorkflow
      ? structuredClone(this.currentWorkflow.steps)
      : [this.blankStep()];

    // Every template, not the panel's list, which a search may have narrowed.
    this.stepContext = {
      templates: await templateManager.getAllTemplates(),
      ...(await this.describeProviders()),
    };
    this.renderWorkflowSteps();
    this.markSaved();
    this.bindWorkflowSteps();
    this.bindProblems();
    this.bindWorkflowGenerate();

    this.q('[data-role="add-step-btn"]').addEventListener('click', () => {
      this.addWorkflowStep();
    });

    this.q('[data-role="workflow-form"]').addEventListener('submit', (e) =>
      this.handleSave(e, () => this.saveWorkflow())
    );

    this.q('[data-role="editor-duplicate-btn"]').addEventListener('click', () =>
      this.duplicateWorkflow()
    );

    this.q('[data-role="editor-export-btn"]').addEventListener('click', () =>
      this.exportWorkflow()
    );
  },

  // What a step's provider and model dropdowns need to know.
  async describeProviders() {
    const settings = await aiService.ensureSettings();
    const providers = aiService.getAvailableProviders().map((provider) => ({
      ...provider,
      hasKey: Boolean(aiService.getApiKey(provider.id, settings)),
      currentModel: aiService.resolveModel(provider.id, settings),
    }));
    const nameOf = (id) =>
      providers.find((provider) => provider.id === normalizeProviderId(id))
        .name;
    return {
      providers,
      defaultProvider: nameOf(await aiService.defaultProviderId()),
      // Agent steps send tools, which Chrome's model can't use.
      defaultForTools: nameOf(settings.provider),
    };
  },

  async duplicateWorkflow() {
    if (!this.currentWorkflow) {
      return;
    }

    try {
      // Duplicating creates a new workflow under the hood, so the side
      // panel's WORKFLOW_CREATED listener already shows a success toast.
      const copy = await workflowManager.duplicateWorkflow(
        this.currentWorkflow.id
      );
      this.warnIfUnsaved('Copied');
      this.onOpen?.('workflow', 'edit', copy.id);
    } catch (error) {
      console.error('Failed to duplicate workflow:', error);
      Toast.show(`Failed to duplicate workflow: ${error.message}`, 'error');
    }
  },

  async exportWorkflow() {
    if (!this.currentWorkflow) {
      return;
    }

    try {
      const data = await workflowManager.exportWorkflows([
        this.currentWorkflow.id,
      ]);
      const workflow = data.workflows[0];
      if (!workflow) {
        Toast.show(
          'This workflow no longer exists. Pick another one under Workflows.',
          'error'
        );
        return;
      }

      const filename = `${workflow.name
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .toLowerCase()}-workflow.json`;
      downloadAsJson(data, filename);
      Toast.show(`“${workflow.name}” saved to your downloads`, 'success');
      this.warnIfUnsaved('Exported');
    } catch (error) {
      console.error('Failed to export workflow:', error);
      Toast.show('Could not export the workflow. Try again.', 'error');
    }
  },

  readWorkflow() {
    this.syncWorkflowStepsFromDom();
    return {
      name: this.q('[data-role="workflow-name"]').value.trim(),
      description: this.q('[data-role="workflow-description"]').value.trim(),
      steps: this.workflowDraftSteps,
    };
  },

  findWorkflowProblems() {
    const workflow = this.readWorkflow();
    return findWorkflowProblems({
      ...workflow,
      steps: workflow.steps.map(normalizeStep),
    }).map(({ message, step, field }) => ({
      message,
      find:
        field &&
        (() =>
          step === undefined
            ? this.q(`[data-role="workflow-${field}"]`)
            : this.qa('.workflow-step')[step]?.querySelector(
                { tools: '.step-tool', fill: '[data-fill]' }[field] ??
                  `[data-field="${field}"]`
              )),
    }));
  },

  // The side panel's own WORKFLOW_CREATED/UPDATED listeners show the success
  // toast; the caller handles failures.
  async saveWorkflow() {
    if (this.showProblems()) {
      return false;
    }

    const data = this.readWorkflow();
    if (this.currentWorkflow) {
      this.currentWorkflow = await workflowManager.updateWorkflow(
        this.currentWorkflow.id,
        data
      );
    } else {
      this.currentWorkflow = await workflowManager.createWorkflow(data);
      this.id = this.currentWorkflow.id;
    }
    this.setTitle(`Edit: ${this.currentWorkflow.name}`);
    return true;
  },
};
