import templateManager from '../../library/template-manager.js';
import {
  descriptionPrompt,
  promptPrompt,
} from '../../library/generation-prompts.js';
import {
  bindUndoButton,
  generateButtonHTML,
  generateText,
  nameToGenerateFrom,
  writeGenerated,
} from './ai-generate.js';

// Having the AI write a template's description or prompt. `what` is which of
// the two, in messages and in the names of the elements.

export function generateButtonsHTML(what) {
  return generateButtonHTML({
    role: `generate-${what}-btn`,
    label: `Generate ${what}`,
    undoRole: what === 'description' ? 'undo-description-btn' : '',
  });
}

export const templateGenerateMethods = {
  // Has the AI write one of the fields. `what` names it in messages.
  async generate(what, prompt) {
    const button = this.q(`[data-role="generate-${what}-btn"]`);
    const text = await generateText(what, prompt, button);
    if (text === null || !this.root) {
      return;
    }
    // The prompt has an Undo button all the time, in its text tools.
    writeGenerated(
      this.q(`[data-role="template-${what}"]`),
      text,
      this.q(`[data-role="undo-${what}-btn"]`)
    );
  },

  bindGenerate() {
    this.q('[data-role="generate-description-btn"]').addEventListener(
      'click',
      () => this.generateDescription()
    );
    this.q('[data-role="generate-prompt-btn"]').addEventListener('click', () =>
      this.generatePrompt()
    );
    bindUndoButton(
      this.q('[data-role="template-description"]'),
      this.q('[data-role="undo-description-btn"]')
    );
  },

  nameToGenerateFrom() {
    return nameToGenerateFrom(
      this.q('[data-role="template-name"]'),
      'template'
    );
  },

  // What the user has written so far, which the model develops, not replaces.
  drafts() {
    return {
      description: this.q('[data-role="template-description"]').value,
      prompt: this.q('[data-role="template-prompt"]').value,
    };
  },

  async generateDescription() {
    const name = this.nameToGenerateFrom();
    if (!name) {
      return;
    }

    const others = await templateManager.getAllTemplates();
    await this.generate(
      'description',
      descriptionPrompt({ name, ...this.drafts(), others })
    );
  },

  async generatePrompt() {
    const name = this.nameToGenerateFrom();
    if (!name) {
      return;
    }

    await this.generate('prompt', promptPrompt({ name, ...this.drafts() }));
  },
};
