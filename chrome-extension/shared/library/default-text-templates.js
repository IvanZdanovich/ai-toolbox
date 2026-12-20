// The everyday text half of the templates a fresh install starts with: what is
// done again and again to text picked on a page. They follow the shape
// described in default-templates.js.
//
// They come first in the library because, until the user chooses, the
// right-click menu lists the first templates (quick-access.js). Each needs
// only the selection: it fills `selected_text`, and every other field has a
// default, so a right-click runs them at once.
export const TEXT_TEMPLATES = [
  {
    name: 'Summarize Text',
    description:
      'Use when you have a long passage, article, or thread and want its main points in a few lines.',
    prompt: `Summarize this text:

{selected_text}

Length: {length}

Goal: someone who reads only the summary knows what the text says and what, if anything, it asks of them. When brevity and accuracy conflict, keep accuracy.

Give these parts, in order:
1. Gist: 1 sentence with the main point.
2. Key points: within the length asked, each 1 line, in the order of importance, not the order of the text.
3. Asks and deadlines: anything the text asks the reader to do, with dates as written. Leave this part out when there are none.

Use only what the text says. Keep names, numbers, and dates exactly as written.
Before you answer, check that every point and number in the summary appears in the text.`,
    inputs: [
      {
        name: 'selected_text',
        label: 'Text to summarize',
        placeholder: 'Paste the text, or select it on a page',
        defaultValue: '',
      },
      {
        name: 'length',
        label: 'Length',
        placeholder: 'e.g., 3 bullets, 5 bullets, 1 paragraph',
        defaultValue: '5 bullets at most',
      },
    ],
  },
  {
    name: 'Explain Simply',
    description:
      'Use when a passage is full of jargon or assumes knowledge you lack, and you want it in plain words. Not for program code; use Explain Code.',
    prompt: `Explain this text in plain words:

{selected_text}

Who it is for: {reader}

Goal: the reader understands what the text means and why it matters to them. When simplicity and correctness conflict, stay correct and say what you left out.

Give these parts, in order:
1. In short: 2 or 3 sentences, with no jargon.
2. Terms: each term the reader may not know, with a 1-line meaning as the text uses it. Leave this part out if there are none.
3. Example: 1 everyday example that shows the main idea.
4. Why it matters: 1 line on what it means in practice.

If the text is unclear even to an expert, say which part and why, rather than guess.
Before you answer, check that the plain version says nothing the text does not.`,
    inputs: [
      {
        name: 'selected_text',
        label: 'Text to explain',
        placeholder: 'Paste the text, or select it on a page',
        defaultValue: '',
      },
      {
        name: 'reader',
        label: 'Who it is for',
        placeholder:
          'e.g., someone new to the field, a 12-year-old, my manager',
        defaultValue: 'someone new to the field',
      },
    ],
  },
  {
    name: 'Explain Code',
    description:
      'Use when you have a piece of code, from a review, a docs page, or an answer online, and want to know what it does and where it may break.',
    prompt: `Explain this code:

{selected_text}

What I want to know: {question}

Goal: the reader can tell what the code does and whether to trust it. When the code's intent is unclear, describe what it does, not what it may have been meant to do.

Give these parts, in order:
1. Language and purpose: 1 line.
2. Step by step: what each part does, in the order it runs, quoting short pieces of the code.
3. Problems: what goes wrong when the code is used as intended, such as bugs, unhandled inputs, security or performance risks, worst first, each with the line it is on. Write "None found" if there are none. A feature it lacks is a limit, not a problem: name up to 3 limits in 1 line.
4. Answer: to what I want to know, if it is not answered above.

Before you answer, check that every problem you list points to code that is actually in the snippet.`,
    inputs: [
      {
        name: 'selected_text',
        label: 'Code',
        placeholder: 'Paste the code, or select it on a page',
        defaultValue: '',
      },
      {
        name: 'question',
        label: 'What you want to know',
        placeholder:
          'e.g., is this safe to use, why it is slow, how to call it',
        defaultValue: 'what it does, and any bugs or risks',
      },
    ],
  },
  {
    name: 'Complete a Ticket',
    description:
      'Use when a ticket exists but is thin: you want its full description and acceptance criteria in your team’s format, and the open decisions listed. Not for a bare title; use Story Ticket from Title.',
    prompt: `Complete this ticket:

{selected_text}

Our ticket format: {ticket_format}
Project context: {project_context}

Goal: a ticket the team can estimate and build without a meeting, in our format. When the ticket does not settle a key decision, list it as an open question rather than decide it in the description.

Give these parts, in order:
1. Title: kept, or sharpened to name the user-facing outcome.
2. Description: every section of our format, in its order, filled from the ticket. Keep all facts, links, and names. Mark anything you inferred "(assumed)". Write "Not stated" in a section the ticket gives nothing for.
3. Acceptance criteria: numbered, each as Given / When / Then, each testable on its own. Cover the main path, the edge cases the ticket implies, and errors.
4. Open questions: the decisions that change scope, design, or effort, such as behaviour in an edge case, permissions, data kept, or what is out of scope. For each: the question, 2 or 3 options, and the one you recommend with 1 reason.
5. Out of scope: only what the ticket or the questions make worth saying.

Before you answer, check that every acceptance criterion traces to the description or an assumption, and no criterion depends on an open question's answer.`,
    inputs: [
      {
        name: 'selected_text',
        label: 'Ticket',
        placeholder: 'Paste the ticket, or select it in your tracker',
        defaultValue: '',
      },
      {
        name: 'ticket_format',
        label: 'Our ticket format',
        placeholder:
          'e.g., User story, Background, Scope, Design, Dependencies',
        defaultValue:
          'User story (As a / I want / So that), Background, Scope, Dependencies',
      },
      {
        name: 'project_context',
        label: 'Project context',
        placeholder: 'e.g., B2B web app, React and Node, GDPR applies',
        defaultValue: 'as the ticket shows',
      },
    ],
  },
];
