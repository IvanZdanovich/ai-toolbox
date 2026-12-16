import aiService from '../../ai/ai-service.js';
import { AI_PROVIDERS, normalizeProviderId } from '../../ai/providers.js';
import { undo, writeText } from '../text-editing.js';
import Toast from '../toast.js';

// Having the AI write one field of an editor: shared by the template editor
// (template-generate.js) and the workflow editor (workflow-generate.js).

// `role` names the button; `undoRole`, when given, adds the Undo button a
// single-line field needs, since it has no text tools of its own.
export function generateButtonHTML({ role, label, undoRole = '' }) {
  return `
    ${
      undoRole
        ? `<button type="button" class="btn btn-small btn-secondary generate-btn hidden" data-role="${undoRole}">Undo</button>`
        : ''
    }
    <button type="button" class="btn btn-small btn-secondary generate-btn" data-role="${role}" aria-label="${label}">
      <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-magic"></use></svg>Generate
    </button>`;
}

/**
 * What the model writes for `prompt`, with `button` busy meanwhile, or null
 * when nothing was written: the demo provider, which only echoes, or a failure,
 * which the user is told about. `what` names the field in messages.
 */
export async function generateText(what, prompt, button) {
  const { provider } = await aiService.ensureSettings();
  if (normalizeProviderId(provider) === AI_PROVIDERS.MOCK) {
    Toast.show(
      `The demo provider only returns sample text. Choose an AI provider in Settings to generate a ${what}.`,
      'warning'
    );
    return null;
  }

  button.disabled = true;
  const originalText = button.innerHTML;
  button.textContent = 'Generating…';
  try {
    const { result } = await aiService.processTemplate(
      { name: `Generate ${what}`, prompt, inputs: [] },
      {}
    );
    return result.trim();
  } catch (error) {
    console.error(`Failed to generate ${what}:`, error);
    // The cause is what the provider said, without the wrapping.
    const reason = error.cause?.message || error.message;
    Toast.show(`Could not generate the ${what}: ${reason}`, 'error');
    return null;
  } finally {
    button.disabled = false;
    button.innerHTML = originalText;
  }
}

/**
 * Puts generated `text` in `field`. What was there before can be had back,
 * with `undoButton` where the field has no text tools of its own, until the
 * new text is edited.
 */
export function writeGenerated(field, text, undoButton) {
  const hadText = Boolean(field.value.trim());
  writeText(field, text);
  undoButton?.classList.toggle('hidden', !hadText);
}

// The Undo button beside a single-line field, hidden again once it is edited.
export function bindUndoButton(field, undoButton) {
  field.addEventListener('input', () => undoButton.classList.add('hidden'));
  undoButton.addEventListener('click', () => {
    undo(field);
    undoButton.classList.add('hidden');
    field.focus();
  });
}

/** The name the text is written from, or '' after asking for one. */
export function nameToGenerateFrom(input, kind) {
  const name = input.value.trim();
  if (!name) {
    Toast.show(
      `Give the ${kind} a name first: the text is written from it`,
      'warning'
    );
    input.focus();
  }
  return name;
}
