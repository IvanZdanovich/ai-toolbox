import {
  MAX_UNDO_STEPS,
  TYPING_PAUSE_MS,
} from '../../constraints/text-editing.constraints.js';
import { copyToClipboard, sanitizeText } from '../helpers.js';
import Toast from './toast.js';

// Undo and redo for every text field, replacing the browser's own: that is one
// list for the whole page, so it undoes other fields than the one in use, and
// it is lost when code writes into a field or a form is redrawn.
//
// Code that writes text a person should be able to undo uses writeText(). A
// plain `field.value = …` makes the field start over.

const TEXT_FIELDS =
  'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="url"], [type="password"])';

const TYPING = new Set([
  'insertText',
  'insertCompositionText',
  'deleteContentBackward',
  'deleteContentForward',
]);

const IS_MAC = /Mac/.test(navigator.platform);

// field -> { past, future, now, typing }, the first three of snapshots.
const histories = new WeakMap();
// Fields changed by undo since the browser last told of a change.
const untold = new WeakSet();

function snapshot({ value, selectionStart, selectionEnd }) {
  return { value, start: selectionStart, end: selectionEnd };
}

function startHistory(field, now) {
  const history = { past: [], future: [], now, typing: null };
  histories.set(field, history);
  return history;
}

function historyOf(field) {
  const history = histories.get(field);
  return history?.now.value === field.value
    ? history
    : startHistory(field, snapshot(field));
}

// Notes what the field holds now. `typing` is the kind of keystroke, if it was
// one, which joins those just before it.
function record(field, typing = null) {
  const history =
    histories.get(field) ??
    startHistory(field, { value: field.defaultValue, start: 0, end: 0 });
  const now = snapshot(field);
  if (now.value === history.now.value) {
    return;
  }

  const at = Date.now();
  const joins =
    typing !== null &&
    typing === history.typing?.kind &&
    at - history.typing.at < TYPING_PAUSE_MS;
  if (!joins) {
    history.past.push(history.now);
    history.past.splice(0, history.past.length - MAX_UNDO_STEPS);
  }
  history.now = now;
  history.future = [];
  history.typing = typing && { kind: typing, at };
  showTools(field);
}

function step(field, from, to) {
  const history = historyOf(field);
  if (history[from].length === 0) {
    return;
  }
  history[to].push(history.now);
  history.now = history[from].pop();
  history.typing = null;

  const { value, start, end } = history.now;
  field.value = value;
  field.setSelectionRange(start, end);
  if (field === document.activeElement) {
    untold.add(field);
  }
  showTools(field);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

export function undo(field) {
  step(field, 'past', 'future');
}

export function redo(field) {
  step(field, 'future', 'past');
}

/** Puts `text` in place of a part of the field, or of all of it. */
export function writeText(field, text, start = 0, end = field.value.length) {
  historyOf(field);
  field.setRangeText(text, start, end, 'end');
  record(field);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** For a field that from now on is about something else. */
export function forgetHistory(field) {
  histories.delete(field);
}

/**
 * Around a redraw: what was typed into the fields of `container` can still be
 * undone in those that take their place. `kept` is a Map from `keyOf(field)`.
 */
export function saveHistories(container, kept, keyOf) {
  container.querySelectorAll(TEXT_FIELDS).forEach((field) => {
    if (histories.has(field)) {
      kept.set(keyOf(field), histories.get(field));
    }
  });
}

export function loadHistories(container, kept, keyOf) {
  container.querySelectorAll(TEXT_FIELDS).forEach((field) => {
    if (kept.has(keyOf(field))) {
      histories.set(field, kept.get(keyOf(field)));
      showTools(field);
    }
  });
}

const TOOLS = {
  undo: { label: 'Undo', icon: 'undo', run: undo },
  redo: { label: 'Redo', icon: 'redo', run: redo },
  copy: {
    label: 'Copy',
    icon: 'copy',
    run: ({ value }) =>
      value &&
      copyToClipboard(value)
        .then(() => Toast.show('Text copied to clipboard', 'success'))
        .catch(() =>
          Toast.show(
            'Could not copy the text. Select it and copy it yourself.',
            'error'
          )
        ),
  },
  clear: {
    label: 'Clear',
    icon: 'close',
    run: (field) => writeText(field, ''),
  },
};

/** Buttons for a large text field. Goes right after it. */
export function textToolsHTML(fieldLabel) {
  const buttons = Object.entries(TOOLS).map(
    ([name, { label, icon }]) => `
    <button type="button" class="text-tool" data-text-tool="${name}" title="${label}"
      aria-label="${label}" ${name === 'undo' || name === 'redo' ? 'aria-disabled="true"' : ''}>
      <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-${icon}"></use></svg>
    </button>`
  );
  return `<div class="text-tools" role="group" aria-label="Edit text: ${sanitizeText(fieldLabel)}">${buttons.join('')}</div>`;
}

// aria-disabled rather than disabled, which would drop the focus of whoever
// just undid the last step from the keyboard.
function showTools(field) {
  const tools = field.nextElementSibling;
  if (!tools?.matches('.text-tools')) {
    return;
  }
  const { past, future } = historyOf(field);
  const show = (name, steps) =>
    tools
      .querySelector(`[data-text-tool="${name}"]`)
      .setAttribute('aria-disabled', String(steps.length === 0));
  show('undo', past);
  show('redo', future);
}

// Which of the two a key press asks for. `code` is for keyboards without Latin
// letters, where `key` is another one.
function shortcut({ key, code, metaKey, ctrlKey, shiftKey, altKey }) {
  if (altKey || (IS_MAC ? !metaKey || ctrlKey : !ctrlKey || metaKey)) {
    return null;
  }
  const letter = /^[a-z]$/i.test(key) ? key.toLowerCase() : code;
  if (letter === 'z' || letter === 'KeyZ') {
    return shiftKey ? redo : undo;
  }
  return !IS_MAC && (letter === 'y' || letter === 'KeyY') ? redo : null;
}

/** Makes all of it work, for the fields there are and those still to come. */
export function enableTextEditing() {
  const onField = (type, handler) =>
    document.addEventListener(
      type,
      (e) => {
        if (e.target.matches?.(TEXT_FIELDS)) {
          handler(e, e.target);
        }
      },
      true
    );

  onField('beforeinput', (e, field) => {
    // From the browser's menus rather than the keyboard.
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
      e.preventDefault();
      (e.inputType === 'historyUndo' ? undo : redo)(field);
      return;
    }
    const history = historyOf(field);
    if (e.isComposing) {
      return;
    }
    const now = snapshot(field);
    const startsWord =
      /\S/.test(e.data ?? '') && /\s/.test(now.value[now.start - 1] ?? '');
    const moved =
      now.start !== history.now.start || now.end !== history.now.end;
    if (moved || startsWord) {
      history.typing = null;
    }
    // Undoing puts the cursor back where it was before the change.
    history.now = now;
  });

  onField('input', ({ inputType }, field) =>
    record(field, TYPING.has(inputType) ? inputType : null)
  );

  // The browser only tells of changes that were typed.
  onField('change', (e, field) => untold.delete(field));
  onField('focusout', (e, field) => {
    if (untold.delete(field)) {
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  document.addEventListener('keydown', (e) => {
    const run = shortcut(e);
    if (!run) {
      return;
    }
    // Outside a field too, where the browser would undo in any one of them.
    e.preventDefault();
    if (e.target.matches(TEXT_FIELDS)) {
      run(e.target);
    }
  });

  const toolOf = ({ target }) => target.closest?.('[data-text-tool]');
  // The field in use stays in use, with its cursor.
  document.addEventListener('mousedown', (e) => {
    if (toolOf(e)) {
      e.preventDefault();
    }
  });
  document.addEventListener('click', (e) => {
    const button = toolOf(e);
    if (button) {
      TOOLS[button.dataset.textTool].run(
        button.parentElement.previousElementSibling
      );
    }
  });
}
