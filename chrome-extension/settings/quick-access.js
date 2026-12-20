import {
  SHORTCUT_COMMAND,
  entryKey,
  getQuickAccess,
  menuEntries,
  sanitizeText,
  setQuickAccess,
  storage,
  LIMITS,
  START_LAST_USED,
} from '../shared/index.js';
import { Toast } from '../shared/components/index.js';

// The "Start-up, menu and shortcut" section of Settings: what the side panel
// opens on, what the right-click menu lists, and what the keyboard shortcut
// runs. Like the History limits, saved as soon as one is changed, apart from
// the form's Save, and applied at once.

const SHORTCUTS_PAGE = 'chrome://extensions/shortcuts';

async function loadLibrary() {
  const [templates, workflows] = await Promise.all([
    storage.getTemplates(),
    storage.getWorkflows(),
  ]);
  return { templates, workflows };
}

// The key Chrome has bound to the shortcut, '' while none is.
async function boundKey() {
  const commands = (await chrome.commands?.getAll?.()) ?? [];
  return commands.find(({ name }) => name === SHORTCUT_COMMAND)?.shortcut ?? '';
}

// Templates, then workflows, as <option>s; `first` goes before them.
function entryOptions({ templates, workflows }, selected, first) {
  const group = (label, type, items) =>
    items.length === 0
      ? ''
      : `<optgroup label="${label}">${items
          .map(({ id, name }) => {
            const key = entryKey(type, id);
            return `<option value="${sanitizeText(key)}"${key === selected ? ' selected' : ''}>${sanitizeText(name)}</option>`;
          })
          .join('')}</optgroup>`;
  return (
    first
      .map(
        ([value, label]) =>
          `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`
      )
      .join('') +
    group('Templates', 'template', templates) +
    group('Workflows', 'workflow', workflows)
  );
}

function menuChecklist({ templates, workflows }, chosen) {
  const row = (type, { id, name }) => {
    const key = entryKey(type, id);
    return `<label class="checkbox-row">
        <input type="checkbox" value="${sanitizeText(key)}"${chosen.includes(key) ? ' checked' : ''} />
        ${sanitizeText(name)}${type === 'workflow' ? ' <span class="form-help">(workflow)</span>' : ''}
      </label>`;
  };
  return [
    ...templates.map((item) => row('template', item)),
    ...workflows.map((item) => row('workflow', item)),
  ].join('');
}

async function save(changes, message) {
  try {
    if (!(await setQuickAccess(changes))) {
      throw new Error('Chrome storage refused it');
    }
    Toast.show(message, 'success');
  } catch (error) {
    console.error('Failed to save the quick access choices:', error);
    Toast.show(`Could not save: ${error.message}`, 'error');
  }
}

/** Fills in and wires the section, whose element is `section`. */
export async function bindQuickAccess(section) {
  const [library, choices, key] = await Promise.all([
    loadLibrary(),
    getQuickAccess(),
    boundKey(),
  ]);
  const start = section.querySelector('#startEntry');
  const menu = section.querySelector('#menuEntries');
  const shortcut = section.querySelector('#shortcutEntry');

  start.innerHTML = entryOptions(library, choices.start, [
    ['', 'Your lists'],
    [START_LAST_USED, 'The template or workflow you used last'],
  ]);
  // Until the user chooses, the menu lists what menuEntries() falls back to.
  const listed = menuEntries(choices, library).entries.map(({ type, item }) =>
    entryKey(type, item.id)
  );
  menu.innerHTML = menuChecklist(library, listed);
  shortcut.innerHTML = entryOptions(library, choices.shortcut, [
    ['', 'Nothing'],
  ]);
  section.querySelector('#shortcutKey').textContent = key || 'no key set';

  // No more can be ticked than the menu shows.
  const boxes = () => [...menu.querySelectorAll('input[type="checkbox"]')];
  const capMenu = () => {
    const full = boxes().filter(({ checked }) => checked).length;
    for (const box of boxes()) {
      box.disabled = !box.checked && full >= LIMITS.MAX_MENU_ENTRIES;
    }
  };
  capMenu();

  start.addEventListener('change', () =>
    save({ start: start.value }, 'The side panel will open on that')
  );
  menu.addEventListener('change', () => {
    capMenu();
    const picked = boxes()
      .filter(({ checked }) => checked)
      .map(({ value }) => value);
    void save({ menu: picked }, 'Right-click menu saved');
  });
  shortcut.addEventListener('change', () =>
    save({ shortcut: shortcut.value }, 'Shortcut saved')
  );
  section
    .querySelector('#shortcutKeysBtn')
    .addEventListener('click', () =>
      chrome.tabs.create({ url: SHORTCUTS_PAGE })
    );
}
