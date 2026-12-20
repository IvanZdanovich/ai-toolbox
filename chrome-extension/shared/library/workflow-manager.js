import storage from '../storage/storage.js';
import { EventEmitter } from '../event-emitter.js';
import { generateId, oneAtATime, suffixName } from '../helpers.js';
import { LIMITS, EVENTS, EXTENSION_VERSION } from '../constants.js';
import { DEFAULT_WORKFLOWS } from './default-workflows.js';
import { normalizeStep, validateWorkflow } from './workflow-schema.js';

class WorkflowManager extends EventEmitter {
  constructor() {
    super();
    // Changes run one at a time, so each starts from the list the last one
    // saved, and a failed save leaves the list as it was.
    this.inTurn = oneAtATime();
    this.workflows = [];
    this.initialized = false;
    this.initPromise = null;
  }

  async init() {
    if (this.initialized) {
      return;
    }

    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          this.workflows = await storage.getWorkflows();
          await this.seedDefaultWorkflows();
          this.initialized = true;
        } catch (error) {
          console.error('Failed to initialize WorkflowManager:', error);
        } finally {
          this.initPromise = null;
        }
      })();
    }

    return this.initPromise;
  }

  async seedDefaultWorkflows() {
    if (await storage.getWorkflowsSeeded()) {
      return;
    }

    // Record the flag either way, so emptying the list later can't re-seed.
    if (this.workflows.length > 0) {
      await storage.setWorkflowsSeeded(true);
      return;
    }

    const now = new Date().toISOString();
    const defaults = DEFAULT_WORKFLOWS.map((workflow) => ({
      id: generateId(),
      ...workflow,
      // Its position names a step that has no name.
      steps: workflow.steps.map((step, index) => normalizeStep(step, index)),
      createdAt: now,
      updatedAt: now,
    }));

    this.workflows = defaults;
    await storage.setWorkflows(this.workflows, { share: false });
    await storage.setWorkflowsSeeded(true);
  }

  // Saving writes the whole list, so it must never start from one that could
  // not be read.
  async requireLoaded() {
    await this.init();
    if (!this.initialized) {
      throw new Error(
        'Your saved workflows could not be read, so nothing was changed. Reopen AI Toolbox and try again.'
      );
    }
  }

  // Re-reads workflows from storage into memory, for when another page
  // (e.g. the editor tab) has changed them.
  async refresh() {
    this.workflows = await storage.getWorkflows();
  }

  async getAllWorkflows() {
    if (!this.initialized) {
      await this.init();
    }
    return [...this.workflows];
  }

  async getWorkflow(id) {
    if (!this.initialized) {
      await this.init();
    }
    return this.workflows.find((workflow) => workflow.id === id);
  }

  // The list is replaced only once Chrome has stored the new one.
  async save(next, failure) {
    if (!(await storage.setWorkflows(next))) {
      throw new Error(failure);
    }
    this.workflows = next;
  }

  createWorkflow(data) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const workflow = {
        id: generateId(),
        name: (data.name || '').trim(),
        description: (data.description || '').trim(),
        steps: (data.steps || []).map(normalizeStep),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const errors = validateWorkflow(workflow);
      if (errors.length > 0) {
        throw new Error(errors.join(', '));
      }

      if (this.workflows.length >= LIMITS.MAX_WORKFLOWS) {
        throw new Error(
          `Maximum number of workflows (${LIMITS.MAX_WORKFLOWS}) reached`
        );
      }

      await this.save(
        [...this.workflows, workflow],
        'Failed to save workflow — storage quota may be full'
      );

      this.emit(EVENTS.WORKFLOW_CREATED, workflow);
      return workflow;
    });
  }

  updateWorkflow(id, updates) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const index = this.workflows.findIndex((workflow) => workflow.id === id);
      if (index === -1) {
        throw new Error('Workflow not found');
      }

      const updated = {
        ...this.workflows[index],
        ...updates,
        id,
        updatedAt: new Date().toISOString(),
      };

      if (updates.steps) {
        updated.steps = updates.steps.map(normalizeStep);
      }

      const errors = validateWorkflow(updated);
      if (errors.length > 0) {
        throw new Error(errors.join(', '));
      }

      await this.save(
        this.workflows.with(index, updated),
        'Failed to save workflow — storage quota may be full'
      );

      this.emit(EVENTS.WORKFLOW_UPDATED, updated);
      return updated;
    });
  }

  deleteWorkflow(id) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const index = this.workflows.findIndex((workflow) => workflow.id === id);
      if (index === -1) {
        throw new Error('Workflow not found');
      }

      const deleted = this.workflows[index];
      await this.save(
        this.workflows.toSpliced(index, 1),
        'Failed to delete workflow — storage write failed'
      );

      this.emit(EVENTS.WORKFLOW_DELETED, deleted);
      return deleted;
    });
  }

  async duplicateWorkflow(id) {
    const original = await this.getWorkflow(id);
    if (!original) {
      throw new Error('Workflow not found');
    }

    return this.createWorkflow({
      ...original,
      name: suffixName(original.name, ' (Copy)'),
      // Fresh ids, so editing the copy can't touch the original's steps.
      steps: original.steps.map((step) => ({ ...step, id: undefined })),
    });
  }

  async searchWorkflows(query) {
    if (!this.initialized) {
      await this.init();
    }

    if (!query || query.trim().length === 0) {
      return [...this.workflows];
    }

    const term = query.toLowerCase().trim();
    return this.workflows.filter(
      (workflow) =>
        workflow.name.toLowerCase().includes(term) ||
        workflow.description.toLowerCase().includes(term) ||
        workflow.steps.some((step) =>
          (step.prompt || '').toLowerCase().includes(term)
        )
    );
  }

  async exportWorkflows(ids) {
    const all = await this.getAllWorkflows();
    return {
      workflows: ids ? all.filter((w) => ids.includes(w.id)) : all,
      exportedAt: new Date().toISOString(),
      version: EXTENSION_VERSION,
    };
  }

  // `templateIds` maps a template's id in the file to the id it was given here.
  async importWorkflows(data, { templateIds = new Map() } = {}) {
    if (!data.workflows || !Array.isArray(data.workflows)) {
      throw new Error('Invalid import data format');
    }

    const imported = [];
    const errors = [];

    for (const candidate of data.workflows) {
      try {
        const steps = (candidate.steps || []).map((step) => ({
          ...step,
          templateId: templateIds.get(step.templateId) ?? step.templateId,
        }));
        imported.push(await this.createWorkflow({ ...candidate, steps }));
      } catch (error) {
        errors.push(`Failed to import "${candidate.name}": ${error.message}`);
      }
    }

    return { imported, errors };
  }
}

const workflowManager = new WorkflowManager();
export default workflowManager;
