import { WORKFLOW_STEP_TYPES } from '../constants.js';

// The workflows a fresh install starts with. Plain data: ids, dates and the
// optional step fields are added when workflow-manager.js seeds them.
// reqs/unit/default-library.spec.js checks each one against the workflow
// schema.
export const DEFAULT_WORKFLOWS = [
  {
    name: 'Research Brief',
    description:
      'An agent gathers sources on a topic, then a second step writes a short brief from them',
    steps: [
      {
        name: 'Gather findings',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'findings',
        tools: ['fetch_url', 'read_page'],
        maxIterations: 5,
        prompt: `Find sources on this topic and report what they say: {topic}

Focus on: {angle}

Fetch real pages with your tools instead of answering from memory.
Stop when you have three to five findings from different sources, or when the tools stop giving new ones.

Reply with a list. Give each finding as one claim, followed by the URL that supports it.
If a source contradicts another, list both and say so.`,
      },
      {
        name: 'Write the brief',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'brief',
        prompt: `Write a research brief on "{topic}" from these findings only:

{steps.findings}

Give these parts, in order:
1. Summary: three sentences a busy reader can act on.
2. Key findings: one bullet each, with its source URL.
3. Open questions: what the sources did not settle. Leave this part out if they settled everything.
4. Next step: one concrete action.

Add no fact the findings do not contain. If the findings are empty or failed, say so instead of writing a brief.`,
      },
    ],
  },
  {
    name: 'Page to Action Items',
    description:
      'Reads the page in your active tab and turns it into a table of action items',
    steps: [
      {
        name: 'Read the page',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'page_summary',
        tools: ['read_page'],
        maxIterations: 3,
        prompt: `Read the page in the user's active tab, and summarise it for someone who must act on it.

List every decision, commitment, deadline, and owner the page states. Quote dates and names exactly as the page writes them.

Extra context from the user: {context}`,
      },
      {
        name: 'Extract action items',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'actions',
        prompt: `Turn this summary into action items:

{previous}

Reply with a markdown table with these columns: Owner, Action, Due, Priority.
Owner is a name from the summary, or "unassigned". Action starts with a verb. Due is a date the summary states, or blank. Priority is High, Medium, or Low.

Under the table, add one line about anything unclear. Leave that line out if nothing is.
If the summary holds no real action items, say so in one line instead of the table.`,
      },
    ],
  },
  {
    name: 'Draft, Critique, Revise',
    description:
      'Writes a draft, lists its weakest points, then rewrites it to fix them',
    steps: [
      {
        name: 'Draft',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'draft',
        prompt: `Write a first draft of {deliverable}.

Audience: {audience}
Points to cover: {key_points}

Cover every point. Focus on content over style, because the next step critiques it.
Output only the draft.`,
      },
      {
        name: 'Critique',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'critique',
        prompt: `Critique this draft for this audience: {audience}

{steps.draft}

List the weakest parts, up to three, each with the reason it fails this audience.
Then list each vague or unsupported claim, and each thing the audience needs that is missing.
Be specific: quote the words you mean. Do not rewrite the draft.`,
      },
      {
        name: 'Revise',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'final',
        prompt: `Rewrite the draft so it fixes every point in the critique.

DRAFT:
{steps.draft}

CRITIQUE:
{steps.critique}

Keep what the critique did not question. Output only the finished text, with no notes about what changed.`,
      },
    ],
  },
];
