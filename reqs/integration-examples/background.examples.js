// A template and a workflow, as the worker finds them for the menu and the
// keyboard shortcut.

// Its one variable takes the selection, so it runs on the page.
export const summarize = {
  id: 't1',
  name: 'Summarize',
  prompt: 'Summarize {text}',
};

// A workflow always opens in the side panel.
export const research = {
  id: 'w1',
  name: 'Research',
  createdAt: new Date(0).toISOString(),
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
