/**
 * History Manager Integration Tests
 *
 * Tests the complete history lifecycle including:
 * - Recording template executions
 * - Retrieving history entries
 * - Filtering and searching history
 * - History entry updates
 * - Storage persistence
 * - Limit enforcement
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { fixtures, factories } from '../unit-examples/test-data.examples.js';
import {
  MAX_HISTORY_ENTRIES,
  HISTORY_AGE_CHOICES_DAYS,
} from '../../../chrome-extension/constraints/history.constraints.js';

// What Settings says History keeps; each case starts from the defaults.
const limits = vi.hoisted(() => ({ value: {} }));

// Mock storage module
vi.mock('../../../chrome-extension/shared/storage/storage.js', async () => {
  const {
    MAX_HISTORY_ENTRIES: defaultEntries,
    DEFAULT_HISTORY_AGE_DAYS: defaultAge,
  } =
    await import('../../../chrome-extension/constraints/history.constraints.js');
  return {
    default: {
      getHistory: vi.fn().mockResolvedValue([]),
      getHistoryLimits: vi.fn(async () => ({
        maxEntries: defaultEntries,
        maxAgeDays: defaultAge,
        ...limits.value,
      })),
      // A function the config's mockReset puts back, unlike mockResolvedValue.
      setHistory: vi.fn(async () => true),
    },
  };
});

describe('HistoryManager: Given the history manager over a doubled storage', () => {
  let historyManager;
  let storage;

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    limits.value = {};

    vi.resetModules();

    storage = (
      await import('../../../chrome-extension/shared/storage/storage.js')
    ).default;
    const HistoryManagerModule =
      await import('../../../chrome-extension/shared/history-manager.js');
    historyManager = HistoryManagerModule.default;

    // Reset state
    historyManager.history = [];
    historyManager.initialized = false;
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  describe('HistoryManager: When a chat is kept', () => {
    beforeEach(() => {
      storage.getHistory.mockResolvedValue([]);
    });

    const toolTurn = {
      role: 'assistant',
      content: '',
      toolCalls: [{ id: 'c1', name: 'use_template', arguments: {} }],
    };
    const opening = [
      { role: 'user', content: 'Plan a trip' },
      toolTurn,
      { role: 'tool', toolCallId: 'c1', content: '{"ok":true}' },
      { role: 'assistant', content: 'Where to?' },
    ];

    it('HistoryManager: Then its transcript holds only what was said, without tool calls', async () => {
      const entry = await historyManager.saveChat({
        id: 'chat-1',
        title: 'Trip',
        messages: opening,
      });

      expect(entry.kind).toBe('chat');
      expect(entry.result).toBe('You: Plan a trip\n\nAssistant: Where to?');
      expect(entry.messages).toEqual(opening);
    });

    it('HistoryManager: Then the same chat stays one entry and moves to the top as it goes on', async () => {
      await historyManager.saveChat({
        id: 'chat-1',
        title: 'Trip',
        messages: opening,
      });
      await historyManager.addHistoryEntry('t1', 'Greeter', {}, 'Hello');

      await historyManager.saveChat({
        id: 'chat-1',
        title: 'Trip',
        messages: [...opening, { role: 'user', content: 'Lisbon' }],
      });

      expect(historyManager.history.map(({ id }) => id)[0]).toBe('chat-1');
      expect(historyManager.history).toHaveLength(2);
      expect(storage.setHistory).toHaveBeenCalledTimes(3);
    });

    it('HistoryManager: Then it says whether the chat was added or updated', async () => {
      const events = [];
      historyManager.on('history-updated', ({ type }) => events.push(type));

      await historyManager.saveChat({
        id: 'chat-1',
        title: 'Trip',
        messages: opening,
      });
      await historyManager.saveChat({
        id: 'chat-1',
        title: 'Trip',
        messages: opening,
      });

      expect(events).toEqual(['added', 'updated']);
    });
  });

  describe('HistoryManager: When the conversation about a run is kept', () => {
    beforeEach(() => {
      storage.getHistory.mockResolvedValue([]);
    });

    const followUp = [
      { role: 'user', content: 'Say hello to Ada' },
      { role: 'assistant', content: 'Hello Ada' },
      { role: 'user', content: 'Shorter' },
    ];

    it('HistoryManager: Then the run keeps what it ran on and returned, with the conversation added', async () => {
      const run = await historyManager.addHistoryEntry(
        't1',
        'Greeter',
        { name: 'Ada' },
        'Hello Ada'
      );

      const entry = await historyManager.saveConversation(run.id, followUp);

      expect(entry).toMatchObject({
        id: run.id,
        templateId: 't1',
        inputs: { name: 'Ada' },
        result: 'Hello Ada',
        messages: followUp,
      });
      expect(entry.kind).toBeUndefined();
    });

    it('HistoryManager: Then the run moves to the top, still one entry', async () => {
      const run = await historyManager.addHistoryEntry(
        't1',
        'Greeter',
        {},
        'Hi'
      );
      await historyManager.addHistoryEntry('t2', 'Other', {}, 'Yo');

      await historyManager.saveConversation(run.id, followUp);

      expect(historyManager.history.map(({ id }) => id)).toEqual([
        run.id,
        expect.any(String),
      ]);
    });

    it('HistoryManager: Then a run deleted meanwhile is not brought back', async () => {
      const entry = await historyManager.saveConversation('gone', followUp);

      expect(entry).toBeNull();
      expect(historyManager.history).toHaveLength(0);
      expect(storage.setHistory).not.toHaveBeenCalled();
    });
  });

  describe('HistoryManager: When the first execution is recorded', () => {
    it('HistoryManager: Then it initializes with empty history', async () => {
      // Given: A new user with no history
      storage.getHistory.mockResolvedValue([]);

      // When: History manager initializes
      await historyManager.init();

      // Then: History should be empty
      const history = await historyManager.getAllHistory();
      expect(history).toHaveLength(0);
      expect(historyManager.initialized).toBe(true);
    });

    it('HistoryManager: Then it records first template execution', async () => {
      // Given: Initialized history manager
      storage.getHistory.mockResolvedValue([]);
      await historyManager.init();

      // When: User executes a template
      const entry = await historyManager.addHistoryEntry(
        fixtures.templates.email.id,
        fixtures.templates.email.name,
        fixtures.userInputs.email,
        fixtures.aiResponses.emailResponse,
        'completed'
      );

      // Then: History entry should be created
      expect(entry).toMatchObject({
        templateId: fixtures.templates.email.id,
        templateName: fixtures.templates.email.name,
        status: 'completed',
      });
      expect(entry.id).toBeDefined();
      expect(entry.timestamp).toBeDefined();
      expect(storage.setHistory).toHaveBeenCalled();
    });
  });

  describe('HistoryManager: When the history is listed', () => {
    const existingHistory = [
      fixtures.history.successfulExecution,
      fixtures.history.failedExecution,
      fixtures.history.processingExecution,
    ];

    beforeEach(async () => {
      // The examples are dated long ago: kept, so they can be listed.
      limits.value = { maxAgeDays: 0 };
      storage.getHistory.mockResolvedValue(existingHistory);
      await historyManager.init();
    });

    it('HistoryManager: Then it retrieves all history sorted by date', async () => {
      // When: User requests all history
      const history = await historyManager.getAllHistory();

      // Then: History should be sorted newest first
      expect(history).toHaveLength(3);
      for (let i = 0; i < history.length - 1; i++) {
        expect(new Date(history[i].timestamp).getTime()).toBeGreaterThanOrEqual(
          new Date(history[i + 1].timestamp).getTime()
        );
      }
    });
  });

  describe('HistoryManager: When the history is searched', () => {
    beforeEach(async () => {
      const history = [
        factories.createHistoryEntry({
          templateName: 'Email Response',
          result: 'Dear customer...',
        }),
        factories.createHistoryEntry({
          templateName: 'Code Review',
          result: 'Function looks good...',
        }),
        factories.createHistoryEntry({
          templateName: 'Email Draft',
          result: 'Hello team...',
        }),
        factories.createHistoryEntry({
          templateName: 'Meeting Notes',
          result: 'Action items...',
        }),
      ];
      storage.getHistory.mockResolvedValue(history);
      await historyManager.init();
    });

    it('HistoryManager: Then it searches history by template name', async () => {
      // When: User searches for "Email"
      const results = await historyManager.searchHistory('Email');

      // Then: Should return matching entries
      expect(results.length).toBeGreaterThan(0);
      expect(
        results.every(
          (h) => h.templateName.includes('Email') || h.result.includes('Email')
        )
      ).toBe(true);
    });

    it('HistoryManager: Then it searches history by result content', async () => {
      // When: User searches for "customer"
      const results = await historyManager.searchHistory('customer');

      // Then: Should return matching entries
      expect(results.length).toBeGreaterThan(0);
    });

    it('HistoryManager: Then it returns empty for no matches', async () => {
      // When: User searches for non-existent term
      const results = await historyManager.searchHistory('xyz123nonexistent');

      // Then: Should return empty array
      expect(results).toHaveLength(0);
    });
  });

  describe('HistoryManager: When an execution is recorded with each status', () => {
    beforeEach(async () => {
      storage.getHistory.mockResolvedValue([]);
      await historyManager.init();
    });

    it('HistoryManager: Then it records successful execution', async () => {
      // When: Recording a successful execution
      const entry = await historyManager.addHistoryEntry(
        'template-001',
        'Test Template',
        { input: 'test' },
        'Successful result',
        'completed'
      );

      // Then: Entry should have completed status
      expect(entry.status).toBe('completed');
      expect(entry.result).toBe('Successful result');
    });

    it('HistoryManager: Then it records failed execution', async () => {
      // When: Recording a failed execution
      const entry = await historyManager.addHistoryEntry(
        'template-001',
        'Test Template',
        { input: 'test' },
        '',
        'failed'
      );

      // Then: Entry should have failed status
      expect(entry.status).toBe('failed');
    });
  });

  describe('HistoryManager: When Settings limits what History keeps', () => {
    const daysAgo = (days) =>
      new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const entries = () => [
      factories.createHistoryEntry({ id: 'today', timestamp: daysAgo(0) }),
      factories.createHistoryEntry({ id: 'last-week', timestamp: daysAgo(6) }),
      factories.createHistoryEntry({
        id: 'last-month',
        timestamp: daysAgo(29),
      }),
      factories.createHistoryEntry({
        id: 'last-year',
        timestamp: daysAgo(300),
      }),
    ];
    const ids = async () =>
      (await historyManager.getAllHistory()).map(({ id }) => id);

    // Kept however old unless a case says otherwise: the cases are about
    // what they set.
    beforeEach(() => {
      limits.value = { maxAgeDays: 0 };
    });

    it('HistoryManager: Then entries older than the age chosen go when it opens', async () => {
      limits.value = { maxAgeDays: HISTORY_AGE_CHOICES_DAYS[2] };
      storage.getHistory.mockResolvedValue(entries());

      await historyManager.init();

      expect(await ids()).toEqual(['today', 'last-week']);
      expect(storage.setHistory).toHaveBeenCalled();
    });

    it('HistoryManager: Then a new entry leaves only as many as chosen, newest first', async () => {
      storage.getHistory.mockResolvedValue(entries());
      await historyManager.init();
      limits.value = { maxEntries: 2 };

      await historyManager.addHistoryEntry('t', 'New', {}, 'r', 'completed');

      expect((await ids())[1]).toBe('today');
      expect(await ids()).toHaveLength(2);
    });

    it('HistoryManager: Then applying tighter limits drops the extra at once and says how many', async () => {
      storage.getHistory.mockResolvedValue(entries());
      await historyManager.init();
      const events = [];
      historyManager.on('history-updated', (event) => events.push(event));
      limits.value = { maxEntries: 3, maxAgeDays: HISTORY_AGE_CHOICES_DAYS[3] };

      expect(await historyManager.applyLimits()).toBe(1);

      expect(await ids()).toEqual(['today', 'last-week', 'last-month']);
      expect(events).toEqual([{ type: 'pruned', count: 1 }]);
    });

    it('HistoryManager: Then "Never" keeps entries however old', async () => {
      limits.value = { maxAgeDays: HISTORY_AGE_CHOICES_DAYS[0] };
      storage.getHistory.mockResolvedValue(entries());
      await historyManager.init();

      expect(await historyManager.applyLimits()).toBe(0);
      expect(await ids()).toHaveLength(4);
    });
  });

  describe('HistoryManager: When the history limit is reached', () => {
    it('HistoryManager: Then it enforces maximum history entries', async () => {
      // Given: History at the limit
      const maxEntries = MAX_HISTORY_ENTRIES;
      const history = factories.createHistoryEntries(maxEntries);
      storage.getHistory.mockResolvedValue(history);
      await historyManager.init();

      // When: Adding another entry
      await historyManager.addHistoryEntry(
        'new-template',
        'New Execution',
        { input: 'test' },
        'New result',
        'completed'
      );

      // Then: Total should not exceed limit
      const allHistory = await historyManager.getAllHistory();
      expect(allHistory.length).toBeLessThanOrEqual(maxEntries);
    });

    it('HistoryManager: Then it removes oldest entries when limit exceeded', async () => {
      // Given: History at the limit with known oldest entry
      const maxEntries = MAX_HISTORY_ENTRIES;
      const oldestTimestamp = '2020-01-01T00:00:00.000Z';
      const history = [
        ...factories.createHistoryEntries(maxEntries - 1),
        factories.createHistoryEntry({
          id: 'oldest-entry',
          timestamp: oldestTimestamp,
        }),
      ];
      storage.getHistory.mockResolvedValue(history);
      await historyManager.init();

      // When: Adding a new entry
      await historyManager.addHistoryEntry(
        'new-template',
        'New Execution',
        { input: 'test' },
        'New result',
        'completed'
      );

      // Then: Oldest entry should be removed
      const ids = (await historyManager.getAllHistory()).map(({ id }) => id);
      expect(ids).not.toContain('oldest-entry');
    });
  });

  describe('HistoryManager: When the history is cleared', () => {
    beforeEach(async () => {
      const history = factories.createHistoryEntries(10);
      storage.getHistory.mockResolvedValue(history);
      await historyManager.init();
    });

    it('HistoryManager: Then it clears all history', async () => {
      // Given: History with entries
      const initialHistory = await historyManager.getAllHistory();
      expect(initialHistory.length).toBeGreaterThan(0);

      // When: Clearing history
      await historyManager.clearHistory();

      // Then: History should be empty
      const history = await historyManager.getAllHistory();
      expect(history).toHaveLength(0);
    });

    it('HistoryManager: Then it clears history for specific template', async () => {
      // Given: History with multiple templates
      const templateId = 'template-to-clear';
      const history = [
        ...factories.createHistoryEntries(5, { templateId }),
        ...factories.createHistoryEntries(5, { templateId: 'other-template' }),
      ];
      storage.getHistory.mockResolvedValue(history);
      await historyManager.init();

      // When: Clearing history for specific template
      if (historyManager.clearHistoryForTemplate) {
        await historyManager.clearHistoryForTemplate(templateId);

        // Then: Only that template's history should be cleared
        const remaining = await historyManager.getAllHistory();
        expect(remaining.every((h) => h.templateId !== templateId)).toBe(true);
      }
    });
  });

  describe('HistoryManager: When a change emits an event', () => {
    beforeEach(async () => {
      storage.getHistory.mockResolvedValue([]);
      await historyManager.init();
    });

    it('HistoryManager: Then it emits event when history entry is added', async () => {
      // Given: A listener for history events
      const eventSpy = vi.fn();
      historyManager.on('history-updated', eventSpy);

      // When: Adding history entry
      await historyManager.addHistoryEntry(
        'template-001',
        'Test Template',
        { input: 'test' },
        'Result',
        'completed'
      );

      // Then: Event should be emitted
      expect(eventSpy).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'added' })
      );
    });
  });
});

describe('HistoryManager: Given a storage layer that fails', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  it('HistoryManager: Then it handles storage errors gracefully', async () => {
    // Given: Storage that throws errors
    vi.resetModules();
    const storage = (
      await import('../../../chrome-extension/shared/storage/storage.js')
    ).default;
    storage.getHistory.mockRejectedValue(new Error('Storage unavailable'));

    const HistoryManagerModule =
      await import('../../../chrome-extension/shared/history-manager.js');
    const historyManager = HistoryManagerModule.default;

    // Suppress expected console.error
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // When: Initializing with failing storage
    await historyManager.init();

    // Then: Should handle gracefully
    expect(historyManager.initialized).toBe(false);

    consoleSpy.mockRestore();
  });
});
