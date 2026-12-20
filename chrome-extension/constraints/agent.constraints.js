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

// The browser tool and the showcase drive their own tab through
// chrome.debugger. These are the only Chrome DevTools Protocol commands they
// may send; everything else the protocol offers, such as running script or
// reading cookies, is refused. DOM.enable and Overlay.* only draw Chrome's
// own highlight over a control in the showcase.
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
  'DOM.enable',
  'Overlay.enable',
  'Overlay.highlightNode',
  'Overlay.hideHighlight',
  'Input.dispatchMouseEvent',
  'Input.dispatchKeyEvent',
  'Input.insertText',
];

// Clicks the browser tool asks the user about first: a control with one of
// these words in its name, any button inside a form, which may send it, or any
// button at all once something was entered on the page.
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

// The most places one step's showcase may hold, and the longest note the
// agent may write for each.
export const MAX_SHOWCASE_STOPS = 12;
export const MAX_SHOWCASE_NOTE_CHARS = 300;

// How long the showcase stays on a place: long enough to read its note at a
// slow pace, within these bounds, before it goes on. Paused, it waits.
export const SHOWCASE_MS_PER_WORD = 350;
export const SHOWCASE_MIN_STOP_MS = 3 * 1000;
export const SHOWCASE_MAX_STOP_MS = 12 * 1000;

// How long the showcase says it is about to click before it clicks.
export const SHOWCASE_CLICK_NOTICE_MS = 1000;
