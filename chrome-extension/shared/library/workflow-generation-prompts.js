import { LIMITS, WORKFLOW_STEP_TYPES } from '../constants.js';
import { extractVariables } from '../helpers.js';
import { extractWorkflowVariables } from './workflow-schema.js';
import {
  MAX_PROMPT_RULES,
  draft,
  neighbourList,
} from './generation-prompts.js';

/**
 * What the workflow editor's Generate buttons ask the model to write: the
 * workflow's description, and the prompt or goal of one step.
 *
 * As for templates (generation-prompts.js), whatever the user typed is a draft
 * developed from the intent behind it, and the requests are written as this
 * repo's guidance is: steps that say when they are done, principles that carry
 * their reason, and checks. A step is never written alone: the request shows
 * the steps around it, the earlier results it may use by their exact
 * references, and the run inputs other steps already ask for, so the step
 * joins the chain instead of asking the user for what an earlier step made.
 */

function stepKind(step) {
  if (step.type === WORKFLOW_STEP_TYPES.AGENT) {
    const tools = step.tools?.length ? step.tools.join(', ') : 'no tools';
    return `an agent, with ${tools}`;
  }
  if (step.type === WORKFLOW_STEP_TYPES.TEMPLATE) {
    return 'runs a saved template';
  }
  return 'asks the AI once';
}

function stepList(steps) {
  return steps
    .map(
      (step, i) =>
        `${i + 1}. ${step.name || `Step ${i + 1}`} (${stepKind(step)})`
    )
    .join('\n');
}

/**
 * @param {{ name: string, description?: string, steps?: object[],
 *   others?: Array<{name: string, description?: string}> }} workflow
 *   the workflow being edited, and the user's other workflows.
 */
export function workflowDescriptionPrompt({
  name,
  description = '',
  steps = [],
  others = [],
}) {
  const max = LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH;
  const neighbours = others.filter((other) => other.name !== name);
  return `Develop the description of a workflow named "${name}", from the user's drafts below.

${draft('Description draft', description)}

Its steps, run from top to bottom:
${steps.length ? stepList(steps) : 'none yet'}
${
  neighbours.length
    ? `\nThe user's other workflows:\n${neighbourList(neighbours)}\n`
    : ''
}
# Intent
Produce 1 line that lets a person tell when to run this workflow rather than another one. When the drafts and these principles conflict, keep the user's meaning.

# Steps
INTENT — Settle the intent behind the workflow: who runs it, on what input, and what the last step hands them.
Done when you can say it in 1 sentence. Take it from the drafts, the name, and the steps; the steps show what it really does.

DEVELOP — Develop the description draft into "Use when <situation and input>, <what the workflow produces>."
Done when the line holds the intent. Keep the draft's words where they are already right.

SEPARATE — Compare the intent with each of the user's other workflows.
Done when you know whether one could be mistaken for this one. If one could, end with "Not for <the situation that one handles>; use <its exact name>."

# Principles
KEEP_USER_MEANING — Keep what the user meant, and change only what is wrong, vague, or missing. If you replace their idea, the workflow is described as something it does not do.
NAME_RESULT_NOT_STEPS — Name what the workflow produces, not how many steps it takes. If you list the steps, the reader learns the method but not when to run it.
NAME_REAL_NEIGHBOURS — Name only workflows listed above, by their exact names. If you name one that does not exist, the user looks for it and finds nothing.

# Checks
Confirm the line starts with "Use when" and is at most ${max} characters.
Confirm it matches what the steps do.
Output only the description, on 1 line, with no quotes.`;
}

// The earlier results a step may use, by the references it must write.
function earlierResults(steps, index) {
  if (index === 0) {
    return 'none: this is the first step';
  }
  const lines = steps
    .slice(0, index)
    .map(
      (step, i) =>
        `{steps.${step.outputKey}} is the result of step ${i + 1}, "${step.name}"`
    );
  lines.push(`{previous} is the result of step ${index}, the step just before`);
  return lines.join('\n');
}

function agentPart(step, tools) {
  const allowed = tools.filter(({ name }) => step.tools?.includes(name));
  const list = allowed.length
    ? allowed
        .map(({ name, description }) => `${name}: ${description}`)
        .join('\n')
    : 'none: it can only reason over what it is given';
  return `
This step is an agent. It calls its tools in rounds, at most ${step.maxIterations || LIMITS.DEFAULT_AGENT_ITERATIONS} of them, then answers. Its tools:
${list}
`;
}

/**
 * @param {{ workflow: { name: string, description?: string },
 *   steps: object[], index: number,
 *   tools?: Array<{name: string, description: string}> }} request
 *   the workflow, its steps as the editor holds them, which step to write,
 *   and the agent tools there are.
 */
export function stepPromptPrompt({ workflow, steps, index, tools = [] }) {
  const step = steps[index];
  const isAgent = step.type === WORKFLOW_STEP_TYPES.AGENT;
  const what = isAgent ? 'goal' : 'prompt';
  const isLast = index === steps.length - 1;
  const ownVariables = extractVariables(step.prompt || '');
  const runInputs = extractWorkflowVariables({
    steps: steps.filter((_, i) => i !== index),
  });
  const max = LIMITS.MAX_TEMPLATE_PROMPT_LENGTH;

  return `Develop the ${what} of step ${index + 1}, "${step.name || `Step ${index + 1}`}", in the workflow "${workflow.name}", from the user's drafts below.

${draft('Workflow description', workflow.description)}

The workflow's steps:
${stepList(steps)}

${draft(`Draft of this step's ${what}`, step.prompt)}
${isAgent ? agentPart(step, tools) : ''}
Earlier results this step can use:
${earlierResults(steps, index)}
${
  runInputs.length
    ? `\nInputs other steps already ask the user for: ${runInputs.map((v) => `{${v}}`).join(', ')}\n`
    : ''
}${
    ownVariables.length
      ? `\nVariables and references the draft already uses: ${ownVariables.map((v) => `{${v}}`).join(', ')}\n`
      : ''
  }
A reference above is filled in by the workflow. Any other lower_snake_case name in curly braces becomes a field the user fills in before the run.

# Intent
Produce a ${what} that does this step's share of the workflow, and hands ${isLast ? 'the user the final result' : 'the next step a result it can use'}. When the drafts and these principles conflict, keep the user's meaning. When two principles conflict, keep the ${what} shorter.

# Steps
INTENT — Settle the intent of this step: what it receives, what it must produce, and who uses that next.
Done when you can say it in 1 sentence. It becomes the Goal line.

KEEP — Keep every variable and reference the draft uses, and every instruction that serves the intent.
Done when each part of the draft is kept, reworded, or dropped because it works against the intent.

CONNECT — Take what this step works on from the earlier results and the run inputs listed above.
Done when every input the step needs comes from a listed reference or input, or from a new field only the user can fill.

COMPLETE — Add what the intent needs and the draft lacks: ${isAgent ? 'which tools to use for what, when to stop calling them, and what to report' : 'the parts of the result in order, and the condition for leaving an optional part out'}.
Done when a model could carry out the step without asking a question.

REASON — Write up to ${MAX_PROMPT_RULES} rules for the mistakes a model would make on this step, each followed by its reason as "If you <wrong move>, <what the user would see>."
Done when every rule names a failure a person would notice.

CHECK — Run the checks below, fix each failure, and run them again.
Done when one full pass succeeds.

# Principles
KEEP_USER_MEANING — Keep what the user meant, and change only what is wrong, vague, or missing. If you replace their idea, the step stops doing its part of the workflow.
USE_EXACT_REFERENCES — Write an earlier result only as its reference above. If you write another name, the run asks the user for a field the workflow should have filled.
REUSE_INPUT_NAMES — Reuse the name of an input another step already asks for when you mean the same value. If you invent a second name, the user types the same thing twice.
SHAPE_RESULT_FOR_ITS_READER — Shape the result for ${isLast ? 'the user, who reads it last' : 'the next step, which reads it as input'}. If you add greetings or notes about the work, ${isLast ? 'the user has to cut them' : 'the next step treats them as content'}.
${
  isAgent
    ? 'STATE_WHEN_TO_STOP — Say when to stop calling tools, as a number or a test. If you do not, the agent spends every round and may end with nothing to report.\n'
    : ''
}GIVE_EVERY_RULE_A_REASON — Follow each rule with its "If you…" reason. If you give a bare order, the model cannot tell when it applies, and follows it where it does not.
WRITE_AMOUNTS_AS_TESTS — Write counts and limits as numbers. If you write "short" or "a few", each run reads it differently.
DESCRIBE_SLOTS_IN_WORDS — Use no square brackets. If you do, the model copies them into the answer.

# Output Shape
Lay the ${what} out in this order, filling every angle-bracket slot:

<The task, in 1 or 2 sentences that use the references and inputs.>

Goal: <the result>. When <two needs conflict>, <the way to lean>.
${
  isAgent
    ? '\nStop when <a number or a test>.\n'
    : '\nGive these parts, in order:\n1. <Part>: <what it holds>. Leave this part out when <condition>.\n'
}
Rules:
<A rule>. If you <wrong move>, <what the user would see>.

Before you answer, check that <1 or 2 tests the result must pass>.

# Checks
Confirm the ${what} is at most ${max} characters.
Confirm every reference it uses is listed above, and every variable and reference of the draft still appears.
Confirm every rule has its "If you…" reason.
Confirm no slot is left unfilled.
Output only the ${what}, with no title, quotes, or notes.`;
}
