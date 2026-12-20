import { STORAGE_KEYS } from '../constants.js';

/**
 * Templates and workflows (the library) live on this computer, where there is
 * no size limit. Chrome's synced storage holds 100 KB for everything, so a copy
 * of the library goes there only while it fits; other devices take that copy
 * when it is newer than what they have. Once it no longer fits, the copy is
 * removed, so no device takes an old one, and Settings says syncing is paused.
 * While it is, this computer takes no copy either: one saved by a device that
 * never had this library would replace it.
 *
 * The library state kept on this computer: `updatedAt`, the version it holds;
 * `shared`, whether that version is the synced copy; `bytes`, its size.
 */

const {
  TEMPLATES,
  WORKFLOWS,
  TEMPLATES_SEEDED,
  WORKFLOWS_SEEDED,
  LIBRARY_COPY,
  LIBRARY_STATE,
} = STORAGE_KEYS;

// Versions up to 1.0.1 kept these in synced storage.
const MOVED_KEYS = [TEMPLATES, WORKFLOWS, TEMPLATES_SEEDED, WORKFLOWS_SEEDED];

// Room kept for the chunk keys a large copy is split under.
const CHUNK_OVERHEAD = 1024;

const sizeOf = (value) => new TextEncoder().encode(value).length;

export class LibrarySync {
  constructor(store) {
    this.store = store;
    this.ready = null;
  }

  /** Resolves once the library on this computer is current. Rejects when
   * what is still in synced storage could not be read: taken for "nothing",
   * the next save would replace the user's library. */
  whenReady() {
    this.ready ??= this.start().catch((error) => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  async start() {
    this.listen();
    await this.moveOldLayout();
    try {
      await this.adopt();
    } catch (error) {
      // This computer's library stands until the copy can be read.
      console.error('Failed to take the synced library:', error);
    }
  }

  // Saved on another device: take it, if it is newer.
  listen() {
    if (this.listening) {
      return;
    }
    this.listening = true;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (
        area === 'sync' &&
        Object.keys(changes).some((key) => key.startsWith(LIBRARY_COPY))
      ) {
        this.adopt().catch((error) => {
          console.error('Failed to take the synced library:', error);
        });
      }
    });
  }

  local(key) {
    return this.store.read(key, chrome.storage.local);
  }

  // Anything still in synced storage is moved here, and leaves sync only once
  // it is saved here.
  async moveOldLayout() {
    const moved = [];
    for (const key of MOVED_KEYS) {
      const old = await this.store.read(key, chrome.storage.sync);
      if (old === undefined) {
        continue;
      }
      if (
        (await this.local(key)) === undefined &&
        !(await this.store.set(key, old))
      ) {
        return;
      }
      moved.push(key);
    }
    if (moved.length === 0) {
      return;
    }
    for (const key of moved) {
      await this.store.enqueue(() =>
        this.store.erase(key, chrome.storage.sync)
      );
    }
    await this.share();
  }

  async adopt() {
    const copy = await this.store.read(LIBRARY_COPY, chrome.storage.sync);
    const state = (await this.local(LIBRARY_STATE)) ?? {};
    // `shared: false` is a library that exists nowhere but here.
    if (
      !copy ||
      state.shared === false ||
      copy.updatedAt <= (state.updatedAt ?? 0)
    ) {
      return false;
    }
    await this.store.set(TEMPLATES, copy.templates ?? []);
    await this.store.set(WORKFLOWS, copy.workflows ?? []);
    // What came from another device is never replaced by starter templates.
    await this.store.set(TEMPLATES_SEEDED, true);
    await this.store.set(WORKFLOWS_SEEDED, true);
    await this.store.set(LIBRARY_STATE, {
      updatedAt: copy.updatedAt,
      shared: true,
      bytes: sizeOf(JSON.stringify(copy)),
    });
    return true;
  }

  // What synced storage has free for the copy: its quota, less everything
  // else in it.
  async room() {
    const sync = chrome.storage.sync;
    const copyKeys = [
      LIBRARY_COPY,
      `${LIBRARY_COPY}_chunks`,
      ...(await this.store.chunkKeys(LIBRARY_COPY, sync)),
    ];
    const [all, copy] = await Promise.all([
      sync.getBytesInUse(null),
      sync.getBytesInUse(copyKeys),
    ]);
    return sync.QUOTA_BYTES - (all - copy) - CHUNK_OVERHEAD;
  }

  /** After this computer's library changed: sync a copy, if it fits. */
  async share() {
    const updatedAt = Date.now();
    const copy = {
      updatedAt,
      templates: (await this.local(TEMPLATES)) ?? [],
      workflows: (await this.local(WORKFLOWS)) ?? [],
    };
    const text = JSON.stringify(copy);
    const bytes = sizeOf(text);
    // Written first: this computer's own copy, coming back as a change, is
    // then not newer than what it holds.
    await this.store.set(LIBRARY_STATE, { updatedAt, shared: true, bytes });

    // A large copy is stored in chunks of JSON text, escaped once more.
    const fits = sizeOf(JSON.stringify(text)) <= (await this.room());
    if (fits && (await this.store.set(LIBRARY_COPY, copy))) {
      return true;
    }
    await this.store.enqueue(() =>
      this.store.erase(LIBRARY_COPY, chrome.storage.sync)
    );
    await this.store.set(LIBRARY_STATE, { updatedAt, shared: false, bytes });
    return false;
  }

  async status() {
    await this.whenReady();
    return (await this.local(LIBRARY_STATE)) ?? { shared: false, bytes: 0 };
  }
}
