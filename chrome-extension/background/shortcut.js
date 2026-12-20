import { SHORTCUT_COMMAND } from '../shared/index.js';

// The keyboard shortcut: manifest.json declares one command with a suggested
// key, and Settings says what it runs. Chrome owns the key itself
// (chrome://extensions/shortcuts); an extension cannot set it.

// Runs inside the page, so it must stand alone: Chrome sends its source text.
// A selection inside a text field is not part of the page's selection.
function pageSelection() {
  const field = document.activeElement;
  if (
    field &&
    /^(TEXTAREA|INPUT)$/.test(field.tagName) &&
    typeof field.selectionStart === 'number'
  ) {
    return field.value.slice(field.selectionStart, field.selectionEnd);
  }
  return String(globalThis.getSelection?.() ?? '');
}

/**
 * The text selected in a tab's page, or '' when there is none or the page
 * takes no scripts (chrome://, the Web Store). A shortcut grants activeTab,
 * which is what lets this read the page.
 */
async function readSelection(tabId) {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId },
      func: pageSelection,
    });
    return typeof frame?.result === 'string' ? frame.result.trim() : '';
  } catch (error) {
    console.warn('Could not read the selection:', error);
    return '';
  }
}

/**
 * Runs what the shortcut is set to on the selection, through `worker`, the
 * background's own runner, as a right-click would.
 *
 * Before anything is awaited, the panel is opened from what was worked out
 * with the menu: Chrome opens it only while it is still handling the key. A
 * worker woken by the key has not worked it out yet; it tries anyway, and the
 * panel takes the run when it is next opened.
 */
export async function runShortcut(worker, command, tab) {
  if (command !== SHORTCUT_COMMAND || !tab) {
    return;
  }
  if (worker.shortcutTarget === undefined) {
    await worker.setupContextMenus();
  }
  const target = worker.shortcutTarget;
  if (!target) {
    worker.notify(
      'The shortcut runs nothing yet',
      'Choose a template or workflow for it in AI Toolbox Settings, under Start-up, menu and shortcut.'
    );
    return;
  }

  const opened = target.inPanel ? worker.openSidePanel(tab.id) : null;
  const selectedText = await readSelection(tab.id);
  if (!target.inPanel && !selectedText) {
    const show = await worker.overlayIn(tab.id);
    const message =
      'Select some text on the page first, then press the shortcut again.';
    if (!(await show({ action: 'showError', message }))) {
      worker.notify('Nothing is selected', message);
    }
    return;
  }
  await worker.runTarget(target, selectedText, tab, opened);
}
