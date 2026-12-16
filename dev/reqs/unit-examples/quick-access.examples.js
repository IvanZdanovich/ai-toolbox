// Templates and workflows as the quick-access choices find them.
import { MAX_MENU_ENTRIES } from '../../../chrome-extension/constraints/quick-access.constraints.js';
import { MAX_MENU_TEMPLATES } from '../../../chrome-extension/constraints/template.constraints.js';

export const summarizeTemplate = {
  id: 't-sum',
  name: 'Summarize',
  prompt: 'Summarize {selected_text}',
};

export const replyTemplate = {
  id: 't-reply',
  name: 'Reply',
  prompt: 'Reply to {message} in a {tone} tone',
  inputs: [{ name: 'message' }, { name: 'tone' }],
};

export const researchWorkflow = {
  id: 'w-research',
  name: 'Research',
  steps: [
    {
      id: 's1',
      name: 'Draft',
      type: 'prompt',
      outputKey: 'draft',
      prompt: 'Research {topic}',
    },
  ],
};

export const workflowWithoutInputs = {
  id: 'w-plain',
  name: 'Daily note',
  steps: [
    {
      id: 's1',
      name: 'Write',
      type: 'prompt',
      outputKey: 'note',
      prompt: 'Write a note',
    },
  ],
};

export const smallLibrary = {
  templates: [summarizeTemplate, replyTemplate],
  workflows: [researchWorkflow, workflowWithoutInputs],
};

// One more template than the menu lists before any choice is made.
export const libraryPastTheMenu = {
  templates: Array.from({ length: MAX_MENU_TEMPLATES + 1 }, (_, i) => ({
    id: `t${i}`,
    name: `Template ${i}`,
    prompt: 'Do {selected_text}',
  })),
  workflows: [],
};

// One more chosen template than MAX_MENU_ENTRIES allows.
export const libraryPastTheChoice = {
  templates: Array.from({ length: MAX_MENU_ENTRIES + 1 }, (_, i) => ({
    id: `c${i}`,
    name: `Chosen ${i}`,
    prompt: 'Do {selected_text}',
  })),
  workflows: [],
};
