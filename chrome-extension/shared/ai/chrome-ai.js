/**
 * Chrome's built-in model (Gemini Nano), through the Prompt API: it runs on
 * this computer, so nothing sent to it leaves the machine.
 *
 * A session holds a conversation, but the rest of the extension sends the
 * whole of it with every request, so each request opens a session with what
 * came before and asks the last message. The model is downloaded once, and
 * only from a click (`downloadChromeModel`): Chrome refuses it otherwise.
 */

// What the model reads and writes (Chrome 149). The first input language is
// the system prompt's.
const LANGUAGES = ['en', 'es', 'ja', 'de', 'fr'];
const OPTIONS = {
  expectedInputs: [{ type: 'text', languages: LANGUAGES }],
  expectedOutputs: [{ type: 'text', languages: LANGUAGES }],
};

import storage from '../storage/storage.js';

const api = () => globalThis.LanguageModel;

/**
 * 'available', 'downloadable', 'downloading', 'unavailable', or 'missing'
 * when this Chrome, or this part of the extension, has no Prompt API.
 */
export async function chromeModelStatus() {
  if (!api()) {
    return 'missing';
  }
  return api()
    .availability(OPTIONS)
    .catch(() => 'unavailable');
}

/** Whether requests go to Chrome's model before the provider in Settings. */
export async function chromeModelFirst() {
  if ((await chromeModelStatus()) !== 'available') {
    return false;
  }
  return (await storage.getBrowserAi()).useFirst;
}

// Google Chrome's major version, or 0 in any other browser: Edge, Brave and
// the rest are left alone, as their own AI, if any, works differently.
function chromeVersion() {
  const brands = globalThis.navigator?.userAgentData?.brands || [];
  const chrome = brands.find(({ brand }) => brand === 'Google Chrome');
  return chrome ? Number(chrome.version) : 0;
}

/**
 * What to tell the user about Chrome's model here: `status` as from
 * `chromeModelStatus`, and `offer`, the step that would get it working, or
 * null when there is none — it is ready, or the browser isn't Chrome.
 */
export async function chromeModelOffer() {
  const status = await chromeModelStatus();
  const version = chromeVersion();
  if (status === 'downloadable' || status === 'downloading') {
    return { status, offer: status };
  }
  if (status === 'available' || !version) {
    return { status, offer: null };
  }
  if (status === 'missing') {
    return { status, offer: version < 138 ? 'update' : 'turned-off' };
  }
  return { status, offer: 'settings' };
}

// Pages an extension may open, though no link can.
export const CHROME_PAGES = {
  update: 'chrome://settings/help',
  settings: 'chrome://settings/ai',
  'turned-off': 'chrome://flags/#prompt-api',
};

export const OFFER_TEXT = {
  downloadable:
    'Chrome can answer on this computer, free and private: nothing you send leaves it. It needs a one-time download of a few gigabytes.',
  downloading:
    "Chrome is downloading its built-in model. Until it's done, the provider in Settings answers.",
  update:
    'Update Chrome to version 138 or later to answer on this computer, free and private.',
  'turned-off':
    "Chrome's built-in AI is turned off in this Chrome, by a flag or by your organization.",
  settings:
    "Chrome's built-in AI is off, or this computer can't run it. Turn on On-device AI in Chrome's settings; it also needs a graphics card with more than 4 GB of memory, or 16 GB of RAM, and 22 GB of free disk space.",
};

/** Has to be called from a click. `onProgress` hears a fraction from 0 to 1. */
export async function downloadChromeModel(onProgress) {
  const session = await api().create({
    ...OPTIONS,
    monitor(monitor) {
      monitor.addEventListener('downloadprogress', ({ loaded }) =>
        onProgress(loaded)
      );
    },
  });
  session.destroy();
}

const UNUSABLE = {
  missing:
    typeof document === 'undefined'
      ? "Chrome's built-in AI can't be used from here. Run this from the side panel, or choose another provider."
      : 'This Chrome has no built-in AI. It needs Chrome 138 or later on Windows, macOS, Linux or a Chromebook Plus.',
  unavailable:
    "This computer can't run Chrome's built-in AI: it needs a graphics card with more than 4 GB of memory, or 16 GB of RAM, and 22 GB of free disk space.",
  downloadable:
    "Chrome's built-in model isn't downloaded yet. Download it in Settings.",
  downloading:
    'Chrome is still downloading its built-in model. Try again once it has finished.',
};

// The Prompt API takes the system prompt first and one turn per role in turn;
// tool turns, left from another provider, become what they said.
function turnsOf(messages) {
  const system = messages
    .filter(({ role }) => role === 'system')
    .map(({ content }) => content)
    .join('\n\n');
  const turns = [];
  for (const message of messages) {
    if (message.role === 'system') {
      continue;
    }
    const role = message.role === 'assistant' ? 'assistant' : 'user';
    const content =
      message.role === 'tool'
        ? `Result of ${message.name}: ${message.content}`
        : message.content || '';
    if (!content) {
      continue;
    }
    if (turns.at(-1)?.role === role) {
      turns.at(-1).content += `\n\n${content}`;
    } else {
      turns.push({ role, content });
    }
  }
  return { system, turns };
}

/**
 * The model's reply to `messages`, the last of which is the user's. With a
 * `responseConstraint` (a JSON Schema) the reply is JSON that fits it.
 */
export async function promptChromeModel({
  messages,
  tools = [],
  signal,
  responseConstraint,
}) {
  if (tools.length > 0) {
    throw new Error(
      "Chrome's built-in AI can't use tools. Choose another provider for this step."
    );
  }
  const status = await chromeModelStatus();
  if (status !== 'available') {
    throw new Error(UNUSABLE[status] || `Chrome's built-in AI is ${status}.`);
  }

  const { system, turns } = turnsOf(messages);
  const last = turns.pop();
  if (last?.role !== 'user') {
    throw new Error('There is no message to answer.');
  }

  const session = await api().create({
    ...OPTIONS,
    initialPrompts: [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...turns,
    ],
    signal,
  });
  try {
    return await session.prompt(last.content, { signal, responseConstraint });
  } catch (error) {
    if (error.name === 'QuotaExceededError') {
      throw new Error(
        'This is too long for Chrome\'s built-in model. Start a new chat, or turn off "Use it first" in Settings to send it to your provider.',
        { cause: error }
      );
    }
    throw error;
  } finally {
    session.destroy();
  }
}
