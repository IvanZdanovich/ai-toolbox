import {
  STORAGE_KEYS,
  DEFAULT_SETTINGS,
  DEFAULT_PROVIDER_CONFIG,
  EMPTY_API_KEYS,
  LIMITS,
} from './constants.js';
import { splitIntoChunks } from './storage-chunks.js';
import {
  LEGACY_PROVIDER_ALIASES,
  PROVIDERS,
  normalizeProviderId,
} from './providers.js';

// History stays on this device: 100 full results don't fit in the 100 KB that
// sync shares between everything the user has made. So does the choice about
// Chrome's built-in AI, which one computer can run and the next can't. The
// rest is synced.
const LOCAL_KEYS = new Set([STORAGE_KEYS.HISTORY, STORAGE_KEYS.BROWSER_AI]);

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

  async getTemplates() {
    return (await this.get(STORAGE_KEYS.TEMPLATES)) || [];
  }

  async setTemplates(templates) {
    return await this.set(STORAGE_KEYS.TEMPLATES, templates);
  }

  async getWorkflows() {
    return (await this.get(STORAGE_KEYS.WORKFLOWS)) || [];
  }

  async setWorkflows(workflows) {
    return await this.set(STORAGE_KEYS.WORKFLOWS, workflows);
  }

  async getWorkflowsSeeded() {
    return (await this.get(STORAGE_KEYS.WORKFLOWS_SEEDED)) || false;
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

  async getSettings() {
    const settings = await this.get(STORAGE_KEYS.SETTINGS);
    const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
    let migrated = false;

    // Migrate old apiKey field to new apiKeys structure
    if (settings && settings.apiKey && settings.provider && !settings.apiKeys) {
      // Old format: single apiKey field
      // Migrate to new format: apiKeys object
      mergedSettings.apiKeys = { ...EMPTY_API_KEYS };
      mergedSettings.apiKeys[settings.provider] = settings.apiKey;
      migrated = true;
      console.log(`Migrated API key for provider: ${settings.provider}`);
    }

    // Ensure every known provider has a slot, including ones added by an update.
    mergedSettings.apiKeys = { ...EMPTY_API_KEYS, ...mergedSettings.apiKeys };
    mergedSettings.providerConfig = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG),
      ...mergedSettings.providerConfig,
    };

    // Providers that were renamed or folded into another one keep working:
    // point the selection at the replacement and carry its key across.
    for (const [legacyId, replacementId] of Object.entries(
      LEGACY_PROVIDER_ALIASES
    )) {
      const legacyKey = mergedSettings.apiKeys[legacyId];
      if (legacyKey && !mergedSettings.apiKeys[replacementId]) {
        mergedSettings.apiKeys[replacementId] = legacyKey;
        migrated = true;
      }
      delete mergedSettings.apiKeys[legacyId];
    }

    const normalizedProvider = normalizeProviderId(mergedSettings.provider);
    if (normalizedProvider !== mergedSettings.provider) {
      console.log(
        `Migrated provider "${mergedSettings.provider}" to "${normalizedProvider}"`
      );
      mergedSettings.provider = normalizedProvider;
      migrated = true;
    }

    // The old single-purpose geminiModel field becomes providerConfig.gemini,
    // but only if that model still exists — retired ids fall back to the default.
    if (mergedSettings.geminiModel) {
      if (PROVIDERS.gemini.models.includes(mergedSettings.geminiModel)) {
        mergedSettings.providerConfig.gemini = {
          ...mergedSettings.providerConfig.gemini,
          model: mergedSettings.geminiModel,
        };
      }
      delete mergedSettings.geminiModel;
      migrated = true;
    }

    if (migrated) {
      await this.setSettings(mergedSettings);
    }

    return mergedSettings;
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

  async setSettings(settings) {
    return await this.set(STORAGE_KEYS.SETTINGS, settings);
  }

  async getTemplatesSeeded() {
    return (await this.get(STORAGE_KEYS.TEMPLATES_SEEDED)) || false;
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
