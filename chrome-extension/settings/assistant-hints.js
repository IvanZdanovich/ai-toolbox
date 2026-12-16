// The toolbox's tips in Settings, each shown once, ever; see
// shared/components/assistant/assistant-remarks.js.
export const SETTINGS_HINTS = [
  [
    'chrome-ai',
    'Chrome’s built-in AI runs on this computer: nothing you send it leaves it, and it needs no key.',
  ],
  [
    'backup',
    'Export Data saves your templates and workflows to a file: handy before big changes.',
  ],
  [
    'quiet',
    'Rather I kept my tips to myself? Turn off “Tips” below, and I’ll only tell you what happened.',
  ],
].map(([id, text]) => ({ id, text }));
