import templateManager from '../../library/template-manager.js';
import { downloadAsJson, findTemplateProblems } from '../../helpers.js';
import { EXTENSION_VERSION, LIMITS } from '../../constants.js';
import { textToolsHTML } from '../text-editing.js';
import Toast from '../toast.js';
import { formProblemsHTML } from './form-problems.js';
import { generateButtonsHTML } from './template-generate.js';

// `uid` is the owning editor tab's id. Several editors can be open at once,
// so every label/input pairing has to be namespaced or the `for` attributes
// collide and all of them resolve to the first tab's fields.
export function templateEditHTML(uid) {
  return `
    <form data-role="template-form">
      <div class="form-group">
        <label class="form-label" for="${uid}-name">Template Name</label>
        <input type="text" id="${uid}-name" data-role="template-name" class="form-input" required maxlength="${LIMITS.MAX_TEMPLATE_NAME_LENGTH}" />
      </div>

      <div class="form-group">
        <div class="form-label-group">
          <label class="form-label" for="${uid}-description">Description (optional)</label>
          ${generateButtonsHTML('description')}
        </div>
        <input type="text" id="${uid}-description" data-role="template-description" class="form-input" />
      </div>

      <div class="form-group">
        <div class="form-label-group">
          <label class="form-label" for="${uid}-prompt">Prompt</label>
          ${generateButtonsHTML('prompt')}
        </div>
        <p class="form-help" id="${uid}-prompt-help">Put {braces} around what changes from run to run, like {topic}.</p>
        <textarea id="${uid}-prompt" aria-describedby="${uid}-prompt-help ${uid}-prompt-length" data-role="template-prompt" class="form-textarea" required rows="6"></textarea>
        ${textToolsHTML('Prompt')}
        <p class="form-help hidden" id="${uid}-prompt-length" data-role="prompt-length"></p>
        <div data-role="prompt-references" class="step-references"></div>
      </div>

      <div data-role="template-variables" class="template-variables"></div>

      ${formProblemsHTML()}

      <div class="editor-actions">
        <button type="submit" class="btn btn-primary" data-role="template-save-btn">Save Template</button>
        <button type="submit" class="btn btn-secondary" data-role="save-run-btn">Save and run</button>
      </div>
    </form>
  `;
}

export const templateEditMethods = {
  async initTemplateEdit() {
    if (this.id) {
      this.currentTemplate = await templateManager.getTemplate(this.id);
      if (!this.currentTemplate) {
        this.setTitle('Template not found');
        Toast.show(
          'This template no longer exists. Pick another one under Templates.',
          'error'
        );
        return;
      }
    }

    this.setTitle(
      this.currentTemplate
        ? `Edit: ${this.currentTemplate.name}`
        : 'Create Template'
    );
    this.updateEditHeaderActions();

    if (this.currentTemplate) {
      this.q('[data-role="template-name"]').value = this.currentTemplate.name;
      this.q('[data-role="template-description"]').value =
        this.currentTemplate.description || '';
      this.q('[data-role="template-prompt"]').value =
        this.currentTemplate.prompt;
    }

    // Everything known about each variable, kept while the prompt is edited: a
    // name half way through being retyped is a different variable, and what was
    // entered for the old one has to survive that.
    this.variableDetails = new Map(
      (this.currentTemplate?.inputs || []).map((input) => [input.name, input])
    );
    this.variableHistories = new Map();
    this.updateTemplateVariables(this.currentTemplate?.prompt || '');
    this.markSaved();

    this.q('[data-role="template-prompt"]').addEventListener('input', (e) => {
      this.updateTemplateVariables(e.target.value);
    });
    this.bindTemplateVariables();
    this.bindGenerate();
    this.bindProblems();

    this.q('[data-role="template-form"]').addEventListener('submit', (e) =>
      this.handleSave(e, () => this.saveTemplate())
    );

    this.q('[data-role="editor-duplicate-btn"]').addEventListener('click', () =>
      this.duplicateTemplate()
    );

    this.q('[data-role="editor-export-btn"]').addEventListener('click', () =>
      this.exportTemplate()
    );
  },

  async duplicateTemplate() {
    if (!this.currentTemplate) {
      return;
    }

    try {
      // Duplicating creates a new template under the hood, so the side
      // panel's TEMPLATE_CREATED listener already shows a success toast.
      const copy = await templateManager.duplicateTemplate(
        this.currentTemplate.id
      );
      this.warnIfUnsaved('Copied');
      this.onOpen?.('template', 'edit', copy.id);
    } catch (error) {
      console.error('Failed to duplicate template:', error);
      Toast.show(`Failed to duplicate template: ${error.message}`, 'error');
    }
  },

  async exportTemplate() {
    if (!this.currentTemplate) {
      return;
    }

    try {
      const exportData = {
        templates: [this.currentTemplate],
        exportedAt: new Date().toISOString(),
        version: EXTENSION_VERSION,
      };

      const filename = `${this.currentTemplate.name
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .toLowerCase()}-template.json`;
      downloadAsJson(exportData, filename);
      Toast.show(
        `“${this.currentTemplate.name}” saved to your downloads`,
        'success'
      );
      this.warnIfUnsaved('Exported');
    } catch (error) {
      console.error('Failed to export template:', error);
      Toast.show('Could not export the template. Try again.', 'error');
    }
  },

  // The side panel's own TEMPLATE_CREATED/UPDATED listeners show the success
  // toast; the caller handles failures.
  async saveTemplate() {
    if (this.showProblems()) {
      return false;
    }

    const templateData = this.readTemplate();
    if (this.currentTemplate) {
      this.currentTemplate = await templateManager.updateTemplate(
        this.currentTemplate.id,
        templateData
      );
    } else {
      this.currentTemplate = await templateManager.createTemplate(templateData);
      this.id = this.currentTemplate.id;
    }
    this.setTitle(`Edit: ${this.currentTemplate.name}`);
    return true;
  },

  readTemplate() {
    const value = (role) => this.q(`[data-role="template-${role}"]`).value;
    return {
      name: value('name').trim(),
      description: value('description').trim(),
      prompt: value('prompt').trim(),
      inputs: this.readTemplateVariables(),
    };
  },

  findTemplateProblems() {
    return findTemplateProblems(this.readTemplate()).map(
      ({ message, field }) => ({
        message,
        find: () => this.q(`[data-role="template-${field}"]`),
      })
    );
  },
};
