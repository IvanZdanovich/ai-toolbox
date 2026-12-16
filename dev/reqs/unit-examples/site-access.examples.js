// Workflows by whether a step can reach websites.

export const workflowThatReadsThePage = {
  name: 'Summarize this page',
  steps: [{ type: 'agent', tools: ['read_page'] }],
};

export const workflowThatFetches = {
  name: 'Look it up',
  steps: [{ type: 'template' }, { type: 'agent', tools: ['fetch_url'] }],
};

export const workflowThatBrowses = {
  name: 'Check the dashboard',
  steps: [{ type: 'agent', tools: ['browser'] }],
};

export const workflowThatBrowsesSignedIn = {
  name: 'Check my dashboard',
  steps: [{ type: 'agent', tools: ['browser'], browserSignedIn: true }],
};

export const workflowWithoutWebTools = {
  name: 'Rewrite',
  steps: [{ type: 'template' }, { type: 'agent', tools: ['run_template'] }],
};

export const localProviderAddress = 'http://localhost:11434/v1';
