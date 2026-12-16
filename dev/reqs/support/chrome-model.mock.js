/**
 * A stand-in for Chrome's built-in model (`LanguageModel`, the Prompt API):
 * answers come from `answer(text, options, initialPrompts)`, and what was
 * asked of it is kept in `sessions`.
 */

import { vi } from 'vitest';

export function installChromeModel({
  status = 'available',
  answer = () => 'ok',
} = {}) {
  const model = {
    status,
    sessions: [],
    availability: vi.fn(async () => model.status),
    create: vi.fn(async (options) => {
      for (const fraction of [0.5, 1]) {
        options.monitor?.({
          addEventListener: (type, listener) =>
            type === 'downloadprogress' && listener({ loaded: fraction }),
        });
      }
      model.status = 'available';
      const session = {
        options,
        prompts: [],
        destroyed: false,
        prompt: async (text, promptOptions = {}) => {
          session.prompts.push({ text, ...promptOptions });
          return answer(text, promptOptions, options.initialPrompts);
        },
        destroy: () => {
          session.destroyed = true;
        },
      };
      model.sessions.push(session);
      return session;
    }),
  };
  vi.stubGlobal('LanguageModel', model);
  return model;
}

/** The browser, as navigator.userAgentData names it. */
export function browserIs(brand, version = 159) {
  vi.stubGlobal('navigator', {
    ...navigator,
    userAgentData: { brands: [{ brand, version: String(version) }] },
  });
}

/** A browser with no Prompt API at all. */
export function noChromeModel() {
  vi.stubGlobal('LanguageModel', undefined);
}
