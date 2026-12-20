import templateManager from '../../library/template-manager.js';
import aiService from '../../ai/ai-service.js';
import { copyToClipboard, sanitizeText } from '../../helpers.js';
import { HISTORY_STATUS } from '../../constants.js';
import { textToolsHTML } from '../text-editing.js';
import Toast from '../toast.js';
import { signalBusy } from '../assistant/assistant-signals.js';

export function templateRunHTML() {
  return `
    <form data-role="execute-form">
      <div data-role="execute-inputs" class="execute-inputs"></div>

      <!-- A run takes seconds and swaps content in silently. The live regions
           are what tell a screen reader it started, finished, or failed;
           without them the panel just changes under the user. -->
      <div data-role="execute-result" class="execute-result hidden" aria-live="polite">
        <div class="result-header">
          <h3>Result</h3>
          <button type="button" class="btn btn-small btn-secondary" data-role="copy-result-btn">Copy</button>
        </div>
        <div data-role="result-content" class="result-content"></div>
        <div data-role="result-meta" class="result-meta"></div>
      </div>

      <div data-role="execute-loading" class="execute-loading hidden" role="status">
        <div class="loading" aria-hidden="true"></div>
        <p>Processing template...</p>
      </div>

      <div data-role="execute-error" class="execute-error hidden" role="alert">
        <p class="error-message"></p>
      </div>

      <div class="editor-actions">
        <button type="button" class="btn btn-danger hidden" data-role="execute-stop-btn">Stop</button>
        <button type="submit" class="btn btn-primary" data-role="execute-run-btn">Run Template</button>
      </div>
    </form>
  `;
}

export const templateRunMethods = {
  async initTemplateRun() {
    this.currentTemplate = this.id
      ? await templateManager.getTemplate(this.id)
      : null;

    if (!this.currentTemplate) {
      this.setTitle('Template not found');
      Toast.show(
        'This template no longer exists. Pick another one under Templates.',
        'error'
      );
      return;
    }

    this.setTitle(`Run: ${this.currentTemplate.name}`);
    this.offerEdit();

    let prefillValues = {};
    if (this.prefillInputs) {
      prefillValues = this.prefillInputs;
    }

    const inputsContainer = this.q('[data-role="execute-inputs"]');
    if (this.currentTemplate.inputs && this.currentTemplate.inputs.length > 0) {
      inputsContainer.innerHTML = this.currentTemplate.inputs
        .map(
          (input) => `
        <div class="form-group">
          <label class="form-label" for="${this.uid}-in-${sanitizeText(input.name)}">${sanitizeText(input.label)}</label>
          <textarea name="${sanitizeText(input.name)}" class="form-textarea"
                    id="${this.uid}-in-${sanitizeText(input.name)}"
                    placeholder="${sanitizeText(input.placeholder)}" rows="2">${sanitizeText(prefillValues[input.name] ?? input.defaultValue ?? '')}</textarea>
          ${textToolsHTML(input.label)}
        </div>
      `
        )
        .join('');
    } else {
      inputsContainer.innerHTML =
        '<p>This template has no variables to fill.</p>';
    }

    this.q('[data-role="execute-form"]').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.executeTemplate();
    });

    this.q('[data-role="execute-stop-btn"]').addEventListener('click', () => {
      this.runController?.abort();
    });

    this.q('[data-role="copy-result-btn"]').addEventListener('click', () => {
      this.copyResult();
    });
  },

  async executeTemplate() {
    if (!this.currentTemplate || this.runController) {
      return;
    }

    const template = this.currentTemplate;
    const form = this.q('[data-role="execute-form"]');
    const inputs = Object.fromEntries(new FormData(form).entries());

    const loadingEl = this.q('[data-role="execute-loading"]');
    const loadingText = loadingEl.querySelector('p');
    const errorEl = this.q('[data-role="execute-error"]');
    const resultEl = this.q('[data-role="execute-result"]');
    const runBtn = this.q('[data-role="execute-run-btn"]');
    const stopBtn = this.q('[data-role="execute-stop-btn"]');

    loadingText.textContent = 'Processing template...';
    loadingEl.classList.remove('hidden');
    errorEl.classList.add('hidden');
    resultEl.classList.add('hidden');
    this.q('[data-role="chat-section"]').classList.add('hidden');
    this.showRunning(runBtn, stopBtn, true, 'Processing...');
    this.runEntryId = null;

    const controller = new AbortController();
    this.runController = controller;
    signalBusy(true);

    try {
      const result = await aiService.processTemplate(template, inputs, {
        signal: controller.signal,
        onWait: (ms) => {
          loadingText.textContent = `The AI provider is busy — trying again in ${Math.ceil(ms / 1000)} s`;
        },
      });

      const entry = await this.recordRun(
        template.id,
        template.name,
        inputs,
        result.result,
        HISTORY_STATUS.COMPLETED,
        result.duration
      );
      if (!this.root) {
        return;
      }

      this.q('[data-role="result-content"]').textContent = result.result;
      this.q('[data-role="result-meta"]').innerHTML = `
        <span>Provider: ${sanitizeText(result.provider)}</span>
        <span>Duration: ${result.duration}ms</span>
      `;
      resultEl.classList.remove('hidden');
      Toast.show(`“${template.name}” is done`, 'success');

      const seedMessages = [];
      if (template.systemPrompt) {
        seedMessages.push({ role: 'system', content: template.systemPrompt });
      }
      seedMessages.push({ role: 'user', content: result.processedPrompt });
      seedMessages.push({ role: 'assistant', content: result.result });
      this.initChatThread(seedMessages);
      this.runEntryId = entry?.id ?? null;
      void this.keepRunConversation();
    } catch (error) {
      const stopped = controller.signal.aborted;
      if (!stopped) {
        console.error('Template execution failed:', error);
      }

      await this.recordRun(
        template.id,
        template.name,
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
        loadingEl.classList.add('hidden');
        this.showRunning(runBtn, stopBtn, false, 'Run Template');
      }
    }
  },

  copyResult() {
    const resultContent = this.q('[data-role="result-content"]').textContent;
    if (resultContent) {
      copyToClipboard(resultContent)
        .then(() => {
          Toast.show('Result copied to clipboard', 'success');
        })
        .catch(() => {
          Toast.show(
            'Could not copy the result. Select it and copy it yourself.',
            'error'
          );
        });
    }
  },
};
