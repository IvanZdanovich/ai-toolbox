import {
  templateManager,
  workflowManager,
  historyManager,
  formatRelativeTime,
  STORAGE_KEYS,
} from '../shared/index.js';
import {
  historyEntryHTML,
  templateCardHTML,
  workflowCardHTML,
} from './list-entries.js';

// What differs between the panel's three lists. Each is kept in an app field
// of the same name.
export const LISTS = {
  templates: {
    storageKey: STORAGE_KEYS.TEMPLATES,
    manager: templateManager,
    search: (query) => templateManager.searchTemplates(query),
    entryHTML: templateCardHTML,
    prefix: 'template',
    meta: ({ description }) => description || '',
  },
  workflows: {
    storageKey: STORAGE_KEYS.WORKFLOWS,
    manager: workflowManager,
    search: (query) => workflowManager.searchWorkflows(query),
    entryHTML: workflowCardHTML,
    prefix: 'workflow',
    meta: ({ description }) => description || '',
  },
  history: {
    storageKey: STORAGE_KEYS.HISTORY,
    manager: historyManager,
    search: (query) => historyManager.searchHistory(query),
    entryHTML: historyEntryHTML,
    prefix: 'history',
    meta: ({ timestamp }) => formatRelativeTime(timestamp),
  },
};
