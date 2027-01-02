// Boundaries owned by the storage layer: the keys it owns and the chunk
// size it splits large values into.

// In stored bytes, not characters. Chrome's storage.sync per-item limit is
// 8,192 bytes, key included; stay under it with headroom.
export const STORAGE_CHUNK_SIZE = 7000;

export const STORAGE_KEYS = {
  TEMPLATES: 'templates',
  WORKFLOWS: 'workflows',
  HISTORY: 'history',
  HISTORY_LIMITS: 'history_limits',
  SETTINGS: 'settings',
  // The API keys, kept on this device only (local): settings are synced,
  // and sync would copy them to every computer signed in to the profile.
  API_KEYS: 'api_keys',
  TEMPLATES_SEEDED: 'templates_seeded',
  WORKFLOWS_SEEDED: 'workflows_seeded',
  // Whether to use Chrome's built-in AI on this computer.
  BROWSER_AI: 'browser_ai',
  // Whether the animated toolbox speaks for the extension, on every device.
  ASSISTANT: 'assistant',
  // The synced copy of templates and workflows, while it fits (sync).
  LIBRARY_COPY: 'library',
  // Which version of the library this device holds, and whether it is
  // synced (local).
  LIBRARY_STATE: 'library_sync',
  // What the panel opens on, what the right-click menu lists, and what each
  // keyboard shortcut runs, on every device (sync).
  QUICK_ACCESS: 'quick_access',
  // The button beside selected text: the sites it is on, its actions and the
  // reader's language (local: Chrome gives site access per device).
  PAGE_BUTTON: 'page_button',
  // The template or workflow whose run form was opened last (local).
  LAST_USED: 'last_used',
};
