/**
 * Model picker — unit.
 *
 * The text box with suggestions used wherever a model is chosen.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  bindModelPicker,
  modelPickerHTML,
} from '../../../chrome-extension/shared/components/model-picker.js';

const MODELS = ['alpha-large', 'alpha-small', 'beta'];

describe('ModelPicker: Given a picker over known models', () => {
  let input;
  let changes;

  const shown = () =>
    document.querySelector('.combo-list').classList.contains('hidden')
      ? null
      : [...document.querySelectorAll('[role="option"]')].map(
          ({ textContent }) => textContent
        );
  const press = (key) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true });
    input.dispatchEvent(event);
    return event;
  };
  const mouseDown = (selector) =>
    document
      .querySelector(selector)
      .dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      );

  beforeEach(() => {
    document.body.innerHTML = modelPickerHTML({ id: 'm', value: 'beta' });
    input = document.getElementById('m');
    changes = [];
    input.addEventListener('change', () => changes.push(input.value));
    bindModelPicker(input, () => MODELS);
  });

  describe('ModelPicker: When it is opened', () => {
    it('ModelPicker: Then the arrow offers every model, though one is filled in', () => {
      mouseDown('.combo-toggle');

      expect(shown()).toEqual(MODELS);
      expect(input.getAttribute('aria-expanded')).toBe('true');
    });

    it('ModelPicker: Then the arrow closes it again', () => {
      mouseDown('.combo-toggle');
      mouseDown('.combo-toggle');

      expect(shown()).toBeNull();
    });

    it('ModelPicker: Then typing narrows the list', () => {
      input.value = 'ALPHA';
      input.dispatchEvent(new Event('input'));

      expect(shown()).toEqual(['alpha-large', 'alpha-small']);
    });

    it('ModelPicker: Then a model not on the list can still be typed', () => {
      input.value = 'my-own';
      input.dispatchEvent(new Event('input'));

      expect(shown()).toBeNull();
      expect(input.value).toBe('my-own');
    });
  });

  describe('ModelPicker: When a model is picked', () => {
    it('ModelPicker: Then a click takes it and reports the change', () => {
      mouseDown('.combo-toggle');
      mouseDown('[data-value="alpha-small"]');

      expect(changes).toEqual(['alpha-small']);
      expect(shown()).toBeNull();
    });

    it('ModelPicker: Then the arrow keys and Enter take it', () => {
      press('ArrowDown');
      press('ArrowDown');
      const enter = press('Enter');

      expect(changes).toEqual(['alpha-small']);
      expect(enter.defaultPrevented).toBe(true);
    });

    it('ModelPicker: Then Enter with none highlighted is left to the form', () => {
      mouseDown('.combo-toggle');

      expect(press('Enter').defaultPrevented).toBe(false);
    });

    it('ModelPicker: Then Escape closes the list and keeps the value', () => {
      press('ArrowDown');
      press('Escape');

      expect(shown()).toBeNull();
      expect(input.value).toBe('beta');
    });
  });
});
