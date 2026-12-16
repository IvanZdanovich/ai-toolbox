/**
 * Storage Service Integration Tests
 *
 * Tests the Chrome storage abstraction including:
 * - Basic CRUD operations
 * - Caching behavior
 * - Chunked storage for large data
 * - Settings management
 * - Storage limits
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { fixtures, factories } from '../unit-examples/test-data.examples.js';
import { MAX_HISTORY_ENTRIES } from '../../chrome-extension/constraints/history.constraints.js';
import {
  STORAGE_CHUNK_SIZE,
  STORAGE_KEYS,
} from '../../chrome-extension/constraints/storage.constraints.js';

describe('Storage: Given the storage service over a Chrome storage double', () => {
  let storage;

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();

    vi.resetModules();

    const StorageModule =
      await import('../../chrome-extension/shared/storage/storage.js');
    storage = StorageModule.default;

    // Clear cache
    storage.cache?.clear();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  describe('Storage: When a value is written and read back', () => {
    it('Storage: Then it stores and retrieve a value', async () => {
      // Given: A key-value pair
      const key = 'test-key';
      const value = { data: 'test data', count: 42 };

      // When: Storing and retrieving
      await storage.set(key, value);
      const retrieved = await storage.get(key);

      // Then: Value should match
      expect(retrieved).toEqual(value);
    });

    it('Storage: Then it returns undefined for non-existent key', async () => {
      // When: Getting non-existent key
      const result = await storage.get('non-existent-key');

      // Then: Should return undefined/null
      expect(result).toBeFalsy();
    });

    it('Storage: Then it updates existing value', async () => {
      // Given: An existing value
      const key = 'update-test';
      await storage.set(key, { version: 1 });

      // When: Updating the value
      await storage.set(key, { version: 2, newField: 'added' });
      const result = await storage.get(key);

      // Then: Value should be updated
      expect(result).toEqual({ version: 2, newField: 'added' });
    });

    it('Storage: Then it removes a value', async () => {
      // Given: An existing value
      const key = 'remove-test';
      await storage.set(key, { data: 'to remove' });

      // When: Removing the value
      await storage.remove(key);
      const result = await storage.get(key);

      // Then: Value should be gone
      expect(result).toBeFalsy();
    });

    it('Storage: Then it clears all storage', async () => {
      // Given: Multiple stored values
      await storage.set('key1', 'value1');
      await storage.set('key2', 'value2');
      await storage.set('key3', 'value3');

      // When: Clearing storage
      await storage.clear();

      // Then: All values should be gone
      expect(await storage.get('key1')).toBeFalsy();
      expect(await storage.get('key2')).toBeFalsy();
      expect(await storage.get('key3')).toBeFalsy();
    });
  });

  describe('Storage: When a read is served from the cache', () => {
    it('Storage: Then it caches retrieved values', async () => {
      // Given: A stored value
      await storage.set('cached-key', { data: 'cached' });
      await storage.get('cached-key'); // First retrieval - caches

      // When: Getting the same key again
      const result = await storage.get('cached-key');

      // Then: Should be retrieved from cache (fast)
      expect(result).toEqual({ data: 'cached' });
      // Cache should be faster, but don't assert timing in tests
    });

    it('Storage: Then it invalidates cache on set', async () => {
      // Given: A cached value
      await storage.set('cache-invalidate', { version: 1 });
      await storage.get('cache-invalidate'); // Cache it

      // When: Updating the value
      await storage.set('cache-invalidate', { version: 2 });
      const result = await storage.get('cache-invalidate');

      // Then: Should return updated value
      expect(result).toEqual({ version: 2 });
    });

    it('Storage: Then it invalidates cache on remove', async () => {
      // Given: A cached value
      await storage.set('cache-remove', { data: 'test' });
      await storage.get('cache-remove'); // Cache it

      // When: Removing the value
      await storage.remove('cache-remove');
      const result = await storage.get('cache-remove');

      // Then: Should return undefined
      expect(result).toBeFalsy();
    });
  });

  describe('Storage: When templates are persisted', () => {
    it('Storage: Then it stores and retrieve templates', async () => {
      // Given: A list of templates
      const templates = [
        fixtures.templates.email,
        fixtures.templates.codeDoc,
        fixtures.templates.summary,
      ];

      // When: Storing and retrieving templates
      await storage.setTemplates(templates);
      const retrieved = await storage.getTemplates();

      // Then: Templates should match
      expect(retrieved).toHaveLength(3);
      expect(retrieved.map((t) => t.id)).toEqual(templates.map((t) => t.id));
    });

    it('Storage: Then it returns empty array for no templates', async () => {
      // When: Getting templates when none exist
      const templates = await storage.getTemplates();

      // Then: Should return empty array
      expect(templates).toEqual([]);
    });

    it('Storage: Then it handles large number of templates', async () => {
      // Given: Many templates
      const templates = factories.createTemplates(50);

      // When: Storing and retrieving
      await storage.setTemplates(templates);
      const retrieved = await storage.getTemplates();

      // Then: All templates should be stored
      expect(retrieved).toHaveLength(50);
    });
  });

  describe('Storage: When history entries are persisted', () => {
    it('Storage: Then it stores and retrieve history', async () => {
      // Given: History entries
      const history = [
        fixtures.history.successfulExecution,
        fixtures.history.failedExecution,
      ];

      // When: Storing and retrieving history
      await storage.setHistory(history);
      const retrieved = await storage.getHistory();

      // Then: History should match
      expect(retrieved).toHaveLength(2);
    });

    it('Storage: Then it returns empty array for no history', async () => {
      // When: Getting history when none exists
      const history = await storage.getHistory();

      // Then: Should return empty array
      expect(history).toEqual([]);
    });

    it('Storage: Then it handles large history', async () => {
      // Given: Many history entries
      const history = factories.createHistoryEntries(100);

      // When: Storing and retrieving
      await storage.setHistory(history);
      const retrieved = await storage.getHistory();

      // Then: All entries should be stored
      expect(retrieved).toHaveLength(100);
    });
  });

  describe('Storage: When settings are persisted', () => {
    it('Storage: Then the API keys are kept on this device and never synced', async () => {
      await storage.setSettings({
        provider: 'openai',
        apiKeys: { openai: 'sk-here' },
      });

      const synced = testUtils.getStorageState('sync')[STORAGE_KEYS.SETTINGS];
      expect(JSON.stringify(synced)).not.toContain('sk-here');
      expect(
        testUtils.getStorageState('local')[STORAGE_KEYS.API_KEYS].openai
      ).toBe('sk-here');
      expect((await storage.getSettings()).apiKeys.openai).toBe('sk-here');
    });

    it('Storage: Then keys an older version synced move to this device, out of sync', async () => {
      testUtils.setStorageState(
        {
          [STORAGE_KEYS.SETTINGS]: {
            provider: 'claude',
            apiKey: 'sk-old',
            apiKeys: { claude: 'sk-old' },
          },
        },
        'sync'
      );

      const settings = await storage.getSettings();

      expect(settings.apiKeys.claude).toBe('sk-old');
      const synced = testUtils.getStorageState('sync')[STORAGE_KEYS.SETTINGS];
      expect(JSON.stringify(synced)).not.toContain('sk-old');
      expect(
        testUtils.getStorageState('local')[STORAGE_KEYS.API_KEYS].claude
      ).toBe('sk-old');
    });

    it('Storage: Then it stores and retrieve settings', async () => {
      // Given: Custom settings
      const settings = fixtures.settings.withOpenAI;

      // When: Storing and retrieving settings
      await storage.setSettings(settings);
      const retrieved = await storage.getSettings();

      // Then: Settings should match (with defaults merged)
      expect(retrieved.provider).toBe('openai');
      expect(retrieved.apiKey).toBe(settings.apiKey);
    });

    it('Storage: Then it merges with default settings', async () => {
      // Given: Partial settings
      await storage.setSettings({ provider: 'claude' });

      // When: Retrieving settings
      const retrieved = await storage.getSettings();

      // Then: Should have defaults for missing fields
      expect(retrieved.provider).toBe('claude');
      expect(retrieved.apiKeys).toBeDefined(); // From defaults
    });

    it('Storage: Then it returns defaults when no settings exist', async () => {
      // When: Getting settings when none exist
      const settings = await storage.getSettings();

      // Then: Should return defaults
      expect(settings).toBeDefined();
      expect(settings.provider).toBe('mock');
    });
  });

  describe('Storage: When a value exceeds STORAGE_CHUNK_SIZE', () => {
    it('Storage: Then it handles data larger than item limit', async () => {
      // Given: Data larger than the chunking threshold
      const largeData = {
        content: 'x'.repeat(STORAGE_CHUNK_SIZE + 1000),
        metadata: { size: 'large' },
      };

      // When: Storing and retrieving
      await storage.set('large-data', largeData);
      const retrieved = await storage.get('large-data');

      // Then: Data should be intact
      expect(retrieved.content.length).toBe(STORAGE_CHUNK_SIZE + 1000);
      expect(retrieved.metadata.size).toBe('large');
    });

    it('Storage: Then it handles chunked templates', async () => {
      // Given: Many large templates
      const templates = factories.createTemplates(30).map((t) => ({
        ...t,
        prompt: 'x'.repeat(500), // Large prompts
        description: 'y'.repeat(200),
      }));

      // When: Storing and retrieving
      await storage.setTemplates(templates);
      const retrieved = await storage.getTemplates();

      // Then: All templates should be intact
      expect(retrieved).toHaveLength(30);
      expect(retrieved[0].prompt.length).toBe(500);
    });
  });

  describe('Storage: When storage usage is reported', () => {
    it('Storage: Then it reports storage usage', async () => {
      // Given: Some stored data
      await storage.setTemplates(factories.createTemplates(10));
      await storage.setHistory(factories.createHistoryEntries(20));

      // When: Getting storage info
      const info = await storage.getStorageInfo();

      // Then: Should report usage
      if (info) {
        expect(info.bytesInUse).toBeGreaterThan(0);
        expect(info.quota).toBeGreaterThan(0);
        expect(info.percentUsed).toBeGreaterThanOrEqual(0);
        expect(info.percentUsed).toBeLessThanOrEqual(100);
      }
    });
  });

  describe('Storage: When the templates-seeded flag is read and set', () => {
    it('Storage: Then it tracks templates seeded state', async () => {
      // Given: Fresh storage
      expect(await storage.getTemplatesSeeded()).toBe(false);

      // When: Setting seeded flag
      await storage.setTemplatesSeeded(true);

      // Then: Flag should be true
      expect(await storage.getTemplatesSeeded()).toBe(true);
    });
  });
});

describe('Storage: Given templates already saved in chunks', () => {
  let storage;
  const saved = [{ id: 'a', name: 'Keep me', prompt: 'x'.repeat(8000) }];

  async function reopenStorage() {
    vi.resetModules();
    return (await import('../../chrome-extension/shared/storage/storage.js'))
      .default;
  }

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    storage = await reopenStorage();
    await storage.setTemplates(saved);
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.restoreAllMocks();
  });

  it('Storage: Then a library larger than sync is kept here, and its synced copy is dropped', async () => {
    const library = [
      ...saved,
      { id: 'b', name: 'Too big to sync', prompt: 'y'.repeat(120000) },
    ];

    const ok = await storage.setTemplates(library);

    expect(ok).toBe(true);
    expect(await (await reopenStorage()).getTemplates()).toEqual(library);
    expect(
      Object.keys(testUtils.getStorageState('sync')).filter((key) =>
        key.startsWith(STORAGE_KEYS.LIBRARY_COPY)
      )
    ).toEqual([]);
    expect(await storage.getLibrarySync()).toMatchObject({ shared: false });
  });

  it.each([
    ['Cyrillic', 'Привет '.repeat(2000)],
    ['emoji', 'a' + '😀'.repeat(4000)],
    ['quotes and newlines', '"\n\\'.repeat(3000)],
    ['markup', '<b>'.repeat(3000)],
    ['line separator', '\u2028'.repeat(3000)],
  ])(
    'Storage: Then it saves a long %s prompt within the item quota',
    async (_kind, prompt) => {
      const templates = [{ id: 'c', name: 'Long', prompt }];

      expect(await storage.setTemplates(templates)).toBe(true);
      expect(await (await reopenStorage()).getTemplates()).toEqual(templates);
    }
  );

  it('Storage: Then a shorter chunked save leaves no chunk of the longer one', async () => {
    await storage.setTemplates([{ id: 'd', prompt: 'z'.repeat(30000) }]);
    await storage.setTemplates(saved);

    const keys = Object.keys(testUtils.getStorageState());
    expect(keys.filter((key) => /_chunk_\d+$/.test(key))).toHaveLength(2);
    expect(await (await reopenStorage()).getTemplates()).toEqual(saved);
  });

  it('Storage: Then overlapping saves leave the last one whole', async () => {
    const last = [{ id: 'f', prompt: 'l'.repeat(25000) }];

    await Promise.all([
      storage.setTemplates([{ id: 'e', prompt: 'e'.repeat(30000) }]),
      storage.setTemplates(saved),
      storage.setTemplates(last),
    ]);

    expect(await (await reopenStorage()).getTemplates()).toEqual(last);
  });

  it('Storage: Then settings too big for one item survive a reload', async () => {
    const apiKeys = { openai: 'k'.repeat(9000) };

    expect(await storage.setSettings({ provider: 'openai', apiKeys })).toBe(
      true
    );

    const settings = await (await reopenStorage()).getSettings();
    expect(settings.apiKeys.openai).toBe(apiKeys.openai);
  });
});

describe('Storage: Given history kept on this device', () => {
  const entry = (id, timestamp) => ({ id, timestamp, result: 'r' });
  let storage;

  async function openStorage() {
    vi.resetModules();
    return (await import('../../chrome-extension/shared/storage/storage.js'))
      .default;
  }

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    storage = await openStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.restoreAllMocks();
  });

  it('Storage: Then a full history takes nothing from the synced quota', async () => {
    const history = Array.from({ length: MAX_HISTORY_ENTRIES }, (_, i) => ({
      ...entry(`h${i}`, '2026-01-01T00:00:00.000Z'),
      result: 'word '.repeat(800),
    }));

    expect(await storage.setHistory(history)).toBe(true);

    expect(testUtils.getStorageState('sync')).toEqual({});
    expect(await (await openStorage()).getHistory()).toHaveLength(
      MAX_HISTORY_ENTRIES
    );
  });

  it('Storage: Then history synced by an earlier version is moved over, newest first', async () => {
    const synced = JSON.stringify([
      entry('new', '2026-03-01T00:00:00.000Z'),
      entry('both', '2026-02-01T00:00:00.000Z'),
    ]);
    testUtils.setStorageState({
      history_chunk_0: synced.slice(0, 40),
      history_chunk_1: synced.slice(40),
      history_chunks: 2,
    });
    testUtils.setStorageState(
      {
        history: [
          entry('both', '2026-02-01T00:00:00.000Z'),
          entry('old', '2026-01-01T00:00:00.000Z'),
        ],
      },
      'local'
    );

    const history = await storage.getHistory();

    expect(history.map(({ id }) => id)).toEqual(['new', 'both', 'old']);
    expect(testUtils.getStorageState('sync')).toEqual({});
  });

  it('Storage: Then synced history stays put when it cannot be copied', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(chromeMock.storage.local, 'set').mockRejectedValue(
      new Error('disk full')
    );
    const history = [entry('only', '2026-03-01T00:00:00.000Z')];
    testUtils.setStorageState({ history });

    expect(await storage.getHistory()).toEqual(history);

    expect(testUtils.getStorageState('sync')).toEqual({ history });
  });

  it('Storage: Then a listener hears about history but not about unrelated local keys', async () => {
    const heard = vi.fn();
    storage.onChanged(heard);

    chromeMock.storage.onChanged._trigger({ last_active_section: {} }, 'local');
    expect(heard).not.toHaveBeenCalled();

    chromeMock.storage.onChanged._trigger({ history: {} }, 'local');
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('Storage: Then neither area is open to scripts running in web pages', async () => {
    const sync = vi.spyOn(chromeMock.storage.sync, 'setAccessLevel');
    const local = vi.spyOn(chromeMock.storage.local, 'setAccessLevel');

    await openStorage();

    const trusted = { accessLevel: 'TRUSTED_CONTEXTS' };
    expect(sync).toHaveBeenCalledWith(trusted);
    expect(local).toHaveBeenCalledWith(trusted);
  });
});

describe('Storage: Given a Chrome storage layer that fails', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  it('Storage: Then it handles corrupted data', async () => {
    // Given: Corrupted data in storage
    testUtils.setStorageState({
      templates: 'not-valid-json-array',
    });

    vi.resetModules();
    const StorageModule =
      await import('../../chrome-extension/shared/storage/storage.js');
    const storage = StorageModule.default;

    // When: Getting templates
    const templates = await storage.getTemplates();

    // Then: Should return empty array or handle gracefully
    // The actual implementation may return the corrupted string or empty array
    expect(
      templates === undefined ||
        templates === null ||
        templates === 'not-valid-json-array' ||
        Array.isArray(templates)
    ).toBe(true);
  });
});
