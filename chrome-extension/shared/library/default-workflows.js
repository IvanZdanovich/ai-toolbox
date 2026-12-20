import { WORKFLOW_STEP_TYPES } from '../constants.js';
import { FIND_SOURCES } from './find-sources.js';
import { PAGE_WORKFLOWS } from './default-page-workflows.js';
import { BROWSER_WORKFLOWS } from './default-browser-workflows.js';

// The workflows a fresh install starts with. Plain data: ids, dates and the
// optional step fields are added when workflow-manager.js seeds them.
//
// Each step prompt follows the template shape in default-templates.js: the
// task, a goal with the way to lean in a conflict, the parts in order, and a
// check. An agent step also says when to stop calling tools. A workflow's
// fields are labelled from the variable name alone, so each variable is named
// to read as its label. dev/reqs/unit/default-library.spec.js checks all of this.
export const DEFAULT_WORKFLOWS = [
  {
    name: 'Research Brief',
    description:
      'Use when you need a short brief on a topic built from real web sources, each finding with its link.',
    steps: [
      {
        name: 'Gather findings from the web',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'findings',
        tools: ['fetch_url', 'read_page'],
        maxIterations: 10,
        prompt: `Find sources on this topic and report what they say: {topic}

Focus on: {focus}

Goal: 3 to 5 findings, each backed by a page you fetched. When memory and a source disagree, report the source.

Fetch real pages with your tools instead of answering from memory.
${FIND_SOURCES}
Stop when you have 5 findings from different sources, or after 8 fetches.

Reply with a list. Give each finding as 1 claim, then the URL that supports it.
If 2 sources contradict each other, list both and say so.
Before you answer, check that every finding has a URL you actually fetched.`,
      },
      {
        name: 'Write the brief',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'brief',
        prompt: `Write a research brief on "{topic}" from these findings only:

{steps.findings}

Goal: a brief someone can act on in 2 minutes. When a point is not in the findings, leave it out.

Give these parts, in order:
1. Summary: 3 sentences, the most useful finding first.
2. Key findings: 1 bullet each, with its source URL.
3. Open questions: what the sources did not settle. Leave this part out if they settled everything.
4. Next step: 1 action the reader can take this week.

If the findings are empty or report a failure, say so in 1 line instead of writing a brief.
Before you answer, check that every fact in the brief appears in the findings.`,
      },
    ],
  },
  {
    name: 'Page to Action Items',
    description:
      'Use when the page in your active tab, such as meeting notes or a long thread, holds work to do, and you want it as a table of owners and dates.',
    steps: [
      {
        name: 'Read the page',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'page_summary',
        tools: ['read_page'],
        maxIterations: 3,
        prompt: `Read the page in the user's active tab, and summarise it for someone who must act on it.

What to look for: {what_to_look_for}

Goal: every decision, commitment, deadline, and owner on the page, and nothing else. When the page is unclear about one, quote it rather than interpret it. You do not know today's date, so do not say what is past or overdue.

Read the page once. Read it again only if the first result was cut short.
Quote names and dates exactly as the page writes them.
If the page could not be read, say so in 1 line.
Before you answer, check that every name and date is quoted as the page writes it.`,
      },
      {
        name: 'List the action items',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'actions',
        prompt: `Turn this summary into action items:

{previous}

Goal: a table someone can paste into a tracker. When an owner or date is not stated, leave it blank rather than guess.

Give these parts, in order:
1. A markdown table with the columns Owner, Action, Due, and Priority. Owner is a name from the summary, or "unassigned". Action starts with a verb. Due is a stated date, or blank. Priority is High, Medium, or Low.
2. Unclear: 1 line about anything ambiguous. Leave this part out if nothing is.

If the summary holds no action items, say so in 1 line instead of the table.
Before you answer, check that every owner and date in the table appears in the summary.`,
      },
    ],
  },
  {
    name: 'Draft, Critique, Revise',
    description:
      'Use when a piece of writing matters enough to draft it, list its weak points, and rewrite it before you send it.',
    steps: [
      {
        name: 'Write the draft',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'draft',
        prompt: `Write a first draft of: {what_to_write}

Audience: {audience}
Points to cover: {key_points}

Goal: every point covered, in an order this audience can follow. When content and style compete, choose content; the next steps fix style.

Before you answer, check that each point appears.
Output only the draft.`,
      },
      {
        name: 'List the weak points',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'critique',
        prompt: `Critique this draft for this audience: {audience}

{steps.draft}

Goal: a list of fixes the writer can apply one by one. When a problem is a matter of taste, leave it out.

Give these parts, in order:
1. Weakest parts: up to 3, each with a short quote and the reason it fails this audience.
2. Vague or unsupported claims: each quoted.
3. Missing: up to 3 things this audience needs that the draft does not give, most important first.

Before you answer, check that every item quotes the draft or names what is missing.
Do not rewrite the draft.`,
      },
      {
        name: 'Rewrite to fix them',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'final',
        prompt: `Rewrite the draft so it fixes the points in the critique.

DRAFT:
{steps.draft}

CRITIQUE:
{steps.critique}

The facts I gave: {key_points}

Goal: a text I can send, with each point fixed that these facts can fix. When a fix needs a fact I did not give, leave it out of the text: invent nothing, and put no blank to fill in. When the critique did not question a passage, keep that passage, and keep the length I asked for: {what_to_write}

Give these parts, in order:
1. The finished text, with no notes about what changed.
2. Worth adding, if you know it: up to 3 facts the critique asks for that I did not give, 1 line each. Leave this part out if there are none.

Before you answer, check that every fact in the text is in the facts I gave or follows from them.`,
      },
    ],
  },
  {
    name: 'Research to Claude Skill',
    description:
      'Use when you want a Claude skill (SKILL.md) for a repeated task, built from real sources on its theme and written to sharp, testable entries.',
    steps: [
      {
        name: 'Gather what experts and failures teach',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'research',
        tools: ['fetch_url', 'read_page'],
        maxIterations: 8,
        prompt: `Research this theme in depth: {theme}

The skill will guide this repeated task: {skill_task}

Goal: the decisions a capable agent gets wrong on this task, each backed by a page you fetched. When a source only restates basics any expert knows, skip it.

Fetch official docs and specs first, then postmortems, issue threads, and expert guides that describe real failures.
Look for: defaults that are wrong, traps, version differences, limits with numbers, and conflicts between sources.
Stop after 6 sources that add something new, or when 2 fetches in a row add nothing.

Reply with a list. For each finding: the decision, what goes wrong without it, any number or limit exactly as written, and its URL.
If no page could be fetched, say so in 1 line.
Before you answer, check that every finding has a URL you actually fetched.`,
      },
      {
        name: 'List the entries worth keeping',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'entries',
        prompt: `Screen these findings into skill entries for this task: {skill_task}

{steps.research}

Goal: only entries that change a decision an agent would get wrong. When in doubt, drop the entry; fewer sharp entries beat many soft ones.

For each finding, score 4 counts, 1 point each: it goes against a likely default; it names the defect its absence causes; it says something no other entry says; it can be checked in the output. Keep 4, rewrite 3, drop 2 or less.
Send elsewhere, not into the skill: one-time facts (docs), file-specific advice (a path-scoped rule), anything a linter or hook can check.
Merge entries that overlap; when two conflict, keep the better-sourced one and note why.
Split entries into Steps (only where doing them out of order causes a defect) and Principles (everything else).

Reply with: Steps, Principles, Sent elsewhere, Dropped, each a list of 1-line entries with their source URL.
Before you answer, check that every kept entry scored 3 or 4.`,
      },
      {
        name: 'Write the skill',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'draft',
        prompt: `Write a SKILL.md for this task: {skill_task}

Entries:
{steps.entries}

Nearby skills, for the "Not for" line: {nearby_skills}

Goal: a skill an agent reads alone and follows correctly. When wording and completeness conflict, cut words, not entries.

Write it in this shape:
1. Frontmatter: name, in kebab-case, specifics widest first and ending with the work, such as python-django-testing; description, 1 line, at most 50 words, starting "Use when" and ending "Not for <nearby work>; use <skill>."
2. # Intent: 1 sentence on what the skill produces, and 1 starting "When entries conflict" with the tie-break.
3. # Steps: only if the entries have steps. A FLOW line, then each as NAME — imperative. Then "Done when …" and the defect of skipping it.
4. # Reasoning Principles: each as UPPER_SNAKE_NAME — 1 imperative sentence. Then why, "If you …" naming the failure, and "The cost is …".
5. # Validation: 1 NAME_CHECK — "Confirm …" line per entry worth checking.

Write plain English, at most 25 words a sentence, every amount as a number. Each entry must stand alone, with no "as above".
Before you answer, check that each entry traces to the entries list.
Output only the SKILL.md.`,
      },
      {
        name: 'List the weak writing',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'critique',
        prompt: `Review this skill as a strict editor:

{steps.draft}

Goal: a list of fixes that make each entry sharper and testable. When a problem is only taste, leave it out.

Check and quote each failure:
1. Vague amounts, such as "concise" or "large", that should be numbers.
2. Sentences over 25 words, jargon, filler, or passive voice that hides who acts.
3. Entries that restate what a capable agent does anyway, or repeat another entry.
4. Entries missing their "If you" failure or their cost.
5. Steps whose order does not matter, which belong in Validation.
6. A name that does not read as "Use the following skill for <name>", or a description over 50 words, without "Use when" first and "Not for" last.

Before you answer, check that every item quotes the draft.
Do not rewrite the skill.`,
      },
      {
        name: 'Rewrite the skill',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'skill',
        prompt: `Rewrite this skill so it fixes every point in the critique.

DRAFT:
{steps.draft}

CRITIQUE:
{steps.critique}

Goal: the same entries, each sharper. When a fix would change what an entry means, keep the meaning and fix only the wording.

Drop an entry the critique shows adds nothing. Keep the shape, order of sections, and entry format of the draft.
Before you answer, check each critique point against your rewrite, and that the description is at most 50 words.
Output only the finished SKILL.md, ready to save as .claude/skills/<name>/SKILL.md.`,
      },
    ],
  },
  ...PAGE_WORKFLOWS,
  ...BROWSER_WORKFLOWS,
];
