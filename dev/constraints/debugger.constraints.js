// Boundaries owned by the browser tool's use of chrome.debugger.

// The one file allowed to touch chrome.debugger, which can do anything to a
// tab; every other file goes through it.
export const DEBUGGER_OWNER = 'chrome-extension/shared/browser/cdp-session.js';

// Files held to that.
export const DEBUGGER_SCOPE = ['chrome-extension/**/*.js'];
