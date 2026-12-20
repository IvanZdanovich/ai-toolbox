import storage from '../storage/storage.js';
import { EventEmitter } from '../event-emitter.js';
import {
  generateId,
  oneAtATime,
  suffixName,
  validateTemplate,
  extractVariables,
  variableLabel,
  variablePlaceholder,
} from '../helpers.js';
import { LIMITS, EVENTS, EXTENSION_VERSION } from '../constants.js';
import { DEFAULT_TEMPLATES } from './default-templates.js';

// Builds the input descriptors for a prompt's variables, preferring any
// caller-supplied input metadata over the generated defaults.
function buildInputs(prompt, customInputs) {
  if (customInputs && Array.isArray(customInputs)) {
    return customInputs.map((input) => ({
      name: input.name,
      label: input.label || variableLabel(input.name),
      placeholder: input.placeholder || variablePlaceholder(input.name),
      defaultValue: input.defaultValue || '',
    }));
  }

  return extractVariables(prompt).map((variable) => ({
    name: variable,
    label: variableLabel(variable),
    placeholder: variablePlaceholder(variable),
  }));
}

class TemplateManager extends EventEmitter {
  constructor() {
    super();
    // Changes run one at a time, so each starts from the list the last one
    // saved, and a failed save leaves the list as it was.
    this.inTurn = oneAtATime();
    this.templates = [];
    this.initialized = false;
  }

  async init() {
    if (this.initialized) {
      return;
    }

    // Share one in-flight load, so concurrent callers can't each seed the
    // default templates.
    this.initPromise ??= (async () => {
      try {
        this.templates = await storage.getTemplates();
        await this.seedDefaultTemplates();
        this.initialized = true;
      } catch (error) {
        console.error('Failed to initialize TemplateManager:', error);
      } finally {
        this.initPromise = null;
      }
    })();
    return this.initPromise;
  }

  async seedDefaultTemplates() {
    // Check if default templates have already been seeded
    const alreadySeeded = await storage.getTemplatesSeeded();
    if (alreadySeeded) {
      return;
    }

    // Only seed if this is truly the first time (no templates and not seeded before).
    // Record the flag either way, so emptying the list later can't re-seed.
    if (this.templates.length > 0) {
      await storage.setTemplatesSeeded(true);
      return;
    }

    const now = new Date().toISOString();
    const defaultTemplates = DEFAULT_TEMPLATES.map((template) => ({
      id: generateId(),
      ...template,
      createdAt: now,
      updatedAt: now,
    }));

    this.templates = defaultTemplates;
    await storage.setTemplates(this.templates, { share: false });
    await storage.setTemplatesSeeded(true);
  }

  // Saving writes the whole list, so it must never start from one that could
  // not be read.
  async requireLoaded() {
    await this.init();
    if (!this.initialized) {
      throw new Error(
        'Your saved templates could not be read, so nothing was changed. Reopen AI Toolbox and try again.'
      );
    }
  }

  // Re-reads templates from storage into memory, for when another page
  // (e.g. the editor tab) has changed them.
  async refresh() {
    this.templates = await storage.getTemplates();
  }

  async getAllTemplates() {
    if (!this.initialized) {
      await this.init();
    }
    return [...this.templates];
  }

  async getTemplate(id) {
    if (!this.initialized) {
      await this.init();
    }
    return this.templates.find((template) => template.id === id);
  }

  // The list is replaced only once Chrome has stored the new one.
  async save(next, failure) {
    if (!(await storage.setTemplates(next))) {
      throw new Error(failure);
    }
    this.templates = next;
  }

  createTemplate(templateData) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const errors = validateTemplate(templateData);
      if (errors.length > 0) {
        throw new Error(errors.join(', '));
      }

      if (this.templates.length >= LIMITS.MAX_TEMPLATES) {
        throw new Error(
          `Maximum number of templates (${LIMITS.MAX_TEMPLATES}) reached`
        );
      }

      const template = {
        id: generateId(),
        name: templateData.name.trim(),
        description: templateData.description?.trim() || '',
        prompt: templateData.prompt.trim(),
        inputs: buildInputs(templateData.prompt, templateData.inputs),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await this.save(
        [...this.templates, template],
        'Failed to save template — storage quota may be full'
      );
      this.emit(EVENTS.TEMPLATE_CREATED, template);
      return template;
    });
  }

  updateTemplate(id, updates) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const index = this.templates.findIndex((template) => template.id === id);
      if (index === -1) {
        throw new Error('Template not found');
      }

      const updatedTemplate = {
        ...this.templates[index],
        ...updates,
        id,
        updatedAt: new Date().toISOString(),
      };

      const errors = validateTemplate(updatedTemplate);
      if (errors.length > 0) {
        throw new Error(errors.join(', '));
      }

      if (updatedTemplate.prompt !== this.templates[index].prompt) {
        updatedTemplate.inputs = buildInputs(
          updatedTemplate.prompt,
          updates.inputs
        );
      }

      await this.save(
        this.templates.with(index, updatedTemplate),
        'Failed to save template — storage quota may be full'
      );

      this.emit(EVENTS.TEMPLATE_UPDATED, updatedTemplate);
      return updatedTemplate;
    });
  }

  deleteTemplate(id) {
    return this.inTurn(async () => {
      await this.requireLoaded();

      const index = this.templates.findIndex((template) => template.id === id);
      if (index === -1) {
        throw new Error('Template not found');
      }

      const deletedTemplate = this.templates[index];
      await this.save(
        this.templates.toSpliced(index, 1),
        'Failed to delete template — storage write failed'
      );

      this.emit(EVENTS.TEMPLATE_DELETED, deletedTemplate);
      return deletedTemplate;
    });
  }

  async duplicateTemplate(id) {
    if (!this.initialized) {
      await this.init();
    }

    const original = this.templates.find((template) => template.id === id);
    if (!original) {
      throw new Error('Template not found');
    }

    const duplicate = {
      ...original,
      id: generateId(),
      name: suffixName(original.name, ' (Copy)'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return await this.createTemplate(duplicate);
  }

  async exportTemplates() {
    if (!this.initialized) {
      await this.init();
    }

    return {
      templates: this.templates,
      exportedAt: new Date().toISOString(),
      version: EXTENSION_VERSION,
    };
  }

  async importTemplates(data) {
    if (!this.initialized) {
      await this.init();
    }

    if (!data.templates || !Array.isArray(data.templates)) {
      throw new Error('Invalid import data format');
    }

    const importedTemplates = [];
    const errors = [];
    // The id each template had in the file -> the one it has now, so workflows
    // from the same file can be pointed at it.
    const ids = new Map();

    for (const templateData of data.templates) {
      try {
        const nameTaken = this.templates.some(
          ({ name }) => name === templateData.name
        );
        const template = await this.createTemplate({
          ...templateData,
          name: nameTaken
            ? suffixName(templateData.name, ' (Imported)')
            : templateData.name,
        });
        importedTemplates.push(template);
        ids.set(templateData.id, template.id);
      } catch (error) {
        errors.push(
          `Failed to import "${templateData.name}": ${error.message}`
        );
      }
    }

    return {
      imported: importedTemplates,
      errors,
      ids,
    };
  }

  async searchTemplates(query) {
    if (!this.initialized) {
      await this.init();
    }

    if (!query || query.trim().length === 0) {
      return [...this.templates];
    }

    const searchTerm = query.toLowerCase().trim();

    return this.templates.filter(
      (template) =>
        template.name.toLowerCase().includes(searchTerm) ||
        template.description.toLowerCase().includes(searchTerm) ||
        template.prompt.toLowerCase().includes(searchTerm)
    );
  }
}

const templateManager = new TemplateManager();
export default templateManager;
