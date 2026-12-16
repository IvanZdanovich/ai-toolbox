// chrome.debugger can read and change anything in a tab it attaches to, so
// one file owns it and checks every command against BROWSER_COMMANDS. This
// rule fails the lint when any other file reaches for it, as a property
// (chrome.debugger, chrome['debugger']) or by destructuring.

import {
  DEBUGGER_OWNER,
  DEBUGGER_SCOPE,
} from '../../constraints/debugger.constraints.js';

export default {
  files: DEBUGGER_SCOPE,
  ignores: [DEBUGGER_OWNER],
  rules: {
    'no-restricted-properties': [
      'error',
      {
        object: 'chrome',
        property: 'debugger',
        message: `Use the browser tool's session (${DEBUGGER_OWNER}) instead of chrome.debugger.`,
      },
    ],
  },
};
