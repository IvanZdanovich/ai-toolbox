import aiService from '../../ai/ai-service.js';
import { LIMITS } from '../../constants.js';
import { AI_PROVIDERS, normalizeProviderId } from '../../ai/providers.js';
import { undo, writeText } from '../text-editing.js';
import Toast from '../toast.js';

// Having the AI write a template's description or prompt. `what` is which of
// the two, in messages and in the names of the elements.

export function generateButtonsHTML(what) {
  return `
    ${
      what === 'description'
        ? `<button type="button" class="btn btn-small btn-secondary generate-btn hidden" data-role="undo-description-btn">Undo</button>`
        : ''
    }
    <button type="button" class="btn btn-small btn-secondary generate-btn" data-role="generate-${what}-btn" aria-label="Generate ${what}">
      <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-magic"></use></svg>Generate
    </button>`;
}

export const templateGenerateMethods = {
  // Has the AI write one of the fields. `what` names it in messages.
  async generate(what, prompt) {
    const { provider } = await aiService.ensureSettings();
    if (normalizeProviderId(provider) === AI_PROVIDERS.MOCK) {
      Toast.show(
        'The demo provider only returns sample text. Choose an AI provider in Settings to generate a ' +
          `${what}.`,
        'warning'
      );
      return;
    }

    const button = this.q(`[data-role="generate-${what}-btn"]`);
    button.disabled = true;
    const originalText = button.innerHTML;
    button.textContent = 'Generating…';

    try {
      const { result } = await aiService.processTemplate(
        { name: `Generate ${what}`, prompt, inputs: [] },
        {}
      );
      if (!this.root) {
        return;
      }
      this.replaceWithGenerated(what, result.trim());
    } catch (error) {
      console.error(`Failed to generate ${what}:`, error);
      // The cause is what the provider said, without the wrapping.
      const reason = error.cause?.message || error.message;
      Toast.show(`Failed to generate ${what}: ${reason}`, 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = originalText;
    }
  },

  // What was there before can be had back until the new text is edited.
  replaceWithGenerated(what, text) {
    const field = this.q(`[data-role="template-${what}"]`);
    const hadText = Boolean(field.value.trim());
    writeText(field, text);
    // The prompt has an Undo button all the time.
    this.q(`[data-role="undo-${what}-btn"]`)?.classList.toggle(
      'hidden',
      !hadText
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

    const description = this.q('[data-role="template-description"]');
    const undoButton = this.q('[data-role="undo-description-btn"]');
    description.addEventListener('input', () =>
      undoButton.classList.add('hidden')
    );
    undoButton.addEventListener('click', () => {
      undo(description);
      description.focus();
    });
  },

  // The name everything else is generated from, or '' after asking for it.
  nameToGenerateFrom() {
    const input = this.q('[data-role="template-name"]');
    const name = input.value.trim();
    if (!name) {
      Toast.show(
        'Give the template a name first: the text is written from it',
        'warning'
      );
      input.focus();
    }
    return name;
  },

  async generateDescription() {
    const name = this.nameToGenerateFrom();
    if (!name) {
      return;
    }

    await this.generate(
      'description',
      `Generate a concise, professional description (max ${LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH} characters) for a template named "${name}". The description should explain what this template does and when to use it. Return only the description text without quotes or extra formatting.`
    );
  },

  async generatePrompt() {
    const name = this.nameToGenerateFrom();
    if (!name) {
      return;
    }

    const description = this.q(
      '[data-role="template-description"]'
    ).value.trim();

    await this.generate(
      'prompt',
      `Generate a professional AI prompt template for a template named "${name}".${description ? ` Description: ${description}.` : ''}

Requirements:
1. Create a clear, effective prompt that accomplishes the template's purpose
2. Use {variable_name} syntax for any dynamic inputs (e.g., {topic}, {style}, {audience})
3. Include 1-4 relevant variables that users would want to customize
4. Make the prompt specific and actionable
5. Keep it concise (max 200 words)
6. Return ONLY the prompt template without any explanations or formatting

Example format: "Write an email about {topic} for {audience}. Include key points about {details}."

Generate the prompt template now:`
    );
  },
};
