// Boundaries owned by the agent loop: how long it may run and how much
// tool output it may feed back into the model.

export const MAX_AGENT_ITERATIONS = 10;
export const DEFAULT_AGENT_ITERATIONS = 5;
export const MAX_TOOL_OUTPUT_CHARS = 8000;

// How long the agent waits for a page it fetches.
export const TOOL_FETCH_TIMEOUT_MS = 30 * 1000;

// How many times one chat reply may use a saved template before it has to
// answer.
export const MAX_TEMPLATE_USES_PER_REPLY = 3;

// How much of a fetched page the agent reads before it stops: far more than
// MAX_TOOL_OUTPUT_CHARS, since markup is dropped first, but never a whole
// download of unknown size.
export const MAX_FETCH_BYTES = 2 * 1024 * 1024;

// The browser tool drives its own tab through chrome.debugger. These are the
// only Chrome DevTools Protocol commands it may send; everything else the
// protocol offers, such as running script or reading cookies, is refused.
export const BROWSER_COMMANDS = [
  'Page.enable',
  'Page.getFrameTree',
  'Page.navigate',
  'Fetch.enable',
  'Fetch.continueRequest',
  'Fetch.failRequest',
  'Accessibility.getFullAXTree',
  'DOM.focus',
  'DOM.scrollIntoViewIfNeeded',
  'DOM.getBoxModel',
  'Input.dispatchMouseEvent',
  'Input.dispatchKeyEvent',
  'Input.insertText',
];

// Clicks the browser tool asks the user about first: a control with one of
// these words in its name, or any button inside a form, which may send it.
export const BROWSER_ASK_BEFORE =
  /\b(submit|send|post|publish|buy|order|pay|purchase|check ?out|confirm|delete|remove|cancel|unsubscribe|sign ?up|register|book|reserve|transfer|donate|subscribe|apply|save|share|invite|accept|approve|merge|deploy)\b/i;

// The most the browser tool types into one field at a time.
export const MAX_TYPED_CHARS = 10 * 1000;

// How long the browser tool waits for a page to finish loading before it reads
// what has loaded so far.
export const BROWSER_LOAD_TIMEOUT_MS = 15 * 1000;

// How long the browser tool lets a loaded page run its scripts before it
// reads it: many pages build their content just after they load.
export const BROWSER_SETTLE_MS = 500;

// How many lines a page outline may hold before it is cut.
export const MAX_OUTLINE_ITEMS = 400;
