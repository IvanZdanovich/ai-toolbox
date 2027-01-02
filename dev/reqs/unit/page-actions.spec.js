/**
 * What the button beside selected text lists, and what it fills in.
 */

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TEMPLATES } from '../../../chrome-extension/shared/library/default-templates.js';
import { DEFAULT_WORKFLOWS } from '../../../chrome-extension/shared/library/default-workflows.js';
import { MAX_PAGE_ACTIONS } from '../../../chrome-extension/constraints/page-button.constraints.js';
import { chromeMock } from '../support/chrome-api.mock.js';

let browserLanguage, getPageButton, pageActionInputs;
let pageActionOpensPanel, pageEntries, setPageButton;

// Loaded once the Chrome mock is in place: storage reaches for it at import.
beforeAll(async () => {
  ({
    browserLanguage,
    getPageButton,
    pageActionInputs,
    pageActionOpensPanel,
    pageEntries,
    setPageButton,
  } = await import('../../../chrome-extension/shared/library/page-actions.js'));
});

const withIds = (items) => items.map((item) => ({ ...item, id: item.name }));
const library = {
  templates: withIds(DEFAULT_TEMPLATES),
  workflows: withIds(DEFAULT_WORKFLOWS),
};
const named = (type, name) => ({
  type,
  item: library[`${type}s`].find((item) => item.name === name),
});
const page = { text: 'otters', around: 'Sea otters hold hands.', language: '' };

describe('PageActions: Given the starter library', () => {
  describe('PageActions: When nothing has been chosen', () => {
    it('PageActions: Then no site has the button', async () => {
      expect((await getPageButton()).sites).toEqual([]);
    });

    it('PageActions: Then it lists the five on-page starters, all of which answer on the page', () => {
      const entries = pageEntries({ actions: null }, library);

      expect(entries.map(({ item }) => item.name)).toEqual([
        'Define in Context',
        'Explain an Idiom',
        'Idiom Localization',
        'Fact-Check a Claim',
        'Find the Source',
      ]);
      expect(
        entries.filter((entry) => pageActionOpensPanel(entry, library))
      ).toEqual([]);
    });

    it('PageActions: Then a starter that was deleted is left out', () => {
      expect(
        pageEntries({ actions: null }, { templates: [], workflows: [] })
      ).toEqual([]);
    });
  });

  describe('PageActions: When the user has chosen', () => {
    it('PageActions: Then it lists those in order, up to the limit', () => {
      const keys = library.templates.map(({ id }) => `template:${id}`);

      const entries = pageEntries(
        { actions: ['template:gone', ...keys] },
        library
      );

      expect(entries).toHaveLength(MAX_PAGE_ACTIONS);
      expect(entries[0].item.id).toBe(library.templates[0].id);
    });

    it('PageActions: Then choices are kept beside each other', async () => {
      await setPageButton({ language: 'Polish' });
      await setPageButton({ sites: ['https://a.test/*'] });

      expect(await getPageButton()).toEqual({
        sites: ['https://a.test/*'],
        actions: null,
        language: 'Polish',
      });
    });
  });

  describe('PageActions: When an action needs more than the page gives', () => {
    it.each([
      ['a template with a second open field', 'template', 'Reply to a Message'],
      ['a workflow with a second field', 'workflow', 'Article to Social Posts'],
      [
        'a workflow that drives a browser tab',
        'workflow',
        'Check This Page for Problems',
      ],
    ])('PageActions: Then %s opens the side panel', (_, type, name) => {
      expect(pageActionOpensPanel(named(type, name), library)).toBe(true);
    });
  });

  describe('PageActions: When an action is filled in', () => {
    it('PageActions: Then the selection, the text around it and the language each get their field', () => {
      const entry = named('template', 'Define in Context');

      expect(
        pageActionInputs(entry, library, { ...page, language: 'Polish' })
      ).toEqual({
        selected_text: 'otters',
        text_around_it: 'Sea otters hold hands.',
        reader_language: 'Polish',
      });
    });

    it('PageActions: Then idioms are adapted for the browser’s language when none is set', () => {
      vi.spyOn(chromeMock.i18n, 'getUILanguage').mockReturnValue('pl');

      const inputs = pageActionInputs(
        named('template', 'Idiom Localization'),
        library,
        page
      );

      expect(browserLanguage()).toBe('Polish');
      expect(inputs).toMatchObject({
        text: 'otters',
        target_culture: 'Polish',
      });
    });

    it('PageActions: Then a workflow is left no placeholder to send to the AI', () => {
      expect(
        pageActionInputs(named('workflow', 'Find the Source'), library, {
          ...page,
          around: '',
        })
      ).toEqual({ statement: 'otters', text_around_it: 'not given' });
    });
  });
});
