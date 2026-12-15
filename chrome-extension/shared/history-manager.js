import storage from './storage.js';
import { EventEmitter } from './event-emitter.js';
import { generateId } from './helpers.js';
import { LIMITS, EVENTS, HISTORY_STATUS } from './constants.js';

// The said part of a chat, as text: tool calls and their results are left out.
export function chatTranscript(messages) {
  return messages
    .filter(
      ({ role, content }) =>
        ['user', 'assistant'].includes(role) &&
        typeof content === 'string' &&
        content.trim()
    )
    .map(
      ({ role, content }) =>
        `${role === 'user' ? 'You' : 'Assistant'}: ${content.trim()}`
    )
    .join('\n\n');
}

class HistoryManager extends EventEmitter {
  constructor() {
    super();
    this.history = [];
    this.initialized = false;
    this.initPromise = null;
  }

  async init() {
    if (this.initialized) {
      return;
    }

    // Share one in-flight load so concurrent callers can't each overwrite
    // this.history and drop entries added in between.
    if (!this.initPromise) {
      this.initPromise = (async () => {
        try {
          this.history = await storage.getHistory();
          this.initialized = true;
        } catch (error) {
          console.error('Failed to initialize HistoryManager:', error);
        } finally {
          this.initPromise = null;
        }
      })();
    }

    return this.initPromise;
  }

  // Saving writes the whole list, so it must never start from one that could
  // not be read.
  async requireLoaded() {
    await this.init();
    if (!this.initialized) {
      throw new Error(
        'Your saved history could not be read, so nothing was changed. Reopen AI Toolbox and try again.'
      );
    }
  }

  // Re-reads history from storage into memory, for when another page
  // (e.g. the editor tab) has changed it.
  async refresh() {
    this.history = await storage.getHistory();
  }

  async getAllHistory() {
    if (!this.initialized) {
      await this.init();
    }
    return [...this.history].sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );
  }

  // The list on screen changes at once and is put back if Chrome refuses it.
  async save(history) {
    const previous = this.history;
    this.history = history;
    if (!(await storage.setHistory(history))) {
      this.history = previous;
      throw new Error('Chrome storage refused the change');
    }
  }

  async addHistoryEntry(
    templateId,
    templateName,
    inputs,
    result,
    status = HISTORY_STATUS.COMPLETED,
    duration = 0,
    error = ''
  ) {
    await this.requireLoaded();

    const entry = {
      id: generateId(),
      templateId,
      templateName,
      inputs: { ...inputs },
      result: result || '',
      status,
      timestamp: new Date().toISOString(),
      duration,
      // Why a failed run failed, for History to say.
      ...(error ? { error } : {}),
    };

    await this.save(
      [entry, ...this.history].slice(0, LIMITS.MAX_HISTORY_ENTRIES)
    );
    this.emit(EVENTS.HISTORY_UPDATED, { type: 'added', entry });

    return entry;
  }

  /** Keeps a chat in History, updated as it goes on: `id` is the chat's own,
   * so the same chat is one entry, moved to the top each time it changes. */
  async saveChat({ id, title, messages }) {
    await this.requireLoaded();

    const updated = this.history.some((entry) => entry.id === id);
    const entry = {
      id,
      kind: 'chat',
      templateId: null,
      templateName: title,
      inputs: {},
      messages,
      // What History shows, copies and searches.
      result: chatTranscript(messages),
      status: HISTORY_STATUS.COMPLETED,
      timestamp: new Date().toISOString(),
      duration: 0,
    };

    await this.save(
      [entry, ...this.history.filter((other) => other.id !== id)].slice(
        0,
        LIMITS.MAX_HISTORY_ENTRIES
      )
    );
    this.emit(EVENTS.HISTORY_UPDATED, {
      type: updated ? 'updated' : 'added',
      entry,
    });
    return entry;
  }

  async deleteHistoryEntry(id) {
    await this.requireLoaded();

    const index = this.history.findIndex((entry) => entry.id === id);
    if (index === -1) {
      throw new Error('History entry not found');
    }

    const deletedEntry = this.history[index];
    await this.save(this.history.filter((entry) => entry !== deletedEntry));

    this.emit(EVENTS.HISTORY_UPDATED, { type: 'deleted', entry: deletedEntry });
    return deletedEntry;
  }

  async clearHistory() {
    await this.requireLoaded();

    const clearedCount = this.history.length;
    await this.save([]);

    this.emit(EVENTS.HISTORY_UPDATED, { type: 'cleared', count: clearedCount });
    return clearedCount;
  }

  async searchHistory(query) {
    if (!this.initialized) {
      await this.init();
    }

    if (!query || query.trim().length === 0) {
      return this.getAllHistory();
    }

    const searchTerm = query.toLowerCase().trim();

    return this.history
      .filter(
        (entry) =>
          String(entry.templateName || '')
            .toLowerCase()
            .includes(searchTerm) ||
          String(entry.result || '')
            .toLowerCase()
            .includes(searchTerm) ||
          Object.values(entry.inputs || {}).some((input) =>
            String(input).toLowerCase().includes(searchTerm)
          )
      )
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }
}

export default new HistoryManager();
