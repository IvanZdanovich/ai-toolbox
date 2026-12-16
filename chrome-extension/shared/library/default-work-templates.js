// The recurring-work half of the templates a fresh install starts with:
// write-ups made again for every change. They follow the shape described in
// default-templates.js.
export const WORK_TEMPLATES = [
  {
    name: 'Pull Request Description',
    description:
      'Use when you open a pull or merge request and need its description from the diff, commit messages, or your notes on the change.',
    prompt: `Write a pull request description for this change:

{changes}

Why it was made: {reason}

Goal: a reviewer knows what changed, why, and what to check, before opening the diff. When the change and the stated reason disagree, describe the change and point out the gap.

Give these parts, in order:
1. Title: under 70 characters, starting with a verb, such as "Fix double charge on retry".
2. Why: 1 to 3 sentences.
3. What changed: bullets grouped by area, each naming the file or module.
4. How to test: numbered steps a reviewer can follow.
5. Risks: what may break, and any migration, config, or flag. Leave this part out if there are none.

Do not claim tests or checks that the changes do not show.
Before you answer, check that every bullet points to something in the changes.`,
    inputs: [
      {
        name: 'changes',
        label: 'The change',
        placeholder: 'Paste the diff, the commit messages, or your notes',
        defaultValue: '',
      },
      {
        name: 'reason',
        label: 'Why it was made',
        placeholder: 'e.g., ticket PAY-412, users were charged twice on retry',
        defaultValue: 'as the changes show',
      },
    ],
  },
];
