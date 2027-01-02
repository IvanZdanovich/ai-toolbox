import { EXTENSION_VERSION } from '../../../chrome-extension/constraints/version.constraints.js';

/**
 * Chrome API Mock for Testing
 * Provides a complete mock of the Chrome Extension API
 */

// In-memory storage
const mockStorage = {
  sync: new Map(),
  local: new Map(),
  session: new Map(),
};

// Event listeners registry
const eventListeners = new Map();

/**
 * Create a mock event object with addListener/removeListener
 */
function createMockEvent(name) {
  const listeners = [];
  return {
    addListener: (callback) => {
      listeners.push(callback);
      eventListeners.set(name, listeners);
    },
    removeListener: (callback) => {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    },
    hasListener: (callback) => listeners.includes(callback),
    // Test helper to trigger the event
    _trigger: (...args) => {
      listeners.forEach((cb) => cb(...args));
    },
    _listeners: listeners,
  };
}

/** One end of a runtime port, as chrome.runtime.connect returns it. */
export function createMockPort(name) {
  const onDisconnect = createMockEvent(`port.${name}.onDisconnect`);
  const port = {
    name,
    sent: [],
    connected: true,
    postMessage: (message) => port.sent.push(message),
    disconnect: () => {
      port.connected = false;
    },
    onMessage: createMockEvent(`port.${name}.onMessage`),
    onDisconnect,
    _disconnect: () => {
      port.connected = false;
      onDisconnect._trigger(port);
    },
  };
  return port;
}

// What Chrome charges an item against the quota: its key plus its value as
// JSON, in UTF-8 bytes, with every `<` and line separator written as a
// six-byte escape.
function itemBytes(key, value) {
  const json = JSON.stringify(value).replace(/[<\u2028\u2029]/g, '\\u0000');
  return new TextEncoder().encode(key + json).length;
}

/**
 * Create mock storage area (sync or local). Quotas are enforced the way Chrome
 * does it: a `set` that would break one is refused whole, leaving every item
 * it named untouched.
 */
function createMockStorageArea(storageMap, { quota, quotaPerItem = Infinity }) {
  return {
    setAccessLevel: () => Promise.resolve(),

    get: (keys, callback) => {
      const result = {};
      if (keys === null) {
        storageMap.forEach((value, key) => {
          result[key] = value;
        });
      } else if (typeof keys === 'string') {
        if (storageMap.has(keys)) {
          result[keys] = storageMap.get(keys);
        }
      } else if (Array.isArray(keys)) {
        keys.forEach((key) => {
          if (storageMap.has(key)) {
            result[key] = storageMap.get(key);
          }
        });
      } else if (typeof keys === 'object') {
        Object.keys(keys).forEach((key) => {
          result[key] = storageMap.has(key) ? storageMap.get(key) : keys[key];
        });
      }
      if (callback) {
        callback(result);
      }
      return Promise.resolve(result);
    },

    set: (items, callback) => {
      const next = new Map([...storageMap, ...Object.entries(items)]);
      const total = [...next].reduce((sum, [k, v]) => sum + itemBytes(k, v), 0);
      if (
        Object.entries(items).some(([k, v]) => itemBytes(k, v) > quotaPerItem)
      ) {
        return Promise.reject(new Error('QUOTA_BYTES_PER_ITEM quota exceeded'));
      }
      if (total > quota) {
        return Promise.reject(new Error('QUOTA_BYTES quota exceeded'));
      }

      Object.entries(items).forEach(([key, value]) => {
        storageMap.set(key, value);
      });
      if (callback) {
        callback();
      }
      return Promise.resolve();
    },

    remove: (keys, callback) => {
      const keysArray = Array.isArray(keys) ? keys : [keys];
      keysArray.forEach((key) => storageMap.delete(key));
      if (callback) {
        callback();
      }
      return Promise.resolve();
    },

    clear: (callback) => {
      storageMap.clear();
      if (callback) {
        callback();
      }
      return Promise.resolve();
    },

    // As Chrome does: null counts everything, else only the keys named.
    getBytesInUse: (keys, callback) => {
      const named = keys === null ? null : new Set([keys].flat());
      let size = 0;
      storageMap.forEach((value, key) => {
        if (!named || named.has(key)) {
          size += itemBytes(key, value);
        }
      });
      if (callback) {
        callback(size);
      }
      return Promise.resolve(size);
    },

    QUOTA_BYTES: quota,
    QUOTA_BYTES_PER_ITEM: quotaPerItem,
  };
}

/**
 * Main Chrome API Mock
 */
export const chromeMock = {
  storage: {
    sync: createMockStorageArea(mockStorage.sync, {
      quota: 102400,
      quotaPerItem: 8192,
    }),
    local: createMockStorageArea(mockStorage.local, { quota: 10485760 }),
    session: {
      ...createMockStorageArea(mockStorage.session, { quota: 10485760 }),
      onChanged: createMockEvent('storage.session.onChanged'),
    },
    onChanged: createMockEvent('storage.onChanged'),
  },

  runtime: {
    getPlatformInfo: () => Promise.resolve({ os: 'mac' }),
    id: 'mock-extension-id',
    getURL: (path) => `chrome-extension://mock-extension-id/${path}`,
    getManifest: () => ({
      manifest_version: 3,
      name: 'AI Toolbox',
      version: EXTENSION_VERSION,
    }),
    sendMessage: (message, callback) => {
      if (callback) {
        callback({ success: true });
      }
      return Promise.resolve({ success: true });
    },
    onMessage: createMockEvent('runtime.onMessage'),
    // A port whose far end is the spec: it reads `sent` and calls
    // `_disconnect` to play the other side going away.
    connect: ({ name } = {}) => createMockPort(name),
    onConnect: createMockEvent('runtime.onConnect'),
    onInstalled: createMockEvent('runtime.onInstalled'),
    onStartup: createMockEvent('runtime.onStartup'),
    lastError: null,
  },

  // Every optional permission counts as granted; a spec about a refusal
  // overrides contains or request with vi.spyOn.
  permissions: {
    contains: () => Promise.resolve(true),
    request: () => Promise.resolve(true),
    remove: () => Promise.resolve(true),
    onAdded: createMockEvent('permissions.onAdded'),
    onRemoved: createMockEvent('permissions.onRemoved'),
  },

  scripting: {
    executeScript: () => Promise.resolve([]),
    insertCSS: () => Promise.resolve(),
    // None registered; a spec about registering overrides these.
    getRegisteredContentScripts: () => Promise.resolve([]),
    registerContentScripts: () => Promise.resolve(),
    unregisterContentScripts: () => Promise.resolve(),
  },

  windows: {
    getCurrent: () => Promise.resolve({ id: 1 }),
    create: ({ incognito = false } = {}) =>
      Promise.resolve({ id: 2, incognito, tabs: [{ id: 21, incognito }] }),
    remove: () => Promise.resolve(),
  },

  extension: {
    // Off unless the user turned on "Allow in Incognito".
    isAllowedIncognitoAccess: () => Promise.resolve(false),
  },

  tabs: {
    query: (queryInfo, callback) => {
      const tabs = [{ id: 1, url: 'https://example.com', active: true }];
      if (callback) {
        callback(tabs);
      }
      return Promise.resolve(tabs);
    },
    // As in the side panel, which is not a tab.
    getCurrent: () => Promise.resolve(undefined),
    sendMessage: (tabId, message, callback) => {
      if (callback) {
        callback({ success: true });
      }
      return Promise.resolve({ success: true });
    },
    create: (createProperties, callback) => {
      const tab = { id: Date.now(), ...createProperties };
      if (callback) {
        callback(tab);
      }
      return Promise.resolve(tab);
    },
    get: (tabId) =>
      Promise.resolve({
        id: tabId,
        title: 'Mock page',
        url: 'https://example.com/',
      }),
    remove: () => Promise.resolve(),
    onRemoved: createMockEvent('tabs.onRemoved'),
  },

  // Attaching always works and every command answers with an empty result; a
  // spec about a page overrides sendCommand with vi.spyOn.
  debugger: {
    attach: () => Promise.resolve(),
    detach: () => Promise.resolve(),
    sendCommand: () => Promise.resolve({}),
    onDetach: createMockEvent('debugger.onDetach'),
    onEvent: createMockEvent('debugger.onEvent'),
  },

  contextMenus: {
    create: (createProperties, callback) => {
      if (callback) {
        callback();
      }
    },
    update: (id, updateProperties, callback) => {
      if (callback) {
        callback();
      }
    },
    remove: (menuItemId, callback) => {
      if (callback) {
        callback();
      }
    },
    removeAll: (callback) => {
      if (callback) {
        callback();
      }
      return Promise.resolve();
    },
    onClicked: createMockEvent('contextMenus.onClicked'),
  },

  action: {
    setBadgeText: (details, callback) => {
      if (callback) {
        callback();
      }
    },
    setBadgeBackgroundColor: (details, callback) => {
      if (callback) {
        callback();
      }
    },
    onClicked: createMockEvent('action.onClicked'),
  },

  // Manifest V3 returns a promise from these as well as invoking the
  // callback; background.js relies on the promise to swallow a failed
  // welcome notification, so the double has to return one too.
  notifications: {
    create: (notificationId, options, callback) => {
      if (callback) {
        callback(notificationId);
      }
      return Promise.resolve(notificationId);
    },
    clear: (notificationId, callback) => {
      if (callback) {
        callback(true);
      }
      return Promise.resolve(true);
    },
  },

  // No key is bound until a case says so with vi.spyOn on getAll.
  commands: {
    getAll: () => Promise.resolve([]),
    onCommand: createMockEvent('commands.onCommand'),
  },

  sidePanel: {
    open: (_options) => Promise.resolve(),
    setPanelBehavior: (_behavior) => Promise.resolve(),
  },

  i18n: {
    getMessage: (messageName, _substitutions) => messageName,
    getUILanguage: () => 'en',
  },
};

/**
 * Test Utilities
 */
export const testUtils = {
  // Reset all mock storage
  resetStorage: () => {
    mockStorage.sync.clear();
    mockStorage.local.clear();
    mockStorage.session.clear();
  },

  // Get current storage state (for assertions)
  getStorageState: (area = 'sync') => {
    const map = mockStorage[area];
    return Object.fromEntries(map);
  },

  // Set storage state (for setup)
  setStorageState: (state, area = 'sync') => {
    const map = mockStorage[area];
    map.clear();
    Object.entries(state).forEach(([key, value]) => {
      map.set(key, value);
    });
  },

  // Add to storage state without clearing what is there (for setup)
  addStorageState: (state, area = 'sync') => {
    Object.entries(state).forEach(([key, value]) => {
      mockStorage[area].set(key, value);
    });
  },

  // Trigger an event
  triggerEvent: (eventPath, ...args) => {
    const listeners = eventListeners.get(eventPath);
    if (listeners) {
      listeners.forEach((cb) => cb(...args));
    }
  },

  // Wait for async operations
  waitFor: (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms)),

  // Create a spy function
  createSpy: (returnValue) => {
    const calls = [];
    const fn = (...args) => {
      calls.push(args);
      return typeof returnValue === 'function'
        ? returnValue(...args)
        : returnValue;
    };
    fn.calls = calls;
    fn.callCount = () => calls.length;
    fn.lastCall = () => calls[calls.length - 1];
    fn.reset = () => {
      calls.length = 0;
    };
    return fn;
  },
};

/**
 * Install mock globally
 */
export function installChromeMock() {
  globalThis.chrome = chromeMock;
  return chromeMock;
}

/**
 * Uninstall mock
 */
export function uninstallChromeMock() {
  // A module booted by one case must not answer events raised by the next.
  eventListeners.forEach((listeners) => listeners.splice(0));
  delete globalThis.chrome;
}

export default chromeMock;
