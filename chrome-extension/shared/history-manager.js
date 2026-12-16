import storage from './storage/storage.js';
import { EventEmitter } from './event-emitter.js';
import { generateId } from './helpers.js';
import { EVENTS, HISTORY_STATUS } from './constants.js';

// The said part of a chat, as text: tool calls and their results are left out.
function chatTranscript(messages) {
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

const DAY_MS = 24 * 60 * 60 * 1000;

// The newest entries, as many and as recent as Settings allows at `now`.
function withinLimits(entries, { maxEntries, maxAgeDays }, now = Date.now()) {
  const oldest = maxAgeDays > 0 ? now - maxAgeDays * DAY_MS : 0;
  return entries
    .filter(({ timestamp }) => !oldest || Date.parse(timestamp) >= oldest)
    .slice(0, maxEntries);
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
          // Entries past their time go when History is next opened, even if
          // nothing new was run since.
          this.prunedOnLoad = await this.prune().catch((error) => {
            console.error('Failed to drop expired history:', error);
            return 0;
          });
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
    return this.history.toSorted(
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

    // Read before the list is: anything awaited between the two would let
    // two runs recorded at once each save a list without the other's entry.
    const limits = await storage.getHistoryLimits();
    await this.save(withinLimits([entry, ...this.history], limits));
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

    const limits = await storage.getHistoryLimits();
    await this.save(
      withinLimits(
        [entry, ...this.history.filter((other) => other.id !== id)],
        limits
      )
    );
    this.emit(EVENTS.HISTORY_UPDATED, {
      type: updated ? 'updated' : 'added',
      entry,
    });
    return entry;
  }

  /** Keeps the conversation about a run with the run's entry, moved to the
   * top as a chat is. Resolves to null when the entry has gone meanwhile. */
  async saveConversation(id, messages) {
    await this.requireLoaded();

    const entry = this.history.find((other) => other.id === id);
    if (!entry) {
      return null;
    }
    const updated = {
      ...entry,
      messages,
      timestamp: new Date().toISOString(),
    };
    await this.save([updated, ...this.history.filter((e) => e !== entry)]);
    this.emit(EVENTS.HISTORY_UPDATED, { type: 'updated', entry: updated });
    return updated;
  }

  /** Drops what is past the limits now, as when they were just tightened.
   * Returns how many entries went. */
  async applyLimits() {
    // Loading applies them too: what it dropped counts as dropped here.
    const loading = !this.initialized;
    await this.requireLoaded();
    return (loading ? this.prunedOnLoad : 0) + (await this.prune());
  }

  async prune() {
    const kept = withinLimits(this.history, await storage.getHistoryLimits());
    const removed = this.history.length - kept.length;
    if (removed > 0) {
      await this.save(kept);
      this.emit(EVENTS.HISTORY_UPDATED, { type: 'pruned', count: removed });
    }
    return removed;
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
