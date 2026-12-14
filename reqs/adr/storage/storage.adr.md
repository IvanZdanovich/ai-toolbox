# Storage — decisions

## storage.adr-1 — Run history stays on the device

- **status:** accepted
- **date:** 2026-12-14
- **context:** templates, workflows, settings and history shared the 100 KB of `chrome.storage.sync`. Full results filled it after about two dozen runs, after which every save failed, templates included.
- **decision:** history lives in `chrome.storage.local`; everything the user authors stays in sync. Rejected: a lower entry cap or truncated results, which only delay the same failure and lose the results people come back for.
- **consequences:** history no longer follows the user between devices. History synced by an earlier version is merged into the local copy on first read and leaves sync only once that copy is saved; a second device that has not updated by then loses sight of the synced entries, keeping whatever the first device took over.
- **constraints:** `MAX_HISTORY_ENTRIES` (`chrome-extension/constraints/history.constraints.js`), `STORAGE_CHUNK_SIZE` (`chrome-extension/constraints/storage.constraints.js`)
- **rules:** none
- **spec_changes:** functional · implementation
- **specs_affected:** unit (`storage.spec.js`) · integration (`history-manager.integration.spec.js`)
- **links:** none
