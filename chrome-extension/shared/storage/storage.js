import { STORAGE_KEYS, LIMITS } from '../constants.js';
import { splitIntoChunks } from './storage-chunks.js';
import { LibrarySync } from './library-sync.js';
import { joinSettings, splitSettings } from './settings-migration.js';

// Sync holds 100 KB for everything. What the user makes stays on this device,
// where there is no limit: history, and the library of templates and
// workflows, which library-sync.js copies to sync while it fits. So does the
// choice about Chrome's built-in AI, which one computer can run and the next
// can't, and the API keys, which are secrets. Settings, without the keys, and
// the toolbox's place are synced.
const LOCAL_KEYS = new Set([
  STORAGE_KEYS.API_KEYS,
  STORAGE_KEYS.HISTORY,
  STORAGE_KEYS.BROWSER_AI,
  STORAGE_KEYS.TEMPLATES,
  STORAGE_KEYS.WORKFLOWS,
  STORAGE_KEYS.TEMPLATES_SEEDED,
  STORAGE_KEYS.WORKFLOWS_SEEDED,
  STORAGE_KEYS.LIBRARY_STATE,
]);

function areaNameOf(key) {
  return LOCAL_KEYS.has(key) ? 'local' : 'sync';
}

function areaOf(key) {
  return chrome.storage[areaNameOf(key)];
}

// Chunked writes report `foo_chunk_0`/`foo_chunks`, never `foo`, so map them
// back to the logical key.
function logicalKeyOf(key) {
  return key.replace(/_(?:chunks|chunk_\d+)$/, '');
}

class ChromeStorage {
  constructor() {
    this.cache = new Map();
    this.lastWrite = Promise.resolve();
    this.library = new LibrarySync(this);
    this.keepOutOfWebPages();
  }

  // Both areas are open to content scripts by default, which would put the API
  // keys within reach of any page that compromises one.
  keepOutOfWebPages() {
    for (const area of [chrome.storage.sync, chrome.storage.local]) {
      area
        .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
        .catch((error) => {
          console.error('Failed to restrict storage access:', error);
        });
    }
  }

  async get(key) {
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }

    // A read overtaking a write would bring the old value back.
    await this.lastWrite;

    // A failed read throws: taken for "nothing stored", the next save would
    // replace everything the user has with an empty list.
    const value = await this.read(key, areaOf(key));
    if (value !== undefined) {
      this.cache.set(key, value);
    }
    return value;
  }

  // The plain key wins over chunks: only one of the two is ever current.
  async read(key, area) {
    const result = await area.get(key);
    return result[key] ?? (await this.readChunks(key, area));
  }

  async readChunks(key, area) {
    const keys = await this.chunkKeys(key, area);
    if (keys.length === 0) {
      return undefined;
    }

    const chunks = await area.get(keys);
    return JSON.parse(keys.map((chunkKey) => chunks[chunkKey] ?? '').join(''));
  }

  async chunkKeys(key, area) {
    const countKey = `${key}_chunks`;
    const { [countKey]: count = 0 } = await area.get(countKey);
    return Array.from({ length: count }, (_, i) => `${key}_chunk_${i}`);
  }

  async set(key, value) {
    try {
      await this.enqueue(() => this.write(key, value));
      this.cache.set(key, value);
      return true;
    } catch (error) {
      console.error(`Failed to set ${key} in storage:`, error);
      return false;
    }
  }

  // Writes run one at a time: each clears up after the one before it, so two
  // at once could delete each other's chunks.
  enqueue(write) {
    const result = this.lastWrite.then(write);
    this.lastWrite = result.catch(() => {});
    return result;
  }

  // Always writes the new value before removing anything. Chrome refuses an
  // over-quota `set` whole, so a failed save leaves the old value as it was.
  async write(key, value) {
    const area = areaOf(key);
    const oldChunkKeys = await this.chunkKeys(key, area);
    const chunks =
      area === chrome.storage.sync
        ? splitIntoChunks(JSON.stringify(value), LIMITS.STORAGE_CHUNK_SIZE)
        : [];

    if (chunks.length <= 1) {
      await area.set({ [key]: value });
      if (oldChunkKeys.length > 0) {
        await area.remove([`${key}_chunks`, ...oldChunkKeys]);
      }
      return;
    }

    const items = { [`${key}_chunks`]: chunks.length };
    chunks.forEach((chunk, index) => {
      items[`${key}_chunk_${index}`] = chunk;
    });

    await area.set(items);
    await area.remove([key, ...oldChunkKeys.slice(chunks.length)]);
  }

  async erase(key, area) {
    const chunkKeys = await this.chunkKeys(key, area);
    await area.remove([key, `${key}_chunks`, ...chunkKeys]);
  }

  async remove(key) {
    try {
      await this.enqueue(() => this.erase(key, areaOf(key)));
      this.cache.delete(key);
      return true;
    } catch (error) {
      console.error(`Failed to remove ${key} from storage:`, error);
      return false;
    }
  }

  async clear() {
    try {
      await chrome.storage.sync.clear();
      await chrome.storage.local.clear();
      this.cache.clear();
      return true;
    } catch (error) {
      console.error('Failed to clear storage:', error);
      return false;
    }
  }

  async getStorageInfo() {
    try {
      const bytesInUse = await new Promise((resolve) => {
        chrome.storage.sync.getBytesInUse(null, resolve);
      });

      const quota = chrome.storage.sync.QUOTA_BYTES;
      const quotaPerItem = chrome.storage.sync.QUOTA_BYTES_PER_ITEM;

      return {
        bytesInUse,
        quota,
        quotaPerItem,
        percentUsed: (bytesInUse / quota) * 100,
      };
    } catch (error) {
      console.error('Failed to get storage info:', error);
      return null;
    }
  }

  // The library is read only once it holds what other devices synced.
  async getLibrary(key, fallback) {
    await this.library.whenReady();
    return (await this.get(key)) ?? fallback;
  }

  // `share: false` keeps starter templates from replacing, on every device,
  // a library still on its way from sync.
  async setLibrary(key, value, { share = true } = {}) {
    await this.library.whenReady();
    const saved = await this.set(key, value);
    if (saved && share) {
      await this.library.share();
    }
    return saved;
  }

  /** Whether the library is synced, and its size; see library-sync.js. */
  getLibrarySync() {
    return this.library.status();
  }

  getTemplates() {
    return this.getLibrary(STORAGE_KEYS.TEMPLATES, []);
  }

  setTemplates(templates, options) {
    return this.setLibrary(STORAGE_KEYS.TEMPLATES, templates, options);
  }

  getWorkflows() {
    return this.getLibrary(STORAGE_KEYS.WORKFLOWS, []);
  }

  setWorkflows(workflows, options) {
    return this.setLibrary(STORAGE_KEYS.WORKFLOWS, workflows, options);
  }

  getWorkflowsSeeded() {
    return this.getLibrary(STORAGE_KEYS.WORKFLOWS_SEEDED, false);
  }

  async setWorkflowsSeeded(seeded) {
    return await this.set(STORAGE_KEYS.WORKFLOWS_SEEDED, seeded);
  }

  async getHistory() {
    this.syncedHistoryMove ??= this.moveSyncedHistory();
    const synced = await this.syncedHistoryMove;

    return (await this.get(STORAGE_KEYS.HISTORY)) || synced;
  }

  // Versions up to 1.1.0 synced the history. Anything still there is merged
  // into this device's copy, and leaves sync only once that copy is saved.
  // Resolves to the history left behind when it could not be.
  async moveSyncedHistory() {
    try {
      const key = STORAGE_KEYS.HISTORY;
      const synced = await this.read(key, chrome.storage.sync);
      if (!Array.isArray(synced)) {
        return [];
      }

      const local = (await this.get(key)) || [];
      const known = new Set(local.map(({ id }) => id));
      const merged = [...local, ...synced.filter(({ id }) => !known.has(id))]
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, LIMITS.MAX_HISTORY_ENTRIES);

      if (!(await this.set(key, merged))) {
        return synced;
      }
      await this.enqueue(() => this.erase(key, chrome.storage.sync));
    } catch (error) {
      console.error('Failed to move synced history:', error);
    }
    return [];
  }

  async setHistory(history) {
    return await this.set(STORAGE_KEYS.HISTORY, history);
  }

  // Settings come from sync and the API keys from this device, as one object.
  // Keys an older version synced are moved here, out of sync, on first read.
  async getSettings() {
    const { settings, migrated } = joinSettings(
      await this.get(STORAGE_KEYS.SETTINGS),
      await this.get(STORAGE_KEYS.API_KEYS)
    );
    if (migrated) {
      await this.setSettings(settings);
    }
    return settings;
  }

  /** `useFirst`: answer with Chrome's model when it is ready. `hintHidden`:
   * the side panel no longer offers it. */
  async getBrowserAi() {
    return {
      useFirst: true,
      hintHidden: false,
      ...(await this.get(STORAGE_KEYS.BROWSER_AI)),
    };
  }

  async setBrowserAi(changes) {
    return this.set(STORAGE_KEYS.BROWSER_AI, {
      ...(await this.getBrowserAi()),
      ...changes,
    });
  }

  /** `shown`: the animated toolbox gives notifications and hints. `place`:
   * where it was put. `chatty`: it shares tips of its own; `hintsSeen`
   * keeps it from repeating one before it has said them all. */
  async getAssistant() {
    return {
      shown: true,
      chatty: true,
      hintsSeen: [],
      ...(await this.get(STORAGE_KEYS.ASSISTANT)),
    };
  }

  /** How much History keeps: `maxEntries` at most, none older than
   * `maxAgeDays` (30 unless changed; 0 keeps them however old). Synced, so every device keeps
   * the same. */
  async getHistoryLimits() {
    return {
      maxEntries: LIMITS.MAX_HISTORY_ENTRIES,
      maxAgeDays: LIMITS.DEFAULT_HISTORY_AGE_DAYS,
      ...(await this.get(STORAGE_KEYS.HISTORY_LIMITS)),
    };
  }

  async setHistoryLimits(changes) {
    return this.set(STORAGE_KEYS.HISTORY_LIMITS, {
      ...(await this.getHistoryLimits()),
      ...changes,
    });
  }

  async setAssistant(changes) {
    return this.set(STORAGE_KEYS.ASSISTANT, {
      ...(await this.getAssistant()),
      ...changes,
    });
  }

  // The keys are written first: settings saved without them while they could
  // not be would lose them.
  async setSettings(settings) {
    const { apiKeys, shared } = splitSettings(settings);
    return (
      (await this.set(STORAGE_KEYS.API_KEYS, apiKeys)) &&
      (await this.set(STORAGE_KEYS.SETTINGS, shared))
    );
  }

  getTemplatesSeeded() {
    return this.getLibrary(STORAGE_KEYS.TEMPLATES_SEEDED, false);
  }

  async setTemplatesSeeded(seeded) {
    return await this.set(STORAGE_KEYS.TEMPLATES_SEEDED, seeded);
  }

  // Calls back with the set of STORAGE_KEYS that changed, in any context.
  onChanged(callback) {
    const listener = (changes, area) => {
      const keys = new Set(
        Object.keys(changes)
          .map(logicalKeyOf)
          .filter((key) => areaNameOf(key) === area)
      );
      if (keys.size === 0) {
        return;
      }

      keys.forEach((key) => this.cache.delete(key));
      callback(keys);
    };

    chrome.storage.onChanged.addListener(listener);

    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }
}

const storage = new ChromeStorage();
export default storage;
