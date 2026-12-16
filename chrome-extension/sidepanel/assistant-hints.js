// The toolbox's tips in the side panel, by what is on screen. Each is shown
// once, ever, in this order; the `id` is what remembers it, so a tip keeps
// its id when its wording changes.
const TIPS = {
  templates: [
    [
      'ask-box',
      'Type a question in the search box and press Enter: a chat starts, and a template that fits is used.',
    ],
    [
      'right-click',
      'Select text on any page and right-click: your templates are there, run on what you selected.',
    ],
    [
      'variables',
      'Write {name} in a template’s prompt and it becomes a field to fill in when you run it.',
    ],
  ],
  workflows: [
    [
      'chain',
      'A workflow runs its steps in order. The Insert buttons under a step’s prompt put in an earlier step’s result.',
    ],
    [
      'agent-step',
      'An agent step can read the page or fetch a link, for a few rounds, before it answers.',
    ],
  ],
  history: [
    [
      'continue-chat',
      'Chats are kept here as they go. Continue picks one up where you left off.',
    ],
    [
      'rerun',
      'Rerun opens a past run with the same inputs, ready to change and run again.',
    ],
  ],
  chat: [
    ['new-line', 'Shift+Enter starts a new line; Enter sends.'],
    ['copy-code', 'Code in a reply has a Copy button of its own.'],
  ],
  editor: [
    [
      'undo',
      'Every field here has undo and redo, with the usual keys: Cmd or Ctrl+Z, and Shift with it to redo.',
    ],
  ],
  everywhere: [
    [
      'move-me',
      'Drag me anywhere, or focus me and use the arrow keys. Home brings me back to my corner; Escape hides what I’m saying.',
    ],
    [
      'full-screen',
      'The full screen button opens all of this in a tab of its own, with more room.',
    ],
  ],
};

/** The tips for the section shown, and `tab`, the editor open in it, if any. */
export function panelHints(section, tab) {
  const kind = tab ? (tab.type === 'chat' ? 'chat' : 'editor') : section;
  return [...(TIPS[kind] ?? []), ...TIPS.everywhere].map(([id, text]) => ({
    id,
    text,
  }));
}

const bar = () => document.querySelector('.sidepanel-footer');

// Where the toolbox stands: above the bottom bar, clear of its buttons, and
// above the chat box of a tab that has one, which sticks to the bottom and
// whose Send button it would otherwise cover.
export function panelHome() {
  const chat = document.querySelector('.section.active .chat-form');
  return {
    right: 12,
    bottom: bar().offsetHeight + (chat?.offsetHeight ?? 0) + 8,
  };
}

// How far above the bottom it sits to read: on the bottom bar.
export function panelSeat() {
  return bar().offsetHeight - 16;
}
