/**
 * Quick access.
 *
 * The choices that skip the lists: what the side panel opens on, what the
 * right-click menu lists and what each keyboard shortcut runs. Each is kept as
 * a key naming a template or workflow, and read against the library as it is
 * now, so one deleted since drops out where it is read.
 *
 * Origin: extension.adr-10.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  START_LAST_USED,
  entryKey,
  getLastUsed,
  getQuickAccess,
  rememberUse,
  setQuickAccess,
  menuEntries,
  opensPanel,
  resolveEntry,
  selectionPrefill,
  shortcutEntry,
  startEntry,
} from '../../../chrome-extension/shared/library/quick-access.js';
import { MAX_MENU_ENTRIES } from '../../../chrome-extension/constraints/quick-access.constraints.js';
import { MAX_MENU_TEMPLATES } from '../../../chrome-extension/constraints/template.constraints.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';
import {
  libraryPastTheChoice,
  libraryPastTheMenu,
  replyTemplate,
  researchWorkflow,
  smallLibrary,
  summarizeTemplate,
  workflowWithoutInputs,
} from '../unit-examples/quick-access.examples.js';

// Storage is the one collaborator that reaches Chrome; the rest are pure
// helpers whose answers are what the choices are made of.
const stored = new Map();
vi.mock('../../../chrome-extension/shared/storage/storage.js', () => ({
  default: {
    get: async (key) => stored.get(key),
    set: async (key, value) => {
      stored.set(key, value);
      return true;
    },
  },
}));

const noChoices = { start: '', menu: null, shortcut: '' };
const keyOf = (type, { id }) => entryKey(type, id);

describe('QuickAccess: Given a library of templates and workflows', () => {
  describe('QuickAccess: When a key is resolved', () => {
    it('QuickAccess: Then a template key finds that template', () => {
      expect(
        resolveEntry(keyOf('template', summarizeTemplate), smallLibrary)
      ).toEqual({ type: 'template', item: summarizeTemplate });
    });

    it('QuickAccess: Then a workflow key finds that workflow, not a template', () => {
      expect(
        resolveEntry(keyOf('workflow', researchWorkflow), smallLibrary)
      ).toEqual({ type: 'workflow', item: researchWorkflow });
    });

    it('QuickAccess: Then a key for something deleted finds nothing', () => {
      expect(resolveEntry('template:gone', smallLibrary)).toBeNull();
    });

    it.each([[''], [undefined], ['nonsense'], ['chat:t-sum']])(
      'QuickAccess: Then the malformed key %s finds nothing',
      (key) => {
        expect(resolveEntry(key, smallLibrary)).toBeNull();
      }
    );
  });

  describe('QuickAccess: When the panel decides what to open on', () => {
    it('QuickAccess: Then nothing is chosen at first, so it opens on its lists', () => {
      expect(startEntry(noChoices, '', smallLibrary)).toBeNull();
    });

    it('QuickAccess: Then a chosen template is opened', () => {
      const choices = {
        ...noChoices,
        start: keyOf('template', replyTemplate),
      };
      expect(startEntry(choices, '', smallLibrary)?.item).toBe(replyTemplate);
    });

    it('QuickAccess: Then “last used” opens what was used last', () => {
      const choices = { ...noChoices, start: START_LAST_USED };
      const lastUsed = keyOf('workflow', researchWorkflow);
      expect(startEntry(choices, lastUsed, smallLibrary)?.item).toBe(
        researchWorkflow
      );
    });

    it('QuickAccess: Then “last used” opens nothing before anything was used', () => {
      const choices = { ...noChoices, start: START_LAST_USED };
      expect(startEntry(choices, '', smallLibrary)).toBeNull();
    });
  });

  describe('QuickAccess: When the right-click menu is listed', () => {
    it('QuickAccess: Then before any choice it lists the first MAX_MENU_TEMPLATES templates and counts the rest', () => {
      const { entries, more } = menuEntries(noChoices, libraryPastTheMenu);
      expect(entries.map(({ item }) => item)).toEqual(
        libraryPastTheMenu.templates.slice(0, MAX_MENU_TEMPLATES)
      );
      expect(more).toBe(1);
    });

    it('QuickAccess: Then once chosen it lists the choices in their order, workflows included', () => {
      const menu = [
        keyOf('workflow', researchWorkflow),
        keyOf('template', summarizeTemplate),
      ];
      const { entries, more } = menuEntries(
        { ...noChoices, menu },
        smallLibrary
      );
      expect(entries.map(({ item }) => item)).toEqual([
        researchWorkflow,
        summarizeTemplate,
      ]);
      expect(more).toBe(0);
    });

    it('QuickAccess: Then a chosen entry that was deleted is left out', () => {
      const menu = ['template:gone', keyOf('template', replyTemplate)];
      expect(menuEntries({ ...noChoices, menu }, smallLibrary).entries).toEqual(
        [{ type: 'template', item: replyTemplate }]
      );
    });

    it('QuickAccess: Then an empty choice lists nothing rather than the first templates', () => {
      expect(
        menuEntries({ ...noChoices, menu: [] }, smallLibrary).entries
      ).toEqual([]);
    });

    it('QuickAccess: Then it lists no more than MAX_MENU_ENTRIES chosen entries', () => {
      const menu = libraryPastTheChoice.templates.map((item) =>
        keyOf('template', item)
      );
      expect(
        menuEntries({ ...noChoices, menu }, libraryPastTheChoice).entries
      ).toHaveLength(MAX_MENU_ENTRIES);
    });
  });

  describe('QuickAccess: When the keyboard shortcut is read', () => {
    it('QuickAccess: Then it runs nothing while nothing is set', () => {
      expect(shortcutEntry(noChoices, smallLibrary)).toBeNull();
    });

    it('QuickAccess: Then it runs the template it is set to', () => {
      const shortcut = keyOf('template', summarizeTemplate);
      expect(
        shortcutEntry({ ...noChoices, shortcut }, smallLibrary)?.item
      ).toBe(summarizeTemplate);
    });
  });

  describe('QuickAccess: When a selection is to be run', () => {
    it('QuickAccess: Then a template the selection fills runs on the page', () => {
      expect(opensPanel({ type: 'template', item: summarizeTemplate })).toBe(
        false
      );
    });

    it('QuickAccess: Then a template that needs more opens in the panel', () => {
      expect(opensPanel({ type: 'template', item: replyTemplate })).toBe(true);
    });

    it('QuickAccess: Then a workflow always opens in the panel', () => {
      expect(
        opensPanel({ type: 'workflow', item: workflowWithoutInputs })
      ).toBe(true);
    });

    it('QuickAccess: Then the selection fills a template’s first open input', () => {
      expect(
        selectionPrefill(
          { type: 'template', item: replyTemplate },
          smallLibrary,
          'Hi there'
        )
      ).toEqual({ message: 'Hi there' });
    });

    it('QuickAccess: Then the selection fills a workflow’s first input', () => {
      expect(
        selectionPrefill(
          { type: 'workflow', item: researchWorkflow },
          smallLibrary,
          'otters'
        )
      ).toEqual({ topic: 'otters' });
    });

    it('QuickAccess: Then a workflow with no inputs gets nothing filled in', () => {
      expect(
        selectionPrefill(
          { type: 'workflow', item: workflowWithoutInputs },
          smallLibrary,
          'otters'
        )
      ).toEqual({});
    });
  });

  describe('QuickAccess: When the choices are read and saved', () => {
    beforeEach(() => {
      stored.clear();
    });

    it('QuickAccess: Then nothing saved reads as no choice at all', async () => {
      expect(await getQuickAccess()).toEqual(noChoices);
    });

    it('QuickAccess: Then saving one choice keeps the others', async () => {
      await setQuickAccess({ start: START_LAST_USED });
      await setQuickAccess({ shortcut: 'template:t-sum' });

      expect(await getQuickAccess()).toEqual({
        ...noChoices,
        start: START_LAST_USED,
        shortcut: 'template:t-sum',
      });
    });

    it('QuickAccess: Then nothing was used before anything is noted', async () => {
      expect(await getLastUsed()).toBe('');
    });

    it('QuickAccess: Then the run form opened last is what was used last', async () => {
      await rememberUse('workflow', researchWorkflow.id);

      expect(await getLastUsed()).toBe(keyOf('workflow', researchWorkflow));
    });

    it('QuickAccess: Then a chat is not noted as used', async () => {
      await rememberUse('chat', 'c1');

      expect(stored.has(STORAGE_KEYS.LAST_USED)).toBe(false);
    });
  });
});
