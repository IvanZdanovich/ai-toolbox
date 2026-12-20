/**
 * Origin: storage.adr-2. The library of templates and workflows: kept on this computer, with a copy
 * in Chrome's synced storage while it fits, which other devices take when it
 * is newer than theirs (shared/storage/library-sync.js through shared/storage/storage.js).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';

const { TEMPLATES, WORKFLOWS, TEMPLATES_SEEDED, LIBRARY_COPY, LIBRARY_STATE } =
  STORAGE_KEYS;

async function openStorage() {
  vi.resetModules();
  return (await import('../../../chrome-extension/shared/storage/storage.js'))
    .default;
}

// As another device does: its copy arrives in sync, announced by Chrome.
async function copyArrives(copy) {
  await chromeMock.storage.sync.set({ [LIBRARY_COPY]: copy });
  testUtils.triggerEvent(
    'storage.onChanged',
    { [LIBRARY_COPY]: { newValue: copy } },
    'sync'
  );
}

describe('LibrarySync: Given the library sync against the real storage module', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.restoreAllMocks();
  });

  describe('LibrarySync: When it is saved', () => {
    it('LibrarySync: Then it is kept here and a copy is synced', async () => {
      const storage = await openStorage();
      const templates = [{ id: 't1', name: 'Mine', prompt: 'x' }];

      await storage.setTemplates(templates);

      expect(testUtils.getStorageState('local')[TEMPLATES]).toEqual(templates);
      expect(testUtils.getStorageState('sync')[LIBRARY_COPY]).toMatchObject({
        templates,
        workflows: [],
      });
      expect(await storage.getLibrarySync()).toMatchObject({ shared: true });
    });

    it('LibrarySync: Then starter templates are not synced, so they replace no other device’s library', async () => {
      const storage = await openStorage();

      await storage.setTemplates([{ id: 's', name: 'Starter' }], {
        share: false,
      });

      expect(testUtils.getStorageState('sync')[LIBRARY_COPY]).toBeUndefined();
    });

    it('LibrarySync: Then once it no longer fits, syncing pauses and says by how much', async () => {
      const storage = await openStorage();
      await storage.setTemplates([{ id: 't1', name: 'Small' }]);

      await storage.setTemplates([{ id: 't2', prompt: 'y'.repeat(150000) }]);

      expect(
        Object.keys(testUtils.getStorageState('sync')).some((key) =>
          key.startsWith(LIBRARY_COPY)
        )
      ).toBe(false);
      const status = await storage.getLibrarySync();
      expect(status.shared).toBe(false);
      expect(status.bytes).toBeGreaterThan(150000);
    });
  });

  describe('LibrarySync: When another device saves a newer copy', () => {
    it('LibrarySync: Then this computer takes it, and is never seeded over it', async () => {
      const storage = await openStorage();
      await storage.setTemplates([{ id: 'old', name: 'Old' }]);
      const copy = {
        updatedAt: Date.now() + 1000,
        templates: [{ id: 'new', name: 'From the laptop' }],
        workflows: [{ id: 'w', name: 'Flow' }],
      };

      await copyArrives(copy);

      await vi.waitFor(() =>
        expect(testUtils.getStorageState('local')[TEMPLATES]).toEqual(
          copy.templates
        )
      );
      expect(testUtils.getStorageState('local')[WORKFLOWS]).toEqual(
        copy.workflows
      );
      expect(testUtils.getStorageState('local')[TEMPLATES_SEEDED]).toBe(true);
    });

    it('LibrarySync: Then an older copy is left alone', async () => {
      const storage = await openStorage();
      const mine = [{ id: 'mine', name: 'Newer here' }];
      await storage.setTemplates(mine);

      await copyArrives({ updatedAt: 1, templates: [], workflows: [] });
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(testUtils.getStorageState('local')[TEMPLATES]).toEqual(mine);
    });

    it('LibrarySync: Then a library here too large to sync is kept, also after a restart', async () => {
      const storage = await openStorage();
      const mine = [{ id: 'mine', prompt: 'y'.repeat(150000) }];
      await storage.setTemplates(mine);

      await copyArrives({
        updatedAt: Date.now() + 1000,
        templates: [{ id: 'old', name: 'Small, edited on the laptop' }],
        workflows: [],
      });
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(testUtils.getStorageState('local')[TEMPLATES]).toEqual(mine);
      const reopened = await openStorage();
      expect(await reopened.getTemplates()).toEqual(mine);
      expect(await reopened.getLibrarySync()).toMatchObject({ shared: false });
    });

    it('LibrarySync: Then a new device takes the copy before anything is read', async () => {
      const copy = {
        updatedAt: 5,
        templates: [{ id: 'synced', name: 'Synced' }],
        workflows: [],
      };
      testUtils.setStorageState({ [LIBRARY_COPY]: copy });
      const storage = await openStorage();

      expect(await storage.getTemplates()).toEqual(copy.templates);
      expect(await storage.getTemplatesSeeded()).toBe(true);
      expect(testUtils.getStorageState('local')[LIBRARY_STATE]).toMatchObject({
        updatedAt: 5,
        shared: true,
      });
    });
  });

  describe('LibrarySync: When an older version left the library in sync', () => {
    it('LibrarySync: Then it moves here, leaves sync, and comes back as the copy', async () => {
      const templates = [{ id: 'legacy', name: 'From 1.0.1' }];
      testUtils.setStorageState({
        [TEMPLATES]: templates,
        [TEMPLATES_SEEDED]: true,
      });
      const storage = await openStorage();

      expect(await storage.getTemplates()).toEqual(templates);
      const sync = testUtils.getStorageState('sync');
      expect(sync[TEMPLATES]).toBeUndefined();
      expect(sync[TEMPLATES_SEEDED]).toBeUndefined();
      expect(sync[LIBRARY_COPY].templates).toEqual(templates);
    });

    it('LibrarySync: Then if sync cannot be read, nothing is read as empty, and it tries again', async () => {
      const templates = [{ id: 'legacy', name: 'Keep me' }];
      testUtils.setStorageState({ [TEMPLATES]: templates });
      const storage = await openStorage();
      const read = vi
        .spyOn(chromeMock.storage.sync, 'get')
        .mockRejectedValue(new Error('read failed'));

      await expect(storage.getTemplates()).rejects.toThrow('read failed');

      read.mockRestore();
      expect(await storage.getTemplates()).toEqual(templates);
    });
  });
});
