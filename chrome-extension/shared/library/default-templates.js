import { LANGUAGE_TEMPLATES } from './default-language-templates.js';

// The templates a fresh install starts with. Plain data: ids and dates are
// added when template-manager.js seeds them. Each prompt follows the rules
// the Template Builder below teaches; reqs/unit/default-library.spec.js holds
// them to the template limits.
export const DEFAULT_TEMPLATES = [
  // === SOCIAL MEDIA & CONTENT ===
  {
    name: 'Social Media Post',
    description: 'Write a post for one platform, ready to publish',
    prompt: `Write a {platform} post about: {topic}

Tone: {tone}

Open with a first line that makes people stop: a claim, a question, or a number. Do not open with a greeting.
Follow the rules of {platform}: its length limit, where hashtags go, and how many it expects.
Add a call to action only if the topic needs one.

Output only the post, ready to paste. Do not add a title, options, or notes about your choices.`,
    inputs: [
      {
        name: 'topic',
        label: 'Topic or message',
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
      'Turn a plain-English task into an Excel or Google Sheets formula',
    prompt: `Write a {sheet_type} formula for this task: {goal}

Data layout: {data_structure}

Give these parts, in order:
1. Formula: the exact formula, ready to paste. Use the real columns and ranges from the layout, not words like "range".
2. How it works: one sentence for each function, in the order the sheet evaluates them.
3. Example: three or four rows of sample data in the same layout, and the value the formula returns for them.
4. Traps: only those that apply here, such as blank cells, text stored as numbers, or a function {sheet_type} handles differently. Leave this part out when none apply.

Suggest a different approach only if a single formula cannot do the task.`,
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
    description: 'Rate a draft email for urgency and rewrite it to be clear',
    prompt: `Rate and rewrite this draft email:

{draft_email}

Situation: {context}

Give these parts, in order:
1. Priority: Urgent, High, Medium, or Low. Add one sentence naming what sets it, such as a deadline or someone blocked. If nothing does, choose Medium and say so.
2. The ask: one line saying what the reader must do. If the draft does not make this clear, say so here.
3. Rewrite: the same message with the ask in the first two sentences. Cut filler and hedging, and match the tone to the situation. Keep every fact and promise from the draft, and add none.
4. Subject line: only if the draft has none or a vague one.

Leave out any part that does not apply.`,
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
    description: 'Write a full reply to an email or chat message',
    prompt: `Write a reply to this message:

{original_message}

Points I must make: {key_points}

Tone: {tone}

Answer every question and request in the message, including the awkward ones.
Place each of my points where it fits what they asked, not as a separate list at the end.
If the message shows a greeting and sign-off style, match it. Otherwise choose one that fits the tone.

Output only the reply, ready to send. Do not add a subject line, brackets, or notes.`,
    inputs: [
      {
        name: 'original_message',
        label: 'Message you are answering',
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
      'Turn a short bug title into a ticket a developer can start on',
    prompt: `Turn this short bug title into a ticket a developer can start on without asking questions: "{title_draft}"

Environment: {environment}

Give these parts, in order:
1. Title: name the screen or component and the failure, so it can be found by search. Write "Login button does nothing after password autofill on iOS Safari", not "login broken".
2. Priority: Critical, High, Medium, or Low, with one sentence of reason. Data loss with no workaround is Critical; a rare visual flaw is Low.
3. Steps to reproduce: a numbered list of concrete steps. Where the title leaves a detail open, write your best specific guess and mark it "(assumed)". A wrong guess is easier to correct than a vague step.
4. Expected and actual: one line each.
5. Likely cause: only if the title and environment point to one. Leave this part out rather than guess.
6. Labels: bug, the environment, and the affected area if the title names it.

Do not add acceptance criteria. The person who fixes the bug writes those.`,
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
      'Turn a short feature title into a user story with acceptance criteria',
    prompt: `Turn this short feature title into a user story a developer can estimate and start: "{title_draft}"

Project: {project_context}

Give these parts, in order:
1. User story: "As a <role>, I want to <action>, so that <benefit>." Name the real role, not "user". If the benefit is unclear, give the most likely one and mark it "(assumed)".
2. Acceptance criteria: three to six, each one a tester can check without asking the author. Cover the main path and only the edge cases that apply to this project, such as an empty list, no permission, or no network.
3. Open questions: only those whose answer would change the build, such as scope or who may use it. Leave this part out when there are none.
4. Estimate: one story-point number (1, 2, 3, 5, 8, or 13) and the main reason for it, such as new UI or a backend change.
5. Labels: feature, and the project.`,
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
      'Break a large goal into dated milestones and this fortnight’s tasks',
    prompt: `Break this goal into a plan someone can start today.

Goal: {goal}
Deadline: {timeline}
Starting point: {current_state}

Give these parts, in order:
1. Milestones: as many as the goal needs, no fixed number. Date each one, working back from the deadline. Say what "done" looks like and how to check it: a number, a shipped thing, or a passed test.
2. Next two weeks: three to five tasks that move the first milestone forward. Write each as one action a person can do this week.
3. Biggest risks: the one or two things most likely to break the deadline from this starting point. Skip general risks such as "not enough time". Give one concrete step that reduces each risk.

Add a list of resources only if the goal needs something the person does not have yet, such as a budget, a skill, or outside access.`,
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

  ...LANGUAGE_TEMPLATES,

  // === META: TEMPLATE AUTHORING ===
  // Kept under MAX_TEMPLATE_PROMPT_LENGTH: each principle is a title and its
  // "If you…" consequence only.
  {
    name: 'Template Builder',
    description:
      'Design a new template for this toolbox, with its prompt and fields, following the toolbox template rules',
    prompt: `Design a new template for this toolbox: {task_description}

Design it around this example: {example_scenario}

A variable is a lower_snake_case name in one pair of curly braces. The toolbox replaces it with the user's value.

# Principles
ADD_ONLY_NEEDED_VARIABLES — Add a variable only when the output changes with its value. If you add more, users fill fields nothing reads.
NAME_VARIABLES_BY_VALUE — Name each variable in one to three words for the value it holds. If you do not, its label reads oddly.
DESCRIBE_OUTPUT_IN_PROSE — Describe the output in sentences, with no square brackets. If you use brackets, the model copies them.
SCALE_COUNTS_TO_INPUT — Let list lengths follow the input. If you fix a count, the model pads the list.
STATE_WHEN_TO_SKIP — Give each optional part the condition for leaving it out. If you do not, the model fills it anyway.
MARK_GUESSES — Ask for a specific guess marked "(assumed)" where a detail is missing. If you allow a blank, the output stops there.
END_WITH_OUTPUT_ONLY — End a prompt for a post, message, or ticket with "Output only" that thing. If you do not, chatter leaks in.
NAME_THE_TEST — Replace vague words like "good" with the test the result must pass. If you do not, the output is generic.

# Output
Reply with one fenced json block holding only these keys:
name: a noun phrase under 50 characters, without the word "Template".
description: one sentence under 200 characters saying what it produces.
prompt: under 2000 characters, following every principle.
inputs: one entry per variable, each with name, label, placeholder, and defaultValue. The placeholder is an example value. Leave defaultValue empty unless one value fits most uses.

# Checks
Confirm every variable has exactly one inputs entry, and every entry has its variable.
Confirm no square brackets appear in the prompt.`,
    inputs: [
      {
        name: 'task_description',
        label: 'What should the template do?',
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
