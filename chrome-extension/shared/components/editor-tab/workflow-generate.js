import workflowManager from '../../library/workflow-manager.js';
import {
  stepPromptPrompt,
  workflowDescriptionPrompt,
} from '../../library/workflow-generation-prompts.js';
import { AGENT_TOOLS } from '../../agent/agent-tools.js';
import { WORKFLOW_STEP_TYPES } from '../../constants.js';
import {
  bindUndoButton,
  generateText,
  nameToGenerateFrom,
  writeGenerated,
} from './ai-generate.js';

// Having the AI write a workflow's description, or the prompt or goal of one
// of its steps. What is already written is sent as a draft to develop.

const TOOLS = Object.values(AGENT_TOOLS).map(({ name, description }) => ({
  name,
  description,
}));

export const workflowGenerateMethods = {
  bindWorkflowGenerate() {
    this.q('[data-role="generate-workflow-description-btn"]').addEventListener(
      'click',
      () => this.generateWorkflowDescription()
    );
    bindUndoButton(
      this.q('[data-role="workflow-description"]'),
      this.q('[data-role="undo-workflow-description-btn"]')
    );
  },

  async generateWorkflowDescription() {
    const name = nameToGenerateFrom(
      this.q('[data-role="workflow-name"]'),
      'workflow'
    );
    if (!name) {
      return;
    }

    const workflow = this.readWorkflow();
    const others = await workflowManager.getAllWorkflows();
    const text = await generateText(
      'description',
      workflowDescriptionPrompt({ ...workflow, name, others }),
      this.q('[data-role="generate-workflow-description-btn"]')
    );
    if (text === null || !this.root) {
      return;
    }
    writeGenerated(
      this.q('[data-role="workflow-description"]'),
      text,
      this.q('[data-role="undo-workflow-description-btn"]')
    );
  },

  // The step's own text tools hold the Undo for what this writes.
  async generateStepPrompt(index, button) {
    const workflow = this.readWorkflow();
    if (
      !nameToGenerateFrom(this.q('[data-role="workflow-name"]'), 'workflow')
    ) {
      return;
    }
    const step = workflow.steps[index];
    const what = step.type === WORKFLOW_STEP_TYPES.AGENT ? 'goal' : 'prompt';
    const text = await generateText(
      what,
      stepPromptPrompt({
        workflow,
        steps: workflow.steps,
        index,
        tools: TOOLS,
      }),
      button
    );
    // The steps may have been redrawn, or the step removed, meanwhile.
    const field = this.root?.querySelector(
      `.workflow-step[data-index="${index}"] [data-field="prompt"]`
    );
    if (text === null || !field) {
      return;
    }
    writeGenerated(field, text);
    this.syncWorkflowStepsFromDom();
    this.refreshReferences();
  },
};
