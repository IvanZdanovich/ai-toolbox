import { WORKFLOW_STEP_TYPES } from '../constants.js';

// The starter workflows that drive a browser tab of the agent's own, in the
// shape of default-page-workflows.js. They browse signed in, as the user sees
// the page, since the pages they check and the forms they fill are mostly the
// user's own; signed in, the tab goes only to the page the user ran them on or
// the address they gave.
export const BROWSER_WORKFLOWS = [
  {
    name: 'Check This Page for Problems',
    description:
      'Use when the page in your active tab looks broken or is hard to use, and you want its problems listed with what to fix first.',
    steps: [
      {
        name: 'Check the page',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'problems',
        tools: ['read_page', 'browser'],
        browserSignedIn: true,
        maxIterations: 8,
        prompt: `Check the page in the user's active tab for problems a visitor would meet.

What I noticed, if anything: {what_i_noticed}

Goal: every problem the page shows, each tied to the place on the page it is on. When you are not sure something is a problem, list it under "Unsure" rather than leave it out.

First read the page with read_page: it shows the page as I see it now, error messages included, and gives its URL.
Then open that URL with the browser tool: its outline shows the headings, text, and numbered links, buttons and fields.
Look for:
1. Controls without a name: a button, link or field shown with no quoted name.
2. Links whose name does not say where they go, such as "click here".
3. Fields without a label, and required fields that do not say what they need.
4. Headings that skip a level, or a page without a level-1 heading.
5. Error messages, empty sections, and text that says something failed.
6. What I noticed: if I wrote something, open up to 3 of its links, or click a control that sends nothing, to see it for yourself.
Do not type into fields, and do not click anything that sends, buys or deletes.
Reply with a list: each problem, where it is (such as "[4] button" or the heading it is under), and what a visitor meets.
If the page could not be read, say so in 1 line.
Before you answer, check that every problem names a place on the page you actually read.`,
      },
      {
        name: 'Write the fix list',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'fixes',
        prompt: `Turn these page problems into a list of fixes:

{steps.problems}

What I noticed, if anything: {what_i_noticed}

Goal: someone who builds the page knows what to fix first. When a problem's cause is not clear from the notes, say what to look at rather than guess a fix.

Give these parts, in order:
1. Fix first: up to 3 problems that stop visitors from doing what they came for, each with 1 line on the fix.
2. A markdown table with the columns Problem, Where, Who it affects, and Fix, for the rest, most harmful first.
3. Unsure: anything the notes list as unsure, with what would settle it.

If the notes say the page could not be read, say so in 1 line instead.
Before you answer, check that every problem in the list appears in the notes.`,
      },
    ],
  },
  {
    name: 'Fill a Form From Notes',
    description:
      'Use when a web form, such as a ticket, an application, or a request, has to be filled in from notes you have, and sent once you allow it.',
    steps: [
      {
        name: 'Fill in the form',
        type: WORKFLOW_STEP_TYPES.AGENT,
        outputKey: 'form_report',
        tools: ['browser'],
        browserSignedIn: true,
        maxIterations: 10,
        prompt: `Fill in the web form at {form_url} from my notes, and send it once it is complete.

MY NOTES:
{notes}

Goal: every field my notes answer holds what they say, and the form is sent only when every required field is filled. When my notes do not answer a field, leave it empty rather than invent a value.

Open the form with the browser tool. Its outline numbers the fields: "type" fills a text field, "select" chooses an option of a drop-down, "click" ticks a checkbox or radio button.
Fill the fields in the order the form shows them, 1 action at a time: after each, the outline is new, and so are its numbers.
If a required field is still empty when you are done, do not send the form.
Otherwise click the button that sends it. I am asked to allow that click; if I do not, stop.
If the page shows an error after sending, fix the fields it names, once.
Reply with:
1. Filled: each field and what it now holds.
2. Left empty: each field my notes did not answer, required ones first.
3. Sent: Yes, No and why, or Not allowed, with any message the page showed.
Before you answer, check that every value you typed comes from my notes.`,
      },
      {
        name: 'List what is left to do',
        type: WORKFLOW_STEP_TYPES.PROMPT,
        outputKey: 'next',
        prompt: `Tell me where this form stands, from the report below:

{steps.form_report}

Goal: I know in 30 seconds whether the form went through and what I still have to do. When the report does not say whether it was sent, say that it may not have been.

Give these parts, in order:
1. Status: Sent, Not sent, or Not allowed, in 1 line.
2. To do: each field I still have to fill and each step left, as a checklist, required ones first.
3. Check: any value in the report that looks wrong or does not match the field.

Before you answer, check that every field you name appears in the report.`,
      },
    ],
  },
];
