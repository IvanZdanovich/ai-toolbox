import { LANGUAGE_TEMPLATES } from './default-language-templates.js';
import { TEXT_TEMPLATES } from './default-text-templates.js';
import { WORK_TEMPLATES } from './default-work-templates.js';

// The templates a fresh install starts with. Plain data: ids and dates are
// added when template-manager.js seeds them.
//
// The chat picks a template by its description alone (agent/chat-templates.js),
// so each description says when to use it and, where a neighbour could be
// confused with it, "Not for …; use <neighbour>." Each prompt follows one
// shape: the task, a goal with the way to lean when instructions conflict, the
// parts in order, and a check to run before answering. The Template Builder
// below teaches the same shape, and dev/reqs/unit/default-library.spec.js holds
// every starter to it.
export const DEFAULT_TEMPLATES = [
  // Run on a selection, and the first the right-click menu lists.
  ...TEXT_TEMPLATES,

  // === SOCIAL MEDIA & CONTENT ===
  {
    name: 'Social Media Post',
    description:
      'Use when you want a post for one social platform, ready to publish. Not for answering someone; use Reply to a Message.',
    prompt: `Write a {platform} post about: {topic}

Tone: {tone}

Goal: a post people stop scrolling for, that follows the rules of {platform}. When the two conflict, follow the platform.

Write it this way:
1. First line: a claim, a question, or a number. No greeting.
2. Body: within the length limit of {platform}, with hashtags placed and counted the way that platform expects.
3. Call to action: only if the topic asks the reader to do something.

The topic holds all the facts there are. Add no other detail, reason, result or promise, even a likely one: readers take it as mine. A short post is fine.
Before you answer, check that the post fits the length limit, and that every fact in it is in the topic.
Output only the post, with no title, options, or notes.`,
    inputs: [
      {
        name: 'topic',
        label: 'Topic',
        placeholder: 'e.g., we just opened our second office in Lisbon',
        defaultValue: '',
      },
      {
        name: 'platform',
        label: 'Platform',
        placeholder: 'e.g., LinkedIn, X, Instagram, Facebook',
        defaultValue: 'LinkedIn',
      },
      {
        name: 'tone',
        label: 'Tone',
        placeholder: 'e.g., professional, casual, inspiring, funny',
        defaultValue: 'professional',
      },
    ],
  },

  // === PRODUCTIVITY & DATA ===
  {
    name: 'Spreadsheet Formula Helper',
    description:
      'Use when you need an Excel or Google Sheets formula for a task you can describe in words, explained with a worked example.',
    prompt: `Write a {sheet_type} formula for this task: {goal}

Data layout: {data_structure}

Goal: one formula the user can paste and trust. When a shorter formula and a clearer one differ, choose the clearer one.

Give these parts, in order:
1. Formula: ready to paste, using the real columns and ranges from the layout.
2. How it works: 1 sentence for each function, in the order the sheet evaluates them.
3. Example: 3 or 4 rows of sample data in the same layout, and the value the formula returns for them.
4. Traps: only those that apply, such as blank cells, numbers stored as text, or a function {sheet_type} handles differently. Leave this part out when none apply.

Before you answer, check that the formula, run on your example rows, returns the value you state.
Offer a different approach only if no single formula can do the task.`,
    inputs: [
      {
        name: 'goal',
        label: 'What the formula should do',
        placeholder: 'e.g., sum column B where column A says "Sales"',
        defaultValue: '',
      },
      {
        name: 'data_structure',
        label: 'Data layout',
        placeholder: 'e.g., A: category, B: amount, C: date, rows 2 to 500',
        defaultValue: '',
      },
      {
        name: 'sheet_type',
        label: 'Spreadsheet app',
        placeholder: 'Excel or Google Sheets',
        defaultValue: 'Google Sheets',
      },
    ],
  },

  // === EMAIL & COMMUNICATION ===
  {
    name: 'Email Triage & Rewrite',
    description:
      'Use when you wrote a draft email and want its urgency rated and its ask made clear. Not for answering a message you received; use Reply to a Message.',
    prompt: `Rate and rewrite this draft email:

{draft_email}

Situation: {context}

Goal: a reader knows within 2 sentences what they must do. When clarity and the draft's wording conflict, choose clarity, but never change a fact.

Give these parts, in order:
1. Priority: Urgent, High, Medium, or Low, and 1 sentence naming what sets it, such as a deadline or someone blocked. If nothing does, choose Medium and say so, or Low if it only informs.
2. The ask: 1 line saying what the reader must do. If the draft never says, write "The draft has no clear ask" and propose one.
3. Rewrite: the ask in the first 2 sentences, filler and hedging cut, tone fitted to the situation.
4. Subject line: only if the draft has none or a vague one.

Before you answer, check that the rewrite keeps every fact, date, and promise from the draft, and adds none.`,
    inputs: [
      {
        name: 'draft_email',
        label: 'Draft email',
        placeholder: 'Paste your draft here',
        defaultValue: '',
      },
      {
        name: 'context',
        label: 'Situation',
        placeholder: 'e.g., reply to a client, update for my team, a follow-up',
        defaultValue: 'business email',
      },
    ],
  },
  {
    name: 'Reply to a Message',
    description:
      'Use when you must answer an email or chat message and know the points to make. Not for improving your own draft; use Email Triage & Rewrite.',
    prompt: `Write a reply to this message:

{original_message}

Points I must make: {key_points}

Tone: {tone}

Goal: a reply that answers everything the sender asked and makes all my points. When the two compete for space, answer the sender first.

Write it this way:
1. Greeting: match the sender's style if the message shows one, otherwise fit the tone.
2. Body: answer each question and request in the order the sender raised them. Place each of my points where it fits their message, not as a list at the end.
3. Sign-off: match the greeting.

Before you answer, check that every question in the message has an answer and every one of my points appears.
Output only the reply, with no subject line, brackets, or notes.`,
    inputs: [
      {
        name: 'original_message',
        label: 'Message to answer',
        placeholder: 'Paste the message here',
        defaultValue: '',
      },
      {
        name: 'key_points',
        label: 'Points to make',
        placeholder: 'e.g., yes to Tuesday, the invoice is already paid',
        defaultValue: '',
      },
      {
        name: 'tone',
        label: 'Tone',
        placeholder: 'e.g., professional, friendly, apologetic, firm',
        defaultValue: 'professional',
      },
    ],
  },

  // === TICKET & TASK MANAGEMENT ===
  {
    name: 'Bug Ticket from Title',
    description:
      'Use when you have a short title for something broken and need a full bug ticket. Not for new features; use Story Ticket from Title.',
    prompt: `Turn this short bug title into a ticket a developer can start on without asking questions: "{title_draft}"

Environment: {environment}

Goal: a developer can reproduce the bug from the ticket alone. When a detail is missing, give a specific guess marked "(assumed)" rather than a vague step, because a wrong guess is quicker to fix.

Give these parts, in order:
1. Title: the screen or component and the failure, findable by search. Write "Login button does nothing after password autofill on iOS Safari", not "login broken".
2. Priority: Critical, High, Medium, or Low, and 1 sentence of reason. Data loss with no workaround is Critical; a rare visual flaw is Low.
3. Steps to reproduce: numbered, each 1 action.
4. Expected and actual: 1 line each.
5. Likely cause: only if the title and environment point to one. Leave this part out rather than guess.
6. Labels: bug, the environment, and the affected area if the title names it.

Before you answer, check that each step is 1 action and every guess is marked "(assumed)".
Output only the ticket. Add no acceptance criteria; the person who fixes the bug writes those.`,
    inputs: [
      {
        name: 'title_draft',
        label: 'Bug title',
        placeholder: 'e.g., login button not working on mobile',
        defaultValue: '',
      },
      {
        name: 'environment',
        label: 'Environment (optional)',
        placeholder: 'e.g., Chrome 131, iOS 18, production',
        defaultValue: 'Chrome 131, macOS',
      },
    ],
  },
  {
    name: 'Story Ticket from Title',
    description:
      'Use when you have a short title for a new feature and need a user story with acceptance criteria. Not for something broken; use Bug Ticket from Title.',
    prompt: `Turn this short feature title into a user story a developer can estimate and start: "{title_draft}"

Project: {project_context}

Goal: a story a tester can accept or reject without asking its author. When a detail is missing, give the most likely one marked "(assumed)".

Give these parts, in order:
1. User story: "As a <role>, I want to <action>, so that <benefit>." Name the real role, not "user".
2. Acceptance criteria: 3 to 6, each one a pass-or-fail test. Cover the main path, and only the edge cases this project has, such as an empty list, no permission, or no network.
3. Open questions: only those whose answer would change the build. Leave this part out when there are none.
4. Estimate: 1 story-point number (1, 2, 3, 5, 8, or 13) and the main reason for it, such as new UI or a backend change.
5. Labels: feature, and the project.

Before you answer, check that every criterion can fail, and that none says "should work" or "is user-friendly".
Output only the ticket.`,
    inputs: [
      {
        name: 'title_draft',
        label: 'Feature title',
        placeholder: 'e.g., add dark mode to the settings page',
        defaultValue: '',
      },
      {
        name: 'project_context',
        label: 'Project (optional)',
        placeholder: 'e.g., React web app, mobile app, API service',
        defaultValue: 'web application',
      },
    ],
  },

  // === PLANNING & STRATEGY ===
  {
    name: 'Goal Breakdown',
    description:
      'Use when a large goal needs a plan: dated milestones, the tasks for the next 2 weeks, and the risks most likely to break the deadline.',
    prompt: `Break this goal into a plan someone can start today.

What I want: {goal}
Deadline: {timeline}
Starting point: {current_state}

Goal: every milestone and task can be checked as done or not done. When the deadline and the goal cannot both be met, say so and propose what to cut.

Give these parts, in order:
1. Milestones: as many as the goal needs, dated back from the deadline. For each, say how to check it is done: a number, a shipped thing, or a passed test.
2. Next 2 weeks: 3 to 5 tasks that move the first milestone forward, each 1 action a person can do this week.
3. Biggest risks: 1 or 2 that this starting point makes likely, each with 1 step that reduces it. Skip general risks such as "not enough time".
4. Missing resources: only if the goal needs something the person lacks, such as a budget, a skill, or outside access. Leave this part out otherwise.

Before you answer, check that every milestone has a date before the deadline and a done test.`,
    inputs: [
      {
        name: 'goal',
        label: 'Goal',
        placeholder: 'e.g., launch a paid newsletter, learn machine learning',
        defaultValue: '',
      },
      {
        name: 'timeline',
        label: 'Deadline',
        placeholder: 'e.g., 6 months, by the end of June',
        defaultValue: '6 months',
      },
      {
        name: 'current_state',
        label: 'Starting point',
        placeholder: 'e.g., have an idea, finished research, built a prototype',
        defaultValue: 'starting from scratch',
      },
    ],
  },

  ...WORK_TEMPLATES,
  ...LANGUAGE_TEMPLATES,

  // === META: TEMPLATE AUTHORING ===
  // Kept under MAX_TEMPLATE_PROMPT_LENGTH: each principle is a title and its
  // "If you…" consequence only.
  {
    name: 'Template Builder',
    description:
      'Use when you want a new template for this toolbox, with its prompt and fields built to the toolbox rules. Not for doing a task once; ask in the chat instead.',
    prompt: `Design a new template for this toolbox. What it should do, as a draft: {task_description}

Design it around this example: {example_scenario}

A variable is a lower_snake_case name in curly braces. The user fills it in a field labelled from its name.

Goal: first settle the intent: who runs it, on what input, for what result. Build everything from that. When two principles conflict, keep the prompt shorter.

# Principles
ADD_ONLY_NEEDED_VARIABLES — Add a variable only when the output changes with it. If you add more, users fill fields nothing reads.
STATE_GOAL_AND_TIE_BREAK — Open with a Goal line stating the intent and how to lean in a conflict. If you do not, the model guesses.
LIST_PARTS_IN_ORDER — List the output's parts in order. If you do not, the shape changes on every run.
WRITE_AMOUNTS_AS_TESTS — Write counts and limits as numbers. If you write "short", each run reads it differently.
STATE_WHEN_TO_SKIP — Give each optional part its condition for leaving it out. If you do not, it gets filled anyway.
HANDLE_GAPS — For a missing detail, ask for a guess marked "(assumed)". If the result is sent as is or judges a person, ask for a note after it instead.
GIVE_RULES_REASONS — Follow each rule in the prompt with "If you…" and what the user would see. If you give bare orders, the model applies them where they do not fit.
END_WITH_A_CHECK — End with "Before you answer, check that…" and 1 or 2 tests. If you do not, errors ship.

# Output
1 fenced json block with only these keys:
name: under 50 characters, without the word "Template".
description: under 200 characters, starting "Use when".
prompt: under 2000 characters, following every principle.
inputs: 1 entry per variable, with name, label, placeholder, and defaultValue. The placeholder is an example value. Leave defaultValue empty unless one value fits most uses.

Before you answer, check that every variable has exactly 1 inputs entry, every rule has its reason, and the prompt has no square brackets.`,
    inputs: [
      {
        name: 'task_description',
        label: 'What the template should do',
        placeholder: 'e.g., turn a customer complaint into a support reply',
        defaultValue: '',
      },
      {
        name: 'example_scenario',
        label: 'A real example to design around',
        placeholder:
          'e.g., a customer says the order arrived broken and wants a refund',
        defaultValue: '',
      },
    ],
  },
];
