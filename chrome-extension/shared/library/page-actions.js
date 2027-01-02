import storage from '../storage/storage.js';
import { STORAGE_KEYS } from '../constants.js';
import { extractVariables } from '../helpers.js';
import { workflowNeedsBrowser } from '../site-access.js';
import {
  MAX_PAGE_ACTIONS,
  MAX_TEXT_AROUND_CHARS,
} from '../../constraints/page-button.constraints.js';
import { resolveEntry } from './quick-access.js';
import { selectionInputs } from './selection-run.js';
import { describeWorkflowInputs } from './workflow-schema.js';

/**
 * The button beside text selected on a page: the sites it is on, the actions
 * it lists, and what each action is filled in with. An entry is
 * `{type, item}` and `library` is `{templates, workflows}`, as in
 * quick-access.js.
 */

// A field of this name gets the text around the selection, and its links.
export const TEXT_AROUND_FIELD = 'text_around_it';

// Fields that hold the reader's own language or culture, filled from the one
// setting, so an action needs no form to be right for them.
const LANGUAGE_FIELDS = ['reader_language', 'to_language', 'target_culture'];

// Listed until the user chooses. By name, since a starter gets its id when it
// is added to the library; one that was renamed or deleted is left out.
const DEFAULT_ACTIONS = [
  ['template', 'Define in Context'],
  ['template', 'Explain an Idiom'],
  ['template', 'Idiom Localization'],
  ['workflow', 'Fact-Check a Claim'],
  ['workflow', 'Find the Source'],
];

// `sites` are match patterns. None, until the user turns one on.
const DEFAULTS = { sites: [], actions: null, language: '' };

export async function getPageButton() {
  return { ...DEFAULTS, ...(await storage.get(STORAGE_KEYS.PAGE_BUTTON)) };
}

export async function setPageButton(changes) {
  return storage.set(STORAGE_KEYS.PAGE_BUTTON, {
    ...(await getPageButton()),
    ...changes,
  });
}

/** What the button lists, in order. */
export function pageEntries({ actions }, library) {
  const entries = Array.isArray(actions)
    ? actions.map((key) => resolveEntry(key, library))
    : DEFAULT_ACTIONS.map(([type, name]) => {
        const items =
          type === 'template' ? library.templates : library.workflows;
        const item = (items ?? []).find((other) => other.name === name);
        return item && { type, item };
      });
  return entries.filter(Boolean).slice(0, MAX_PAGE_ACTIONS);
}

function fieldsOf({ type, item }, library) {
  return type === 'workflow'
    ? describeWorkflowInputs(item, library.templates ?? [])
    : (item.inputs ?? extractVariables(item.prompt).map((name) => ({ name })));
}

const fillsItself = ({ name }) =>
  name === TEXT_AROUND_FIELD || LANGUAGE_FIELDS.includes(name);

/**
 * Whether an action has to open the side panel: when it leaves a field for
 * the user, or drives a browser tab, which asks the user things as it goes.
 */
export function pageActionOpensPanel(entry, library) {
  if (entry.type === 'workflow' && workflowNeedsBrowser(entry.item)) {
    return true;
  }
  const asked = fieldsOf(entry, library).filter((field) => !fillsItself(field));
  const filled = Object.keys(selectionInputs({ inputs: asked }, 'x'));
  return asked.some(
    ({ name, defaultValue }) => !filled.includes(name) && !defaultValue
  );
}

/** The browser's language in English, as "Polish": what the prompts expect. */
export function browserLanguage() {
  const code = chrome.i18n.getUILanguage();
  return (
    new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? 'English'
  );
}

/** An action's fields, filled from the page and the language setting. */
export function pageActionInputs(entry, library, { text, around, language }) {
  const fields = fieldsOf(entry, library);
  const values = selectionInputs(
    { inputs: fields.filter((field) => !fillsItself(field)) },
    text
  );
  for (const { name, defaultValue } of fields) {
    if (name === TEXT_AROUND_FIELD) {
      values[name] = around.slice(0, MAX_TEXT_AROUND_CHARS) || 'not given';
    } else if (LANGUAGE_FIELDS.includes(name)) {
      values[name] = language || browserLanguage();
    } else {
      values[name] ??= defaultValue ?? '';
    }
  }
  return values;
}
