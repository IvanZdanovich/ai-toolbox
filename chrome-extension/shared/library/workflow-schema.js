import {
  extractVariables,
  generateId,
  variableLabel,
  variablePlaceholder,
} from '../helpers.js';
import { LIMITS, WORKFLOW_STEP_TYPES } from '../constants.js';
import { AGENT_TOOL_NAMES } from '../agent/agent-tools.js';

/**
 * Agentic workflows: an ordered list of steps that share one context.
 *
 * Step types:
 *   prompt   — one model call; its text output lands in the shared context
 *   agent    — a tool-calling loop that runs until the model stops asking for
 *              tools or hits its iteration budget
 *   template — runs one of the user's saved templates
 *
 * Steps reference earlier output with {steps.<outputKey>} or {previous}; any
 * other {placeholder} becomes an input the user fills in before the run.
 * A template step's `fill` says which of its template's fields an earlier
 * result fills, as { field: 'steps.<outputKey>' }; the rest are asked for.
 */

const FILL_REFERENCE = /^steps\.[\w-]+$/;

const STEP_REFERENCE = /^(?:steps\.[\w-]+|previous)$/;

/** The names of every input the steps' own prompts refer to. */
export function extractWorkflowVariables(workflow) {
  const variables = (workflow.steps || []).flatMap((step) =>
    extractVariables(step.prompt || '')
  );
  return [...new Set(variables)].filter((name) => !STEP_REFERENCE.test(name));
}

/**
 * Everything to ask for before a run: the inputs the steps' prompts refer to,
 * plus those of each saved template a step runs, with the label and default the
 * template gives them.
 */
export function describeWorkflowInputs(workflow, templates = []) {
  const inputs = new Map();

  for (const step of workflow.steps || []) {
    const template = templates.find(({ id }) => id === step.templateId);
    const described =
      step.type === WORKFLOW_STEP_TYPES.TEMPLATE
        ? template?.inputs || []
        : extractVariables(step.prompt || '').map((name) => ({ name }));
    const filled = step.type === WORKFLOW_STEP_TYPES.TEMPLATE ? step.fill : {};

    for (const { name, label, placeholder, defaultValue } of described) {
      if (STEP_REFERENCE.test(name) || filled?.[name]) {
        continue;
      }
      const known = inputs.get(name);
      inputs.set(name, {
        name,
        label: known?.label || label,
        placeholder: known?.placeholder || placeholder,
        defaultValue: known?.defaultValue || defaultValue || '',
      });
    }
  }

  return [...inputs.values()].map((input) => ({
    ...input,
    label: input.label || variableLabel(input.name),
    placeholder: input.placeholder || variablePlaceholder(input.name),
  }));
}

/**
 * Everything that keeps a workflow from being saved, as instructions. `step` is
 * the index of the step to correct and `field` what in it, where there is one.
 * @returns {Array<{message: string, step?: number, field?: string}>}
 */
export function findWorkflowProblems(workflow) {
  const problems = [];
  const { name = '', description = '', steps = [] } = workflow;

  if (name.trim().length === 0) {
    problems.push({ message: 'Give the workflow a name', field: 'name' });
  } else if (name.length > LIMITS.MAX_TEMPLATE_NAME_LENGTH) {
    problems.push({
      message: `Shorten the workflow name to ${LIMITS.MAX_TEMPLATE_NAME_LENGTH} characters or less`,
      field: 'name',
    });
  }

  if (description.length > LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH) {
    problems.push({
      message: `Shorten the description to ${LIMITS.MAX_TEMPLATE_DESCRIPTION_LENGTH} characters or less`,
      field: 'description',
    });
  }

  if (steps.length === 0) {
    problems.push({ message: 'A workflow needs at least one step' });
  } else if (steps.length > LIMITS.MAX_WORKFLOW_STEPS) {
    problems.push({
      message: `A workflow can have at most ${LIMITS.MAX_WORKFLOW_STEPS} steps`,
    });
  }

  const seenKeys = new Set();
  steps.forEach((step, index) => {
    for (const [field, message] of stepProblems(step, seenKeys)) {
      problems.push({
        message: `Step ${index + 1}: ${message}`,
        step: index,
        field,
      });
    }
    seenKeys.add(step.outputKey);
  });

  return problems;
}

function stepProblems(step, seenKeys) {
  const problems = [];
  const { AGENT, TEMPLATE } = WORKFLOW_STEP_TYPES;

  if (!Object.values(WORKFLOW_STEP_TYPES).includes(step.type)) {
    problems.push(['type', `unknown step type "${step.type}"`]);
  }

  if (step.type === TEMPLATE) {
    if (!step.templateId) {
      problems.push(['templateId', 'choose a template to run']);
    }
    // Steps can be reordered after a field was set to a result.
    for (const [field, from] of Object.entries(step.fill || {})) {
      if (!seenKeys.has(from.replace(/^steps\./, ''))) {
        problems.push([
          'fill',
          `fill “${field}” from an earlier step's result, or have it asked for`,
        ]);
      }
    }
  } else if (!step.prompt || step.prompt.trim().length === 0) {
    problems.push([
      'prompt',
      step.type === AGENT ? 'write a goal for the agent' : 'write a prompt',
    ]);
  } else if (step.prompt.length > LIMITS.MAX_TEMPLATE_PROMPT_LENGTH) {
    problems.push([
      'prompt',
      `shorten the prompt to ${LIMITS.MAX_TEMPLATE_PROMPT_LENGTH} characters or less`,
    ]);
  }

  if (step.type === AGENT) {
    const tools = step.tools || [];
    if (tools.length === 0) {
      problems.push(['tools', 'allow the agent at least one tool']);
    }
    for (const tool of tools) {
      if (!AGENT_TOOL_NAMES.includes(tool)) {
        problems.push(['tools', `unknown tool "${tool}"`]);
      }
    }

    const rounds = Number(step.maxIterations);
    if (
      step.maxIterations !== undefined &&
      (!Number.isInteger(rounds) ||
        rounds < 1 ||
        rounds > LIMITS.MAX_AGENT_ITERATIONS)
    ) {
      problems.push([
        'maxIterations',
        `allow between 1 and ${LIMITS.MAX_AGENT_ITERATIONS} rounds of tool use`,
      ]);
    }
  }

  if (!step.outputKey || !/^[\w-]+$/.test(step.outputKey)) {
    problems.push([
      'outputKey',
      'use only letters, numbers, dashes and underscores in the result name',
    ]);
  } else if (seenKeys.has(step.outputKey)) {
    problems.push([
      'outputKey',
      `choose another result name, an earlier step already uses "${step.outputKey}"`,
    ]);
  }

  return problems;
}

/** The same problems, as text alone. */
export function validateWorkflow(workflow) {
  return findWorkflowProblems(workflow).map(({ message }) => message);
}

// Fills in the fields the editor may leave off and drops anything unknown, so
// what reaches storage always matches the documented step shape.
export function normalizeStep(step, index) {
  const type = step.type || WORKFLOW_STEP_TYPES.PROMPT;
  const normalized = {
    id: step.id || generateId(),
    name: (step.name || `Step ${index + 1}`).trim(),
    type,
    outputKey: (step.outputKey || `step_${index + 1}`).trim(),
    prompt: (step.prompt || '').trim(),
  };

  if (step.provider) {
    normalized.provider = step.provider;
  }
  if (step.model) {
    normalized.model = step.model;
  }

  if (type === WORKFLOW_STEP_TYPES.AGENT) {
    normalized.tools = (step.tools || []).filter((tool) =>
      AGENT_TOOL_NAMES.includes(tool)
    );
    normalized.maxIterations =
      Number(step.maxIterations) || LIMITS.DEFAULT_AGENT_ITERATIONS;
    // Left off means signed out, in incognito.
    if (normalized.tools.includes('browser') && step.browserSignedIn === true) {
      normalized.browserSignedIn = true;
    }
  }

  if (type === WORKFLOW_STEP_TYPES.TEMPLATE) {
    normalized.templateId = step.templateId;
    const fill = Object.entries(step.fill || {}).filter(
      ([field, from]) =>
        /^[\w-]+$/.test(field) &&
        typeof from === 'string' &&
        FILL_REFERENCE.test(from)
    );
    if (fill.length > 0) {
      normalized.fill = Object.fromEntries(fill);
    }
  }

  return normalized;
}
