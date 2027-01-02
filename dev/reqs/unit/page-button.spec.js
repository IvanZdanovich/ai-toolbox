/**
 * The button beside selected text, as a page sees it.
 *
 * content/page-button.js with the two files the worker loads before it. They
 * import no app module and talk to the worker over chrome.runtime, which is
 * doubled here; the worker's side is in page-button.integration.spec.js. Where
 * things land on screen needs a real browser: page-button.e2e.spec.js.
 */

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  chromeMock,
  createMockPort,
  installChromeMock,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';

const CONTENT = '../../../chrome-extension/content';
const DEFINE = { key: 'template:d', name: 'Define', inPanel: false };
const REPLY = { key: 'template:r', name: 'Reply', inPanel: true };

const realAttachShadow = Element.prototype.attachShadow;
let shadow = null;
let port = null;
let sent = [];
let answer = null;

const find = (selector) => shadow?.querySelector(selector) ?? null;
const bubble = () => find('.ai-toolbox-bubble');
const list = () => find('.ai-toolbox-bubble-list');
const card = () => find('.ai-toolbox-card');
const status = () => find('.ai-toolbox-card-status').textContent;
const button = (label) =>
  [...shadow.querySelectorAll('button')].find(
    ({ textContent }) => textContent === label
  );
const escape = () =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

function select(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  element.dispatchEvent(new Event('pointerup', { bubbles: true }));
}

async function selectWord() {
  document.body.innerHTML =
    '<p>Sea <b>otters</b> hold hands, says <a href="https://a.test/study">a study</a> (<a href="https://a.test/leave?token=1">unsubscribe</a>).</p>';
  select(document.querySelector('b'));
  await vi.waitFor(() => expect(bubble()).not.toBeNull());
}

async function run(action = DEFINE) {
  await selectWord();
  find('.ai-toolbox-bubble-trigger').click();
  button(action.inPanel ? `${action.name}…` : action.name).click();
}

describe('PageButton: Given a page of a site the button is on for', () => {
  beforeAll(async () => {
    installChromeMock();
    Element.prototype.attachShadow = function attachShadow(init) {
      shadow = realAttachShadow.call(this, init);
      return shadow;
    };
    // jsdom lays nothing out.
    window.Range.prototype.getClientRects = () => [
      { top: 10, bottom: 20, left: 10, right: 50 },
    ];
    await import(`${CONTENT}/page-layer.js`);
    await import(`${CONTENT}/page-card.js`);
    await import(`${CONTENT}/page-button.js`);
  });

  beforeEach(() => {
    escape();
    escape();
    escape();
    window.getSelection().removeAllRanges();
    sent = [];
    answer = { on: true, css: '', maxAround: 1500, actions: [DEFINE, REPLY] };
    vi.spyOn(chromeMock.runtime, 'sendMessage').mockImplementation(
      async (message) => {
        sent.push(message);
        return message.action === 'pageActions' ? answer : undefined;
      }
    );
    vi.spyOn(chromeMock.runtime, 'connect').mockImplementation(({ name }) => {
      port = createMockPort(name);
      return port;
    });
  });

  afterAll(() => {
    Element.prototype.attachShadow = realAttachShadow;
    delete window.Range.prototype.getClientRects;
    uninstallChromeMock();
  });

  describe('PageButton: When text is selected', () => {
    it('PageButton: Then a named button appears with its list closed', async () => {
      await selectWord();

      const trigger = find('.ai-toolbox-bubble-trigger');
      expect(trigger.getAttribute('aria-label')).toBe(
        'AI Toolbox actions for this text'
      );
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(list().hidden).toBe(true);
    });

    it('PageButton: Then it goes when the selection does', async () => {
      await selectWord();

      window.getSelection().removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));

      expect(bubble()).toBeNull();
    });

    it('PageButton: Then text someone types into a field is not asked about', async () => {
      document.body.innerHTML = '<p>Text</p><input value="secret">';
      document.querySelector('input').focus();
      select(document.querySelector('p'));
      document.querySelector('input').focus();
      await new Promise((resolve) => setTimeout(resolve, 30));

      expect(sent).toEqual([]);
      expect(bubble()).toBeNull();
    });
  });

  describe('PageButton: When the pointer rests on the button', () => {
    const point = (type, pointerType = 'mouse') => {
      const event = new Event(type);
      event.pointerType = pointerType;
      bubble().dispatchEvent(event);
    };

    it('PageButton: Then the list opens, and closes after the pointer leaves', async () => {
      await selectWord();

      point('pointerenter');
      await vi.waitFor(() => expect(list().hidden).toBe(false));
      point('pointerleave');

      await vi.waitFor(() => expect(list().hidden).toBe(true));
      expect(bubble()).not.toBeNull();
    });

    it('PageButton: Then Escape closes the list first and the button next', async () => {
      await selectWord();
      find('.ai-toolbox-bubble-trigger').click();
      expect(list().hidden).toBe(false);

      escape();
      expect(list().hidden).toBe(true);
      escape();

      expect(bubble()).toBeNull();
    });
  });

  describe('PageButton: When an action is picked', () => {
    it('PageButton: Then the worker gets the text and what is around it, without links that hold a query', async () => {
      await run();

      expect(port.sent).toEqual([
        {
          key: 'template:d',
          text: 'otters',
          around:
            'Sea otters hold hands, says a study (unsubscribe).\nLinks in it:\na study: https://a.test/study',
        },
      ]);
      expect(status()).toBe('Working…');
      expect(card().getAttribute('aria-label')).toBe('Define');
    });

    it('PageButton: Then progress and the answer are shown in the card', async () => {
      await run();

      port.onMessage._trigger({ type: 'progress', text: 'Reading a.test…' });
      expect(status()).toBe('Reading a.test…');
      port.onMessage._trigger({
        type: 'result',
        text: 'Mammals',
        html: '<p>Mammals</p>',
      });

      expect(find('.ai-toolbox-card-answer').textContent).toBe('Mammals');
      expect(status()).toMatch(/^Written by AI/);
      expect(button('Copy')).toBeDefined();
    });

    it('PageButton: Then Stop ends the run, and it can be tried again', async () => {
      await run();
      const first = port;

      button('Stop').click();
      expect(first.connected).toBe(false);
      button('Try again').click();

      expect(port).not.toBe(first);
      expect(port.sent).toEqual(first.sent);
    });

    it('PageButton: Then closing the card ends the run', async () => {
      await run();

      escape();

      expect(port.connected).toBe(false);
      expect(card()).toBeNull();
    });

    it('PageButton: Then a worker that goes away is not waited for', async () => {
      await run();

      port._disconnect();

      expect(status()).toBe('The run was cut off before it finished.');
      expect(button('Try again')).toBeDefined();
    });

    it('PageButton: Then missing access to other sites leads to Settings', async () => {
      await run();

      port.onMessage._trigger({ type: 'needs-access' });
      button('Allow it in Settings').click();

      expect(sent.at(-1)).toEqual({ action: 'openPageSettings' });
    });

    it('PageButton: Then one that needs the side panel is handed over', async () => {
      await run(REPLY);

      expect(sent.at(-1)).toEqual({
        action: 'openPageAction',
        key: 'template:r',
        text: 'otters',
      });
      expect(card()).toBeNull();
    });
  });

  // Last: it stops the script for good, as it should.
  describe('PageButton: When the site has been turned off since', () => {
    it('PageButton: Then nothing is shown and the page is left alone', async () => {
      answer = { on: false };
      document.body.innerHTML = '<p>Text</p>';
      select(document.querySelector('p'));
      await vi.waitFor(() =>
        expect(globalThis.aiToolboxPageButton.alive()).toBe(false)
      );

      expect(bubble()).toBeNull();
      sent = [];
      select(document.querySelector('p'));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(sent).toEqual([]);
    });
  });
});
