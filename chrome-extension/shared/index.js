/**
 * What the extension's pages and service worker share, and the only way in
 * from outside shared/ (with components/index.js for the UI).
 *
 * Inside, files are grouped by what they are about:
 *   storage/   Chrome storage: chunking, the library's sync copy, the settings' two parts
 *   ai/        the AI providers, the calls to them, and Chrome's own model
 *   library/   templates and workflows, their starters, and runs started
 *              from a page selection
 *   agent/     workflow agent runs, their tools, and the chat that uses
 *              templates as skills
 *   browser/   the agent's own browser tab, driven through chrome.debugger
 * with what all of them use at the top: constants, helpers, events, icons and
 * History. The folders are not modules of their own: files import each other
 * directly, since the library and the agent each use the other, and an
 * index.js per folder would make that a cycle. See extension.adr-8.
 */
export { default as storage } from './storage/storage.js';
export { default as aiService } from './ai/ai-service.js';
export { default as templateManager } from './library/template-manager.js';
export { default as workflowManager } from './library/workflow-manager.js';
export { default as historyManager } from './history-manager.js';
export { default as IconHelper } from './icon-helper.js';
export {
  formatRelativeTime,
  truncateText,
  debounce,
  copyToClipboard,
  sanitizeText,
  downloadAsJson,
  parseJsonFile,
} from './helpers.js';
export {
  EVENTS,
  HISTORY_STATUS,
  STORAGE_KEYS,
  WORKFLOW_STEP_TYPES,
  EXTENSION_VERSION,
  EMPTY_API_KEYS,
  LIMITS,
} from './constants.js';
export { AI_PROVIDERS, normalizeProviderId } from './ai/providers.js';
export {
  needsMoreThanSelection,
  selectionInputs,
  templateForSelection,
} from './library/selection-run.js';
export { onRunRequested, requestRun } from './library/run-request.js';
export {
  SHORTCUT_COMMAND,
  START_LAST_USED,
  entryKey,
  getLastUsed,
  getQuickAccess,
  menuEntries,
  opensPanel,
  rememberUse,
  resolveEntry,
  selectionPrefill,
  setQuickAccess,
  shortcutEntry,
  startEntry,
} from './library/quick-access.js';
export {
  browserLanguage,
  getPageButton,
  pageActionInputs,
  pageActionOpensPanel,
  pageEntries,
  setPageButton,
} from './library/page-actions.js';
export { default as agentRuntime } from './agent/agent-runtime.js';
export { markdownHTML } from './components/markdown.js';
export {
  askForSiteAccess,
  giveUpSiteAccess,
  hasSiteAccess,
  sitePattern,
  workflowNeedsSites,
} from './site-access.js';
export { releaseTabsOfClosedPages } from './browser/cdp-session.js';
export {
  CHROME_PAGES,
  OFFER_TEXT,
  chromeModelOffer,
  downloadChromeModel,
} from './ai/chrome-ai.js';
