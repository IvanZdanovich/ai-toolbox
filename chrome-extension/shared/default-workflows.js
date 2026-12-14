import { WORKFLOW_STEP_TYPES } from './constants.js';

// The workflows a fresh install starts with. Plain data: ids, dates and the
// optional step fields are added when workflow-manager.js seeds them.
export const DEFAULT_WORKFLOWS = [
  {
    name: 'Research Brief',
    description:
      'Agent gathers sources on a topic, then writes a structured brief',
    steps: [
      {
        name: 'Gather findings',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'findings',
        tools: ['fetch_url', 'read_page'],
        maxIterations: 5,
        prompt: `Research this topic and report what you actually found: {topic}

Focus on: {angle}

Use your tools to fetch real sources rather than answering from memory. For each
source, note the URL and the specific claim it supports. Stop once you have three
to five solid findings and summarise them as a bulleted list.`,
      },
      {
        name: 'Write the brief',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'brief',
        prompt: `Write a research brief on "{topic}" using only these findings:

{steps.findings}

Structure it as:
**Summary** — three sentences a busy reader can act on
**Key findings** — bullets, each with its source URL
**Open questions** — what the sources did not settle
**Recommended next step** — one concrete action

Do not add facts that are missing from the findings.`,
      },
    ],
  },
  {
    name: 'Page to Action Items',
    description:
      'Reads the page in your active tab and turns it into tracked action items',
    steps: [
      {
        name: 'Read the page',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'page_summary',
        tools: ['read_page'],
        maxIterations: 3,
        prompt: `Read the user's current browser tab and summarise it for someone
who has to act on it. Capture decisions, commitments, deadlines and owners.
Extra context from the user: {context}`,
      },
      {
        name: 'Extract action items',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'actions',
        prompt: `From this summary, produce action items:

{previous}

For each item give: owner (or "unassigned"), the action as a verb phrase, the due
date if one was stated, and a priority of High/Medium/Low. Output a markdown
table, then a one-line note about anything ambiguous. If there are no real
action items, say so plainly instead of inventing any.`,
      },
    ],
  },
  {
    name: 'Draft, Critique, Revise',
    description:
      'A reflection loop: write it, tear it apart, then rewrite it properly',
    steps: [
      {
        name: 'Draft',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'draft',
        prompt: `Write a first draft of {deliverable}.

Audience: {audience}
Key points to cover: {key_points}

Aim for substance over polish — the next step will critique it.`,
      },
      {
        name: 'Critique',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'critique',
        prompt: `Critique this draft for a {audience} audience:

{steps.draft}

Be specific and unsparing. List the three weakest parts with the reason each one
fails, any claim that is vague or unsupported, and anything the audience needs
that is missing. Do not rewrite it — only critique.`,
      },
      {
        name: 'Revise',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'final',
        prompt: `Rewrite the draft, resolving every point in the critique.

DRAFT:
{steps.draft}

CRITIQUE:
{steps.critique}

Return only the finished piece — no commentary about what you changed.`,
      },
    ],
  },
];
