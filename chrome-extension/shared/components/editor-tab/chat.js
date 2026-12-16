import templateManager from '../../library/template-manager.js';
import historyManager from '../../history-manager.js';
import { replyUsingTemplates } from '../../agent/chat-templates.js';
import { generateId, sanitizeText, truncateText } from '../../helpers.js';
import Toast from '../toast.js';
import { markdownHTML } from '../markdown.js';
import { signalBusy } from '../assistant/assistant-signals.js';
import IconHelper from '../../icon-helper.js';

// The tallest the message box grows while typing, in pixels.
const INPUT_MAX_HEIGHT = 160;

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
      <div data-role="chat-typing" class="chat-typing hidden" role="status">
        <span class="chat-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
        <span data-role="chat-typing-text">Thinking…</span>
      </div>
      <div data-role="chat-error" class="chat-error hidden" role="alert">
        <p data-role="chat-error-text"></p>
        <button type="button" class="btn btn-small btn-secondary" data-role="chat-retry-btn">Try again</button>
      </div>
      <p data-role="chat-announce" class="sr-only" role="status"></p>
      <form data-role="chat-form" class="chat-form">
        <textarea
          data-role="chat-input"
          class="form-textarea chat-input"
          rows="1"
          placeholder="Type a message…"
          aria-label="Your message"
        ></textarea>
        <div class="chat-form-footer">
          <p class="chat-keys-hint" aria-hidden="true">Enter to send · Shift+Enter for a new line</p>
          <button type="submit" class="btn btn-primary btn-small" data-role="chat-send-btn">
            Send
          </button>
        </div>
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

// Replies are Markdown, drawn; what the user wrote is shown as written.
function messageHTML({ role, content, usedTemplate }, index) {
  if (usedTemplate) {
    return usedTemplateHTML(usedTemplate);
  }
  if (role === 'user') {
    return `
    <div class="chat-message chat-message--user">
      <span class="sr-only">You:</span>
      <p class="chat-message-content">${sanitizeText(content)}</p>
    </div>`;
  }
  return `
    <div class="chat-message chat-message--assistant">
      <span class="sr-only">Assistant:</span>
      <div class="chat-message-content markdown">${markdownHTML(content)}</div>
      <div class="chat-message-actions">
        <button type="button" class="chat-copy-btn" data-copy-index="${index}" aria-label="Copy reply">${COPY_LABEL}</button>
      </div>
    </div>`;
}

const COPY_LABEL = `${IconHelper.iconHTML('copy', 'xs')}<span>Copy</span>`;
const COPIED_LABEL = `${IconHelper.iconHTML('check', 'xs')}<span>Copied</span>`;
const COPIED_FOR_MS = 1500;

// Code in a reply gets a button of its own, as code is what gets pasted.
function addCodeCopyButtons(message) {
  message.querySelectorAll('.markdown pre').forEach((pre) => {
    const block = document.createElement('div');
    block.className = 'chat-code-block';
    pre.replaceWith(block);
    block.append(pre);
    block.insertAdjacentHTML(
      'afterbegin',
      `<button type="button" class="chat-copy-btn chat-code-copy-btn" data-copy-code aria-label="Copy code">${COPY_LABEL}</button>`
    );
  });
}

export const chatMethods = {
  // Standalone chat tab (type: 'chat'), opened straight from the search box
  // in any list section instead of a fixed Chat tab. `seedText`, when given,
  // is sent immediately as the first message.
  async initChatTab(seedText) {
    this.setTitle('New Chat');
    // Fills the panel, with the message box kept at its foot.
    this.root.classList.add('chat-tab');
    this.initChatThread([]);
    if (this.id && (await this.continueChat())) {
      return;
    }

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

  // A chat opened from History, with this.id its entry's: carries on from
  // where it was left. Resolves to whether it was found.
  async continueChat() {
    const saved = (await historyManager.getAllHistory()).find(
      ({ id, kind }) => id === this.id && kind === 'chat'
    );
    if (!this.root) {
      return true;
    }
    if (!saved) {
      this.id = null;
      Toast.show('That chat is no longer in History', 'warning');
      return false;
    }
    this.setTitle(saved.templateName);
    this.initChatThread(saved.messages ?? []);
    return true;
  },

  // Each answered message keeps the chat in History, so closing its tab, or
  // the panel, loses nothing.
  async keepChat() {
    this.id ??= generateId();
    try {
      await historyManager.saveChat({
        id: this.id,
        title: this.title,
        messages: this.conversation,
      });
    } catch (error) {
      console.error('Failed to keep the chat in History:', error);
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

    const input = this.q('[data-role="chat-input"]');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        // Enter sends; only the Stop button stops.
        if (!this.chatPending) {
          void this.sendChatMessage();
        }
      }
    });
    input.addEventListener('input', () => this.fitChatInput());

    this.q('[data-role="chat-retry-btn"]').addEventListener('click', () => {
      void this.sendChatMessage();
    });
    this.q('[data-role="chat-thread"]').addEventListener('click', (e) => {
      const button = e.target.closest('.chat-copy-btn');
      if (!button) {
        return;
      }
      const text =
        button.dataset.copyIndex === undefined
          ? button.parentElement.querySelector('pre').textContent
          : this.conversation[Number(button.dataset.copyIndex)].content;
      void this.copyChatText(text, button);
    });
  },

  // Grows with what is typed, up to a few lines; then it scrolls.
  fitChatInput() {
    const input = this.q('[data-role="chat-input"]');
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, INPUT_MAX_HEIGHT)}px`;
  },

  // Says it worked on the button, and to a screen reader, which would not
  // hear the button's label change.
  async copyChatText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      button.innerHTML = COPIED_LABEL;
      button.classList.add('copied');
      this.q('[data-role="chat-announce"]').textContent = 'Copied';
      clearTimeout(button.copiedTimer);
      button.copiedTimer = setTimeout(() => {
        button.innerHTML = COPY_LABEL;
        button.classList.remove('copied');
      }, COPIED_FOR_MS);
    } catch (error) {
      Toast.show(`Could not copy: ${error.message}`, 'error');
    }
  },

  // While a reply is awaited: what is going on, and Send becomes Stop.
  showChatPending(pending, text = 'Thinking…') {
    const sendBtn = this.q('[data-role="chat-send-btn"]');
    const typing = this.q('[data-role="chat-typing"]');
    typing.classList.toggle('hidden', !pending);
    if (pending) {
      typing.scrollIntoView?.({ block: 'end' });
    }
    this.q('[data-role="chat-typing-text"]').textContent = text;
    sendBtn.textContent = pending ? 'Stop' : 'Send';
    sendBtn.classList.toggle('btn-primary', !pending);
    sendBtn.classList.toggle('btn-secondary', pending);
  },

  showChatError(message) {
    this.q('[data-role="chat-error"]').classList.toggle('hidden', !message);
    this.q('[data-role="chat-error-text"]').textContent = message
      ? `No reply: ${message}`
      : '';
  },

  // Adds and removes only what changed: the thread is a live region, and
  // rewriting it would read the whole conversation out again on every message.
  renderChatThread() {
    const thread = this.q('[data-role="chat-thread"]');
    // Indexes into the conversation, for copying a reply back out of it.
    const shown = this.conversation
      .map((message, index) => ({ message, index }))
      .filter(
        ({ message: { role, content, usedTemplate } }) =>
          role === 'user' || (role === 'assistant' && content) || usedTemplate
      );

    while (thread.children.length > shown.length) {
      thread.lastElementChild.remove();
    }
    shown.slice(thread.children.length).forEach(({ message, index }) => {
      thread.insertAdjacentHTML('beforeend', messageHTML(message, index));
      addCodeCopyButtons(thread.lastElementChild);
    });
    thread.scrollTop = thread.scrollHeight;
    // In the chat tab it is the panel that scrolls, not the thread.
    thread.lastElementChild?.scrollIntoView?.({ block: 'end' });
  },

  async sendChatMessage() {
    if (this.chatPending) {
      // Send is Stop while a reply is awaited.
      this.chatController?.abort();
      return;
    }
    const input = this.q('[data-role="chat-input"]');
    const text = input.value.trim();
    if (!text) {
      return;
    }

    this.conversation.push({ role: 'user', content: text });
    if (this.type === 'chat' && this.title === 'New Chat') {
      this.setTitle(truncateText(text, 40));
    }
    input.value = '';
    this.fitChatInput();
    this.showChatError(null);
    this.renderChatThread();

    this.chatPending = true;
    this.showChatPending(true);
    signalBusy(true);

    // A rerun starts a new thread while the old one may still be waiting; its
    // reply belongs to the old one and is dropped.
    const conversation = this.conversation;
    const controller = new AbortController();
    this.chatController = controller;
    // Stopped with the Stop button, as against left behind by a new thread
    // or by closing the tab.
    const stoppedHere = () =>
      controller.signal.aborted &&
      Boolean(this.root) &&
      this.conversation === conversation;

    try {
      // A copy, not the live array — the thread keeps mutating while the
      // request is in flight.
      const added = await replyUsingTemplates([...conversation], {
        signal: controller.signal,
        onUse: (name) => {
          this.showChatPending(true, `Using “${truncateText(name, 30)}”…`);
        },
      });
      if (controller.signal.aborted) {
        throw new Error('Stopped');
      }
      const reply = added.at(-1);
      reply.content ||= 'No response generated';
      conversation.push(...added);
      this.renderChatThread();
      if (this.type === 'chat') {
        void this.keepChat();
      } else {
        void this.keepRunConversation();
      }
    } catch (error) {
      if (controller.signal.aborted && !stoppedHere()) {
        return;
      }
      if (!controller.signal.aborted) {
        console.error('Chat follow-up failed:', error);
        this.showChatError(error.message);
      }
      // Drop the unanswered message and hand the text back, so a retry starts
      // from the same state the user was in before sending.
      conversation.pop();
      this.renderChatThread();
      input.value = text;
      this.fitChatInput();
    } finally {
      this.chatPending = false;
      signalBusy(false);
      if (this.root) {
        this.showChatPending(false);
        if (!controller.signal.aborted || stoppedHere()) {
          input.focus();
        }
      }
    }
  },
};
