import templateManager from '../../template-manager.js';
import { replyUsingTemplates } from '../../chat-templates.js';
import { sanitizeText, truncateText } from '../../helpers.js';
import Toast from '../toast.js';

// A follow-up chat thread shown under a template/workflow run once it
// completes, so the run's result isn't a dead end — the user can keep
// asking about it in the same conversation. Shared by template-run.js and
// workflow-run.js, which each seed the conversation differently.
export function chatSectionHTML(title = 'Continue the conversation') {
  return `
    <div data-role="chat-section" class="chat-section hidden">
      ${title ? `<h3 class="chat-section-title">${sanitizeText(title)}</h3>` : ''}
      <p data-role="chat-intro" class="form-help chat-intro hidden"></p>
      <div
        data-role="chat-thread"
        class="chat-thread"
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      ></div>
      <form data-role="chat-form" class="chat-form">
        <textarea
          data-role="chat-input"
          class="form-textarea chat-input"
          rows="2"
          placeholder="Type a message…"
          aria-label="Your message"
        ></textarea>
        <button type="submit" class="btn btn-primary btn-small" data-role="chat-send-btn">
          Send
        </button>
      </form>
    </div>
  `;
}

// A template the model used, and what it filled in: shown so that nobody has to
// wonder where an answer's shape came from.
function usedTemplateHTML({ name, values }) {
  const entries = Object.entries(values);
  return `
    <div class="chat-message chat-note">
      <details>
        <summary>Used template “${sanitizeText(name)}”</summary>
        ${
          entries.length > 0
            ? `<dl class="chat-note-values">${entries
                .map(
                  ([key, value]) =>
                    `<dt>${sanitizeText(key)}</dt><dd>${sanitizeText(value)}</dd>`
                )
                .join('')}</dl>`
            : '<p>It has no variables.</p>'
        }
      </details>
    </div>`;
}

function messageHTML({ role, content, usedTemplate }) {
  if (usedTemplate) {
    return usedTemplateHTML(usedTemplate);
  }
  return `
    <div class="chat-message chat-message--${role}">
      <span class="chat-message-role">${role === 'user' ? 'You' : 'Assistant'}</span>
      <p class="chat-message-content">${sanitizeText(content)}</p>
    </div>`;
}

export const chatMethods = {
  // Standalone chat tab (type: 'chat'), opened straight from the search box
  // in any list section instead of a fixed Chat tab. `seedText`, when given,
  // is sent immediately as the first message.
  async initChatTab(seedText) {
    this.setTitle('New Chat');
    this.initChatThread([]);

    const { length } = await templateManager.getAllTemplates();
    if (!this.root) {
      return;
    }
    const intro = this.q('[data-role="chat-intro"]');
    intro.textContent =
      length > 0
        ? `Ask anything. When what you ask fits one of your ${length} templates, it is used, with its variables filled in from what you have said.`
        : 'Ask anything. Templates you save are used here when what you ask fits one.';
    intro.classList.remove('hidden');

    if (seedText) {
      this.q('[data-role="chat-input"]').value = seedText;
      await this.sendChatMessage();
    }
  },

  // seedMessages is the neutral { role, content } history the run itself
  // produced (system prompt + rendered prompt/inputs + the run's output),
  // so the first follow-up reply already has full context.
  initChatThread(seedMessages) {
    this.chatController?.abort();
    this.conversation = [...seedMessages];
    this.q('[data-role="chat-thread"]').replaceChildren();
    this.q('[data-role="chat-section"]').classList.remove('hidden');
    this.renderChatThread();

    if (this.chatFormBound) {
      return;
    }
    this.chatFormBound = true;

    this.q('[data-role="chat-form"]').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.sendChatMessage();
    });

    this.q('[data-role="chat-input"]').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void this.sendChatMessage();
      }
    });
  },

  // Adds and removes only what changed: the thread is a live region, and
  // rewriting it would read the whole conversation out again on every message.
  renderChatThread() {
    const thread = this.q('[data-role="chat-thread"]');
    const messages = this.conversation.filter(
      ({ role, content, usedTemplate }) =>
        role === 'user' || (role === 'assistant' && content) || usedTemplate
    );

    while (thread.children.length > messages.length) {
      thread.lastElementChild.remove();
    }
    messages.slice(thread.children.length).forEach((message) => {
      thread.insertAdjacentHTML('beforeend', messageHTML(message));
    });
    thread.scrollTop = thread.scrollHeight;
  },

  async sendChatMessage() {
    const input = this.q('[data-role="chat-input"]');
    const text = input.value.trim();
    if (!text || this.chatPending) {
      return;
    }

    const sendBtn = this.q('[data-role="chat-send-btn"]');
    this.conversation.push({ role: 'user', content: text });
    if (this.type === 'chat' && this.title === 'New Chat') {
      this.setTitle(truncateText(text, 40));
    }
    input.value = '';
    this.renderChatThread();

    this.chatPending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';

    // A rerun starts a new thread while the old one may still be waiting; its
    // reply belongs to the old one and is dropped.
    const conversation = this.conversation;
    const controller = new AbortController();
    this.chatController = controller;

    try {
      // A copy, not the live array — the thread keeps mutating while the
      // request is in flight.
      const added = await replyUsingTemplates([...conversation], {
        signal: controller.signal,
        onUse: (name) => {
          sendBtn.textContent = `Using “${truncateText(name, 20)}”…`;
        },
      });
      if (controller.signal.aborted) {
        return;
      }
      const reply = added.at(-1);
      reply.content ||= 'No response generated';
      conversation.push(...added);
      this.renderChatThread();
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      console.error('Chat follow-up failed:', error);
      Toast.show(error.message, 'error');
      // Drop the unanswered message and hand the text back, so a retry starts
      // from the same state the user was in before sending.
      conversation.pop();
      this.renderChatThread();
      input.value = text;
    } finally {
      this.chatPending = false;
      if (this.root) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        if (!controller.signal.aborted) {
          input.focus();
        }
      }
    }
  },
};
