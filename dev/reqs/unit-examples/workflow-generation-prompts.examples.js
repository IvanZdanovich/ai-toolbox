// A workflow as the editor holds it when a Generate button is pressed.

export const researchWorkflowBeingWritten = {
  name: 'Competitor Scan',
  description: 'look at competitors',
  steps: [
    {
      name: 'Find competitors',
      type: 'agent',
      outputKey: 'competitors',
      tools: ['fetch_url'],
      maxIterations: 4,
      prompt: 'Find competitors of {company}',
    },
    {
      name: 'Compare',
      type: 'prompt',
      outputKey: 'comparison',
      prompt: '',
    },
    {
      name: 'Write the summary',
      type: 'prompt',
      outputKey: 'summary',
      prompt: 'Summarise for {audience}',
    },
  ],
};

export const agentTools = [
  { name: 'fetch_url', description: 'Fetch a public web page.' },
  { name: 'read_page', description: 'Read the page in the active tab.' },
];

export const otherWorkflows = [
  { name: 'Research Brief', description: 'Use when you need a short brief.' },
  { name: 'Competitor Scan' },
];
