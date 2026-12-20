/**
 * Chrome's built-in model, through the Prompt API.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browserIs, installChromeModel } from '../support/chrome-model.mock.js';

// Whether to use the model is kept in chrome.storage; it is doubled here.
const browserAi = { useFirst: true, hintHidden: false };
vi.mock('../../../chrome-extension/shared/storage/storage.js', () => ({
  default: { getBrowserAi: async () => browserAi },
}));

const {
  chromeModelFirst,
  chromeModelOffer,
  chromeModelStatus,
  downloadChromeModel,
  promptChromeModel,
} = await import('../../../chrome-extension/shared/ai/chrome-ai.js');

const ask = (messages, options = {}) =>
  promptChromeModel({ messages, ...options });

describe('ChromeAi: Given Chrome’s built-in model', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('ChromeAi: When a conversation is sent', () => {
    it('ChromeAi: Then the earlier turns open the session and the last is asked', async () => {
      const model = installChromeModel({ answer: () => 'Hi Ada' });

      const reply = await ask([
        { role: 'system', content: 'Be brief.' },
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hello!' },
        { role: 'system', content: 'Use names.' },
        { role: 'user', content: 'I am Ada.' },
        { role: 'user', content: 'Greet me.' },
      ]);

      const [session] = model.sessions;
      expect(reply).toBe('Hi Ada');
      expect(session.options.initialPrompts).toEqual([
        { role: 'system', content: 'Be brief.\n\nUse names.' },
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: 'Hello!' },
      ]);
      expect(session.prompts[0].text).toBe('I am Ada.\n\nGreet me.');
      expect(session.destroyed).toBe(true);
    });

    it('ChromeAi: Then a tool turn from another provider becomes text', async () => {
      const model = installChromeModel();

      await ask([
        { role: 'user', content: 'Look it up' },
        { role: 'assistant', content: '', toolCalls: [{ id: '1' }] },
        { role: 'tool', name: 'fetch_url', content: 'page text' },
        { role: 'assistant', content: 'Found it' },
        { role: 'user', content: 'Thanks' },
      ]);

      expect(model.sessions[0].options.initialPrompts).toEqual([
        {
          role: 'user',
          content: 'Look it up\n\nResult of fetch_url: page text',
        },
        { role: 'assistant', content: 'Found it' },
      ]);
    });

    it('ChromeAi: Then a schema for the reply is passed on', async () => {
      const model = installChromeModel({ answer: () => '{"a":1}' });
      const schema = { type: 'object' };

      await ask([{ role: 'user', content: 'x' }], {
        responseConstraint: schema,
      });

      expect(model.sessions[0].prompts[0].responseConstraint).toBe(schema);
    });

    it('ChromeAi: Then a conversation too long for it says what to do', async () => {
      installChromeModel({
        answer: () => {
          throw Object.assign(new Error('quota'), {
            name: 'QuotaExceededError',
          });
        },
      });

      await expect(ask([{ role: 'user', content: 'x' }])).rejects.toThrow(
        'too long for Chrome’s built-in model'.replace('’', "'")
      );
    });

    it('ChromeAi: Then tools are refused, as it has none', async () => {
      installChromeModel();

      await expect(
        ask([{ role: 'user', content: 'x' }], { tools: [{ name: 't' }] })
      ).rejects.toThrow("can't use tools");
    });
  });

  describe('ChromeAi: When the model can’t be used yet', () => {
    it.each([
      ['downloadable', 'Download it in Settings'],
      ['downloading', 'still downloading'],
      ['unavailable', "This computer can't run"],
    ])('ChromeAi: Then while %s it says why', async (status, says) => {
      installChromeModel({ status });

      await expect(ask([{ role: 'user', content: 'x' }])).rejects.toThrow(says);
    });

    it('ChromeAi: Then a Chrome without it says what is needed', async () => {
      vi.stubGlobal('LanguageModel', undefined);

      expect(await chromeModelStatus()).toBe('missing');
      await expect(ask([{ role: 'user', content: 'x' }])).rejects.toThrow(
        'Chrome 138 or later'
      );
    });
  });

  describe('ChromeAi: When the model is downloaded', () => {
    it('ChromeAi: Then its progress is told and no session is left open', async () => {
      const model = installChromeModel({ status: 'downloadable' });
      const progress = vi.fn();

      await downloadChromeModel(progress);

      expect(progress.mock.calls).toEqual([[0.5], [1]]);
      expect(model.sessions[0].destroyed).toBe(true);
      expect(await chromeModelStatus()).toBe('available');
    });
  });

  describe('ChromeAi: When it is decided who answers', () => {
    beforeEach(() => {
      browserAi.useFirst = true;
    });

    it('ChromeAi: Then Chrome’s model goes first once it is ready', async () => {
      installChromeModel();

      expect(await chromeModelFirst()).toBe(true);
    });

    it('ChromeAi: Then the provider in Settings answers while it isn’t', async () => {
      installChromeModel({ status: 'downloadable' });

      expect(await chromeModelFirst()).toBe(false);
    });

    it('ChromeAi: Then turning it off on this computer leaves it out', async () => {
      installChromeModel();
      browserAi.useFirst = false;

      expect(await chromeModelFirst()).toBe(false);
    });

    it('ChromeAi: Then a browser without it never uses it', async () => {
      vi.stubGlobal('LanguageModel', undefined);

      expect(await chromeModelFirst()).toBe(false);
    });
  });

  describe('ChromeAi: When it is worked out what to offer', () => {
    it.each([
      ['downloadable', 'Google Chrome', 159, 'downloadable'],
      ['downloading', 'Google Chrome', 159, 'downloading'],
      ['available', 'Google Chrome', 159, null],
      ['unavailable', 'Google Chrome', 159, 'settings'],
      ['missing', 'Google Chrome', 137, 'update'],
      ['missing', 'Google Chrome', 159, 'turned-off'],
      ['missing', 'Microsoft Edge', 159, null],
      ['unavailable', 'Microsoft Edge', 159, null],
    ])(
      'ChromeAi: Then %s in %s %i offers %s',
      async (status, brand, version, offer) => {
        if (status === 'missing') {
          vi.stubGlobal('LanguageModel', undefined);
        } else {
          installChromeModel({ status });
        }
        browserIs(brand, version);

        expect(await chromeModelOffer()).toEqual({ status, offer });
      }
    );

    it('ChromeAi: Then a browser that names no brand is left alone', async () => {
      vi.stubGlobal('LanguageModel', undefined);
      vi.stubGlobal('navigator', { ...navigator, userAgentData: undefined });

      expect((await chromeModelOffer()).offer).toBeNull();
    });
  });
});
