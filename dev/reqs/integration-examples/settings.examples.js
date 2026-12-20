import { MAX_MENU_ENTRIES } from '../../../chrome-extension/constraints/quick-access.constraints.js';
// Values typed into the Settings page.

// A local provider run on another computer on the user's network, which
// the extension is not installed with access to.
export const ollamaOnAnotherComputer = 'http://my-box.lan:11434/v1';

// One more template than the right-click menu can list once chosen.
export const templatesPastTheMenu = Array.from(
  { length: MAX_MENU_ENTRIES + 1 },
  (_, i) => ({ id: `t${i}`, name: `Template ${i}`, prompt: 'Do {text}' })
);

export const researchWorkflow = {
  id: 'w1',
  name: 'Research',
  createdAt: new Date(0).toISOString(),
  steps: [],
};
