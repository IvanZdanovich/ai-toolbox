import storage from '../storage/storage.js';
import { STORAGE_KEYS } from '../constants.js';
import { MAX_MENU_TEMPLATES } from '../../constraints/template.constraints.js';
import { MAX_MENU_ENTRIES } from '../../constraints/quick-access.constraints.js';

export { SHORTCUT_COMMAND } from '../../constraints/quick-access.constraints.js';
import { describeWorkflowInputs } from './workflow-schema.js';
import { needsMoreThanSelection, selectionInputs } from './selection-run.js';

/**
 * The ways to a template or workflow that skip the lists: what the side panel
 * opens on, what the right-click menu lists, and what the keyboard shortcut runs on the selected text.
 *
 * Each choice is kept as a key, `template:<id>` or `workflow:<id>`, never as a
 * copy: a renamed template keeps its place, and one that was deleted is left
 * out where the choice is read, so deleting needs no clean-up here.
 *
 * `library` is `{templates, workflows}` throughout.
 */

const TYPES = ['template', 'workflow'];

// The panel opens on its lists; the menu lists the first templates.
const DEFAULTS = { start: '', menu: null, shortcut: '' };

/** What `start` holds to open whatever was used last. */
export const START_LAST_USED = 'last';

export function entryKey(type, id) {
  return `${type}:${id}`;
}

/** The template or workflow a key names, as `{type, item}`, if it still exists. */
export function resolveEntry(key, { templates = [], workflows = [] }) {
  const split = String(key ?? '').indexOf(':');
  const type = String(key ?? '').slice(0, split);
  const id = String(key ?? '').slice(split + 1);
  if (split < 1 || !TYPES.includes(type)) {
    return null;
  }
  const item = (type === 'template' ? templates : workflows).find(
    (candidate) => candidate.id === id
  );
  return item ? { type, item } : null;
}

/** The entry the panel opens on, or null for its lists. */
export function startEntry(choices, lastUsed, library) {
  const key = choices.start === START_LAST_USED ? lastUsed : choices.start;
  return resolveEntry(key, library);
}

/**
 * What the right-click menu lists, and how many templates it leaves out. Until
 * the user chooses, the first templates, as before there was a choice; then
 * what was chosen, in the order chosen.
 */
export function menuEntries(choices, library) {
  if (!Array.isArray(choices.menu)) {
    const templates = library.templates ?? [];
    return {
      entries: templates
        .slice(0, MAX_MENU_TEMPLATES)
        .map((item) => ({ type: 'template', item })),
      more: Math.max(0, templates.length - MAX_MENU_TEMPLATES),
    };
  }
  return {
    entries: choices.menu
      .map((key) => resolveEntry(key, library))
      .filter(Boolean)
      .slice(0, MAX_MENU_ENTRIES),
    more: 0,
  };
}

/** What the keyboard shortcut runs, or null while nothing is set. */
export function shortcutEntry(choices, library) {
  return resolveEntry(choices.shortcut, library);
}

/**
 * Whether running it on a selection takes the side panel: a workflow always
 * does, as its steps run there; a template only when the selection and its
 * defaults leave something to fill in.
 */
export function opensPanel({ type, item }) {
  return type === 'workflow' || needsMoreThanSelection(item);
}

/** The run form's values for a selection: it fills the input it fits. */
export function selectionPrefill({ type, item }, library, selectedText) {
  if (type === 'template') {
    return selectionInputs(item, selectedText);
  }
  const inputs = describeWorkflowInputs(item, library.templates ?? []);
  return inputs.length > 0 ? selectionInputs({ inputs }, selectedText) : {};
}

export async function getQuickAccess() {
  return { ...DEFAULTS, ...(await storage.get(STORAGE_KEYS.QUICK_ACCESS)) };
}

export async function setQuickAccess(changes) {
  return storage.set(STORAGE_KEYS.QUICK_ACCESS, {
    ...(await getQuickAccess()),
    ...changes,
  });
}

/** Notes a template or workflow whose run form was opened. */
export async function rememberUse(type, id) {
  if (TYPES.includes(type) && id) {
    await storage.set(STORAGE_KEYS.LAST_USED, entryKey(type, id));
  }
}

export async function getLastUsed() {
  return (await storage.get(STORAGE_KEYS.LAST_USED)) ?? '';
}
