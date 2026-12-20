/**
 * Page outline — unit.
 *
 * How the accessibility tree of the agent's tab reads to the model: in page
 * order, with each control numbered once and no text said twice.
 */

import { describe, it, expect } from 'vitest';
import { outlinePage } from '../../../chrome-extension/shared/browser/page-outline.js';
import {
  contactForm,
  deepPage,
  labelledField,
  pageOfButtons,
  signInOutline,
  signInPage,
} from '../unit-examples/page-outline.examples.js';

describe('PageOutline: Given a sign-in page', () => {
  describe('PageOutline: When it is outlined', () => {
    it('PageOutline: Then headings, text and numbered controls read in page order', () => {
      const { text } = outlinePage(signInPage, 100);

      expect(text.split('\n')).toEqual(signInOutline);
    });

    it('PageOutline: Then each number points at its control on the page', () => {
      const { refs } = outlinePage(signInPage, 100);

      expect([...refs.entries()].map(([n, ref]) => [n, ref.node])).toEqual([
        [1, 40],
        [2, 50],
        [3, 60],
        [4, 70],
        [5, 90],
      ]);
    });

    it('PageOutline: Then each number knows its role, name, link and whether it hides its value', () => {
      const { refs } = outlinePage(signInPage, 100);

      expect(refs.get(1)).toMatchObject({
        role: 'link',
        name: 'Forgot password?',
        url: 'https://a.test/reset',
      });
      expect(refs.get(3)).toMatchObject({ role: 'textbox', masked: true });
      expect(refs.get(2).masked).toBe(false);
    });

    it('PageOutline: Then a password field never shows its value', () => {
      const { text } = outlinePage(signInPage, 100);

      expect(text).not.toContain('•');
    });
  });
});

describe('PageOutline: Given a field with a label', () => {
  describe('PageOutline: When the label is outlined', () => {
    it('PageOutline: Then the label is said once, as the field’s name', () => {
      expect(outlinePage(labelledField, 10).text).toBe('[1] textbox "Email"');
    });
  });
});

describe('PageOutline: Given a page longer than the outline may be', () => {
  describe('PageOutline: When it is cut to the limit', () => {
    it('PageOutline: Then it stops at the limit and says it was cut', () => {
      const lines = outlinePage(pageOfButtons(10), 3).text.split('\n');

      expect(lines).toEqual([
        '[1] button "Button 2"',
        '[2] button "Button 3"',
        '[3] button "Button 4"',
        '[outline cut at 3 lines]',
      ]);
    });
  });
});

describe('PageOutline: Given a page nested far deeper than recursion allows', () => {
  describe('PageOutline: When its deepest text is read', () => {
    it('PageOutline: Then the text at the bottom is still read', () => {
      expect(outlinePage(deepPage(50000), 10).text).toBe('At the bottom');
    });
  });
});

describe('PageOutline: Given an empty tree', () => {
  describe('PageOutline: When an empty tree is outlined', () => {
    it('PageOutline: Then the outline is empty', () => {
      expect(outlinePage([], 10)).toEqual({ text: '', refs: new Map() });
    });
  });
});

describe('PageOutline: Given a contact form with a drop-down', () => {
  describe('PageOutline: When the form is outlined', () => {
    it('PageOutline: Then the drop-down lists its options on its own line, and they are not numbered', () => {
      const { text, refs } = outlinePage(contactForm, 100);

      expect(text.split('\n')).toEqual([
        '[1] textbox "Name"',
        '[2] combobox "Country" value="Austria" options: "Austria", "Germany", "Greece"',
        '[3] button "Send message"',
        '[4] link "Help" → https://a.test/help',
      ]);
      expect(refs.get(2).options).toEqual(['Austria', 'Germany', 'Greece']);
    });

    it('PageOutline: Then controls inside the form know it, and those outside do not', () => {
      const { refs } = outlinePage(contactForm, 100);

      expect(refs.get(3).inForm).toBe(true);
      expect(refs.get(4).inForm).toBe(false);
    });
  });
});
