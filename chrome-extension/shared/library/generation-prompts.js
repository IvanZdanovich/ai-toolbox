import { LIMITS } from '../constants.js';
import { extractVariables } from '../helpers.js';

/**
 * What the template editor's Generate buttons ask the model to write.
 *
 * Whatever the user has typed is a draft: the model first settles the intent
 * behind the template, then keeps the draft's meaning and variables, and
 * completes and develops what is vague or missing. The requests are written
 * the way this repo's guidance is (.claude/rules/guidance-files.md): ordered
 * steps that each say when they are done, principles that carry their reason
 * and the failure they prevent ("If you…"), and checks. A generated prompt
 * carries its own rules the same way, and keeps the shape every starter
 * template has (default-templates.js). The description is what the chat
 * picks a template by (agent/chat-templates.js), so it is asked for as
 * "Use when…", naming a neighbour where one of the user's templates is close.
 */

// How many of the user's other templates are listed as possible neighbours.
const MAX_NEIGHBOURS = 15;

// The most rules a generated prompt carries, so its reasons fit the limit.
export const MAX_PROMPT_RULES = 5;

export function neighbourList(others) {
  return others
    .slice(0, MAX_NEIGHBOURS)
    .map(({ name, description }) =>
      description ? `"${name}": ${description}` : `"${name}"`
    )
    .join('\n');
}

export function draft(label, text) {
  const value = String(text ?? '').trim();
  return value ? `${label}:\n${value}` : `${label}: none yet`;
}

/**
 * @param {{ name: string, description?: string, prompt?: string,
 *   others?: Array<{name: string, description?: string}> }} template
 *   the template being edited, and the user's other templates.
 */
export function descriptionPrompt({
  name,
  description = '',
  prompt = '',
  others = [],
}) {
  const max = LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH;
  const neighbours = others.filter((other) => other.name !== name);
  return `Develop the description of a prompt template named "${name}", from the user's drafts below.

${draft('Description draft', description)}

${draft('Prompt draft', prompt)}
${
  neighbours.length
    ? `\nThe user's other templates:\n${neighbourList(neighbours)}\n`
    : ''
}
# Intent
Produce 1 line that lets a person, or a model choosing between templates, tell when this template fits. When the drafts and these principles conflict, keep the user's meaning.

# Steps
INTENT — Settle the intent behind the template: who runs it, on what input, and what result they need.
Done when you can say it in 1 sentence. Take it from the drafts and the name; where they are silent, choose the most common use of a template with this name.

DEVELOP — Develop the description draft into "Use when <situation and input>, <what it produces>."
Done when the line holds the intent. Keep the draft's words where they are already right.

SEPARATE — Compare the intent with each of the user's other templates.
Done when you know whether one could be mistaken for this one. If one could, end with "Not for <the situation that one handles>; use <its exact name>."

# Principles
KEEP_USER_MEANING — Keep what the user meant, and change only what is wrong, vague, or missing. If you replace their idea with a better-sounding one, the template stops doing what they built it for.
NAME_SITUATION_FIRST — Open with the situation and input the user has, such as "a draft email". If you open with what the template is, nobody can tell when to pick it.
NAME_REAL_NEIGHBOURS — Name only templates listed above, by their exact names. If you name one that does not exist, the chat looks for it and fails.

# Checks
Confirm the line starts with "Use when" and is at most ${max} characters.
Confirm it keeps the intent of the drafts.
Output only the description, on 1 line, with no quotes.`;
}

/**
 * @param {{ name: string, description?: string, prompt?: string }} template
 *   the template being edited.
 */
export function promptPrompt({ name, description = '', prompt = '' }) {
  const max = LIMITS.MAX_TEMPLATE_PROMPT_LENGTH;
  const variables = extractVariables(prompt);
  return `Develop the prompt of a template named "${name}", from the user's drafts below.

${draft('Description draft', description)}

${draft('Prompt draft', prompt)}
${
  variables.length
    ? `\nVariables the user already set up: ${variables.map((v) => `{${v}}`).join(', ')}\n`
    : ''
}
A variable is a lower_snake_case name in 1 pair of curly braces. The user fills each one in before a run, in a field labelled from its name.

# Intent
Produce a prompt that gives a good result on a messy real input, and explains each of its rules to the model that reads it. When the drafts and these principles conflict, keep the user's meaning. When two principles conflict, keep the prompt shorter.

# Steps
INTENT — Settle the intent behind the template: who runs it, on what input, and what result they need.
Done when you can say it in 1 sentence. It becomes the prompt's Goal line.

KEEP — Keep every variable the user set up and every instruction of the draft that serves the intent.
Done when each part of the draft is kept, reworded, or dropped because it works against the intent.

COMPLETE — Add what the intent needs and the draft lacks: the parts of the answer in order, the input each part depends on, and the condition for leaving an optional part out.
Done when a model could follow the prompt without asking a question.

REASON — Write up to ${MAX_PROMPT_RULES} rules for the mistakes a model would make on this task, each followed by its reason as "If you <wrong move>, <what the user would see>."
Done when every rule names a failure a person would notice, such as "the reply misses a question".

CHECK — Run the checks below, fix each failure, and run them again.
Done when one full pass succeeds.

# Principles
KEEP_USER_MEANING — Keep what the user meant, and change only what is wrong, vague, or missing. If you replace their idea, the template stops doing what they built it for.
ADD_ONLY_NEEDED_VARIABLES — Add a variable only when the result changes with its value, named for the value it holds. If you add more, the user fills fields nothing reads.
GIVE_EVERY_RULE_A_REASON — Follow each rule with its "If you…" reason. If you give a bare order, the model cannot tell when it applies, and follows it where it does not.
WRITE_AMOUNTS_AS_TESTS — Write counts and limits as numbers. If you write "short" or "a few", each run reads it differently.
MARK_GUESSES — Ask for a specific guess marked "(assumed)" where an input may lack a detail. If you allow a blank, the output stalls there.
DESCRIBE_SLOTS_IN_WORDS — Use no square brackets. If you do, the model copies them into the answer.

# Output Shape
Lay the prompt out in this order, filling every angle-bracket slot:

<The task, in 1 or 2 sentences that use the variables.>

Goal: <the result>. When <two needs conflict>, <the way to lean>.

Give these parts, in order:
1. <Part>: <what it holds>. Leave this part out when <condition>.

Rules:
<A rule>. If you <wrong move>, <what the user would see>.

Before you answer, check that <1 or 2 tests the answer must pass>.
Output only <the result>.

Drop the last line unless the result is a post, a message, a ticket, or another text the user pastes elsewhere.

# Checks
Confirm the prompt is at most ${max} characters.
Confirm every variable the user set up still appears, and every variable is used.
Confirm every rule has its "If you…" reason.
Confirm no slot is left unfilled.
Output only the prompt, with no title, quotes, or notes.`;
}
