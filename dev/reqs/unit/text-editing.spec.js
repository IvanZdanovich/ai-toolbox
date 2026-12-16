/**
 * Undo, redo and the editing buttons of text fields.
 *
 * jsdom edits no text of its own, so `type` stands in for the browser: the
 * events and the changed value a key press would give.
 */

import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  MAX_UNDO_STEPS,
  TYPING_PAUSE_MS,
} from '../../../chrome-extension/constraints/text-editing.constraints.js';
import {
  enableTextEditing,
  forgetHistory,
  loadHistories,
  redo,
  saveHistories,
  textToolsHTML,
  undo,
  writeText,
} from '../../../chrome-extension/shared/components/text-editing.js';

function edit(field, data, inputType) {
  const about = { data, inputType, bubbles: true, cancelable: true };
  field.dispatchEvent(new window.InputEvent('beforeinput', about));
  field.setRangeText(data, field.selectionStart, field.selectionEnd, 'end');
  field.dispatchEvent(new window.InputEvent('input', about));
}

function type(field, text) {
  [...text].forEach((letter) => edit(field, letter, 'insertText'));
}

function press(target, init) {
  const event = new KeyboardEvent('keydown', {
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('TextEditing: Given a page with text fields', () => {
  let field;
  let other;
  const tool = (name) => document.querySelector(`[data-text-tool="${name}"]`);

  beforeAll(() => enableTextEditing());

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <div id="toastContainer"></div>
      <textarea id="field">start</textarea>${textToolsHTML('Prompt')}
      <input id="other" type="text" value="name">
      <button id="button" type="button">Elsewhere</button>`;
    field = document.getElementById('field');
    other = document.getElementById('other');
    field.setSelectionRange(5, 5);
    other.setSelectionRange(4, 4);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('TextEditing: When something typed is undone', () => {
    it('TextEditing: Then it goes word by word, and comes back with redo', () => {
      type(field, ' one two');

      undo(field);
      expect(field.value).toBe('start one ');
      undo(field);
      expect(field.value).toBe('start ');
      undo(field);
      expect(field.value).toBe('start');
      redo(field);
      redo(field);
      expect(field.value).toBe('start one ');
    });

    it('TextEditing: Then a pause in typing makes a step of its own', () => {
      type(field, 'ab');
      vi.advanceTimersByTime(TYPING_PAUSE_MS);
      type(field, 'cd');

      undo(field);

      expect(field.value).toBe('startab');
    });

    it('TextEditing: Then the cursor is back where the change was made', () => {
      field.setSelectionRange(2, 4);
      edit(field, 'X', 'insertFromPaste');

      undo(field);

      expect([field.selectionStart, field.selectionEnd]).toEqual([2, 4]);
    });

    it('TextEditing: Then typing something new leaves nothing to redo', () => {
      type(field, 'a');
      undo(field);
      type(field, 'b');

      redo(field);

      expect(field.value).toBe('startb');
    });

    it('TextEditing: Then no more than MAX_UNDO_STEPS are kept', () => {
      for (let i = 0; i <= MAX_UNDO_STEPS; i += 1) {
        edit(field, '.', 'insertFromPaste');
      }
      for (let i = 0; i <= MAX_UNDO_STEPS; i += 1) {
        undo(field);
      }

      expect(field.value).toBe('start.');
    });

    it('TextEditing: Then whoever waits for a change still hears of it', () => {
      const changed = vi.fn();
      field.addEventListener('change', changed);
      field.focus();
      type(field, 'a');
      undo(field);

      field.blur();

      expect(changed).toHaveBeenCalledOnce();
    });
  });

  describe('TextEditing: When the shortcuts are pressed', () => {
    it('TextEditing: Then only the field in use is undone', () => {
      type(field, 'a');
      type(other, 'b');

      press(field, { key: 'z' });

      expect([field.value, other.value]).toEqual(['start', 'nameb']);
    });

    it('TextEditing: Then both ways of asking for redo work', () => {
      type(field, 'a');
      for (const keys of [{ key: 'Z', shiftKey: true }, { key: 'y' }]) {
        undo(field);
        press(field, keys);
        expect(field.value).toBe('starta');
      }
    });

    it('TextEditing: Then they work on a keyboard without Latin letters', () => {
      type(field, 'a');

      press(field, { key: 'я', code: 'KeyZ' });

      expect(field.value).toBe('start');
    });

    it('TextEditing: Then outside a field the browser undoes nothing either', () => {
      type(field, 'a');

      const event = press(document.getElementById('button'), { key: 'z' });

      expect(event.defaultPrevented).toBe(true);
      expect(field.value).toBe('starta');
    });

    it('TextEditing: Then undo from the browser’s menu is ours too', () => {
      type(field, 'a');

      field.dispatchEvent(
        new window.InputEvent('beforeinput', {
          inputType: 'historyUndo',
          bubbles: true,
          cancelable: true,
        })
      );

      expect(field.value).toBe('start');
    });
  });

  describe('TextEditing: When code changes a field', () => {
    it('TextEditing: Then what writeText put there can be undone', () => {
      type(field, ' mine');
      writeText(field, 'generated');

      undo(field);

      expect(field.value).toBe('start mine');
    });

    it('TextEditing: Then a value set without it starts the field over', () => {
      type(field, 'a');
      field.value = 'loaded';

      undo(field);

      expect(field.value).toBe('loaded');
    });

    it('TextEditing: Then a forgotten field gives nothing back', () => {
      other.value = '';
      type(other, 'sk-secret');
      writeText(other, '');
      forgetHistory(other);

      undo(other);

      expect(other.value).toBe('');
    });

    it('TextEditing: Then a redrawn field can still be undone', () => {
      type(field, 'a');
      const kept = new Map();
      saveHistories(document.body, kept, ({ id }) => id);
      field.outerHTML = '<textarea id="field">starta</textarea>';
      loadHistories(document.body, kept, ({ id }) => id);

      undo(document.getElementById('field'));

      expect(document.getElementById('field').value).toBe('start');
    });
  });

  describe('TextEditing: When the buttons under a field are used', () => {
    const disabled = () =>
      ['undo', 'redo'].map(
        (name) => tool(name).getAttribute('aria-disabled') === 'true'
      );

    it('TextEditing: Then they show what can be undone and redone', () => {
      expect(disabled()).toEqual([true, true]);

      type(field, 'a');
      expect(disabled()).toEqual([false, true]);

      tool('undo').click();
      expect(field.value).toBe('start');
      expect(disabled()).toEqual([true, false]);

      tool('redo').click();
      expect(field.value).toBe('starta');
    });

    it('TextEditing: Then Clear empties the field and can be undone', () => {
      tool('clear').click();
      expect(field.value).toBe('');

      tool('undo').click();
      expect(field.value).toBe('start');
    });

    it('TextEditing: Then Copy takes the whole text', () => {
      const writeClipboard = vi.fn().mockResolvedValue();
      vi.stubGlobal('navigator', { clipboard: { writeText: writeClipboard } });

      tool('copy').click();

      expect(writeClipboard).toHaveBeenCalledWith('start');
      vi.unstubAllGlobals();
    });
  });
});
