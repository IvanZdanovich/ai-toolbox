/** Workflows as the user writes them, before the manager adds ids and dates. */

export const researchWorkflow = {
  name: 'Research',
  steps: [
    {
      name: 'Draft',
      type: 'prompt',
      outputKey: 'draft',
      prompt: 'Research {topic}',
    },
  ],
};

export const summaryWorkflow = {
  name: 'Summary',
  steps: [
    {
      name: 'Summarise',
      type: 'prompt',
      outputKey: 'summary',
      prompt: 'Summarise {text}',
    },
  ],
};
