/**
 * Showcase path — unit.
 *
 * The places an agent step marks with "show": each recorded with its page,
 * its control described so it can be found on a fresh outline, and its note;
 * a click right after showing a control makes the showcase click it too.
 */

import { describe, it, expect } from 'vitest';
import {
  ShowcasePath,
  describeControl,
  findControl,
} from '../../../chrome-extension/shared/browser/showcase-path.js';
import {
  MAX_SHOWCASE_NOTE_CHARS,
  MAX_SHOWCASE_STOPS,
} from '../../../chrome-extension/constraints/agent.constraints.js';

const outline = (...controls) =>
  new Map(controls.map((control, index) => [index + 1, control]));

const page = outline(
  { role: 'link', name: 'Help' },
  { role: 'button', name: 'Settings' },
  { role: 'link', name: 'Help' },
  { role: 'link', name: 'Privacy' }
);

describe('ShowcasePath: Given an outline with two controls of the same role and name', () => {
  describe('ShowcasePath: When the second of them is described', () => {
    it('ShowcasePath: Then it is told apart from the first by its place among them', () => {
      expect(describeControl(page, 3)).toEqual({
        role: 'link',
        name: 'Help',
        nth: 1,
      });
    });

    it('ShowcasePath: Then it is found again under its new number on a fresh outline', () => {
      const fresh = outline(
        { role: 'link', name: 'Home' },
        ...[...page.values()]
      );

      expect(findControl(fresh, describeControl(page, 3))).toBe(4);
    });
  });

  describe('ShowcasePath: When the page now has fewer of them', () => {
    it('ShowcasePath: Then the first of its kind is found rather than nothing', () => {
      const fresh = outline({ role: 'link', name: 'Help' });

      expect(findControl(fresh, { role: 'link', name: 'Help', nth: 1 })).toBe(
        1
      );
    });
  });

  describe('ShowcasePath: When the page has none of them', () => {
    it('ShowcasePath: Then nothing is found', () => {
      expect(
        findControl(page, { role: 'tab', name: 'Billing', nth: 0 })
      ).toBeNull();
    });
  });
});

describe('ShowcasePath: Given an agent step that marks places', () => {
  const show = (path, ref, note = 'Open your settings.') =>
    path.show({ url: 'https://a.test/', refs: page, ref, note });

  describe('ShowcasePath: When a control is shown', () => {
    it('ShowcasePath: Then its page, control and note are kept, in order', () => {
      const path = new ShowcasePath();

      expect(show(path, 2)).toBe(1);
      expect(show(path, 4, '  Privacy is here.  ')).toBe(2);

      expect(path.stops).toEqual([
        {
          url: 'https://a.test/',
          target: { role: 'button', name: 'Settings', nth: 0 },
          note: 'Open your settings.',
          click: false,
        },
        {
          url: 'https://a.test/',
          target: { role: 'link', name: 'Privacy', nth: 0 },
          note: 'Privacy is here.',
          click: false,
        },
      ]);
    });

    it('ShowcasePath: Then a note longer than MAX_SHOWCASE_NOTE_CHARS is cut', () => {
      const path = new ShowcasePath();

      show(path, 2, 'x'.repeat(MAX_SHOWCASE_NOTE_CHARS + 50));

      expect(path.stops[0].note).toHaveLength(MAX_SHOWCASE_NOTE_CHARS);
    });

    it('ShowcasePath: Then one without a note is refused, saying what to write', () => {
      expect(() => show(new ShowcasePath(), 2, '  ')).toThrow('"note"');
    });

    it('ShowcasePath: Then no more than MAX_SHOWCASE_STOPS are kept', () => {
      const path = new ShowcasePath();
      for (let i = 0; i < MAX_SHOWCASE_STOPS; i++) {
        show(path, 2);
      }

      expect(() => show(path, 2)).toThrow(`at most ${MAX_SHOWCASE_STOPS}`);
    });
  });

  describe('ShowcasePath: When the shown control is clicked next', () => {
    it('ShowcasePath: Then the showcase clicks it too', () => {
      const path = new ShowcasePath();
      show(path, 2);

      path.acted('click', 2);

      expect(path.stops[0].click).toBe(true);
    });
  });

  describe('ShowcasePath: When something else comes between showing and clicking', () => {
    it.each([
      ['another control is clicked', [['click', 3]]],
      [
        'the page is read first',
        [
          ['read', undefined],
          ['click', 2],
        ],
      ],
    ])(
      'ShowcasePath: Then the showcase only shows it, when %s',
      (_, actions) => {
        const path = new ShowcasePath();
        show(path, 2);

        for (const [action, ref] of actions) {
          path.acted(action, ref);
        }

        expect(path.stops[0].click).toBe(false);
      }
    );
  });
});
