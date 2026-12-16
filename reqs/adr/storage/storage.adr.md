# Storage — decisions

## storage.adr-1 — Run history stays on the device

- **status:** accepted
- **date:** 2026-12-14
- **context:** templates, workflows, settings and history shared the 100 KB of `chrome.storage.sync`. Full results filled it after about two dozen runs, after which every save failed, templates included.
- **decision:** history lives in `chrome.storage.local`; everything the user authors stays in sync. Rejected: a lower entry cap or truncated results, which only delay the same failure and lose the results people come back for.
- **consequences:** history no longer follows the user between devices. History synced by an earlier version is merged into the local copy on first read and leaves sync only once that copy is saved; a second device that has not updated by then loses
  sight of the synced entries, keeping whatever the first device took over.
- **constraints:** `MAX_HISTORY_ENTRIES` (`chrome-extension/constraints/history.constraints.js`), `STORAGE_CHUNK_SIZE` (`chrome-extension/constraints/storage.constraints.js`)
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`storage.spec.js`) · integration (`history-manager.integration.spec.js`)
- **links:** none

## storage.adr-2 — The library lives on the device, with a synced copy while it fits

- **status:** accepted
- **date:** 2026-12-15
- **context:** templates and workflows shared the 100 KB of `chrome.storage.sync` with settings and keys, a limit Chrome sets and nothing raises. A few long templates filled it, after which every save failed. Users asked for more room, and still want
  their library on every device.
- **decision:** templates, workflows and their seeded flags live in `chrome.storage.local`, with the `unlimitedStorage` permission. After each save, `shared/library-sync.js` writes one copy of both lists to sync (`library`, chunked, with an
  `updatedAt`) if it fits in what sync has free; a device takes a copy newer than the version it holds (`library_sync`, local), at start and whenever the copy changes. A copy that no longer fits is removed, so no device takes an old one, and Settings
  says syncing has paused and why. Starter templates and workflows are written without a copy, so a new device that seeds before its sync arrives replaces nobody's library. Rejected: local only, which drops the cross-device library users rely on;
  compressing and spreading the library over more sync items, which only moves the limit.
- **consequences:** the last device to save wins, as before. A library over the limit stays on each device until it fits again; Export Data and Import Data move it meanwhile. Data an earlier version kept in sync moves here on first read, and leaves
  sync only once saved; if sync cannot be read, the library is not read as empty, and the move is tried again. `settings-migration.js` was split out of `storage.js` to keep it under the line limit.
- **constraints:** `STORAGE_KEYS.LIBRARY_COPY`, `STORAGE_KEYS.LIBRARY_STATE`, `STORAGE_CHUNK_SIZE` (`chrome-extension/constraints/storage.constraints.js`)
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** integration (`library-sync.integration.spec.js`, `template-manager.integration.spec.js`, `workflow-manager.integration.spec.js`, `settings.integration.spec.js`) · unit (`storage.spec.js`)
- **links:** storage.adr-1

## storage.adr-3 — API keys stay on the device that entered them

- **status:** superseded
- **date:** 2026-12-16
- **context:** settings, API keys included, were kept in `chrome.storage.sync`, so a key typed on one computer reached every computer signed in to the same Chrome profile, and Google's sync servers. A key is a secret that spends money; the user does
  not want it on several devices.
- **decision:** `storage.setSettings` writes the keys to `api_keys` in `chrome.storage.local` and the rest of the settings to sync without them; `storage.getSettings` puts them back together, so callers still see one settings object. Keys an earlier
  version synced are moved here and removed from sync on first read. Rejected: encrypting the keys in sync, since the decryption key would have to sync too; asking for the key on every start, which no provider workflow tolerates.
- **consequences:** each computer needs its own key, and Settings says so under the key field. A device still on an older version can sync a key again; the next read on an updated device moves it out. Backups already left keys out.
- **constraints:** `STORAGE_KEYS.API_KEYS` (`chrome-extension/constraints/storage.constraints.js`)
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`storage.spec.js`) · integration (`settings.integration.spec.js`, `editor-tab.integration.spec.js`)
- **links:** storage.adr-2 · superseded by storage.adr-4

## storage.adr-4 — API keys stay on the device, with no conversion of older stored shapes

- **status:** accepted
- **date:** 2026-12-16
- **context:** storage.adr-3 kept the keys in `chrome.storage.local` and also converted what older versions had stored: keys left in synced settings, the single `apiKey` field, retired provider ids and the `geminiModel` field. The extension has no
  users yet, so no stored data has an older shape, and each conversion was code, a contract field and specs kept for nobody.
- **decision:** settings are stored in two parts, the keys in `api_keys` on this device and the rest in sync, and `storage/settings-parts.js` only joins and splits them, filling in defaults, including slots for providers added later. The settings
  object no longer carries an `apiKey` field; a provider's key is read from `apiKeys`. An unknown provider id still falls back to the mock provider. Rejected: keeping the conversions until a first release, which would keep testing shapes that no
  stored data has.
- **consequences:** settings code is shorter, and every caller reads keys one way. Settings saved by a build from before this change, on a developer's machine, lose their key and provider choice and must be entered again. Once the extension has
  users, a change to the stored shape needs its conversion again, recorded as its own entry.
- **constraints:** `STORAGE_KEYS.API_KEYS`, `STORAGE_KEYS.SETTINGS` (`chrome-extension/constraints/storage.constraints.js`)
- **rules:** none
- **spec_changes:** implementation
- **specs_affected:** unit (`storage.spec.js`, `providers.spec.js`, `ai-service.spec.js`) · integration (`settings.integration.spec.js`, `editor-tab.integration.spec.js`, `background.integration.spec.js`, `agent-runtime.integration.spec.js`)
- **links:** supersedes storage.adr-3
