/**
 * Workflow generation prompts.
 *
 * What the workflow editor's Generate buttons send to the model. A step is
 * written as part of its workflow: the request shows the earlier results it
 * may use by their exact references, and the inputs other steps already ask
 * for, so a generated step does not ask the user for what the workflow made.
 */

import { describe, it, expect } from 'vitest';
import {
  stepPromptPrompt,
  workflowDescriptionPrompt,
} from '../../../chrome-extension/shared/library/workflow-generation-prompts.js';
import {
  MAX_TEMPLATE_DESCRIPTION_LENGTH,
  MAX_TEMPLATE_PROMPT_LENGTH,
} from '../../../chrome-extension/constraints/template.constraints.js';
import {
  agentTools,
  otherWorkflows,
  researchWorkflowBeingWritten as workflow,
} from '../unit-examples/workflow-generation-prompts.examples.js';

const { steps } = workflow;
const forDescription = workflowDescriptionPrompt({
  ...workflow,
  others: otherWorkflows,
});
const forAgentStep = stepPromptPrompt({
  workflow,
  steps,
  index: 0,
  tools: agentTools,
});
const forMiddleStep = stepPromptPrompt({ workflow, steps, index: 1 });
const forLastStep = stepPromptPrompt({ workflow, steps, index: 2 });

const requests = [
  ['description', forDescription],
  ['agent step', forAgentStep],
  ['prompt step', forMiddleStep],
];

describe('WorkflowGenerationPrompts: Given a workflow being written in the editor', () => {
  describe('WorkflowGenerationPrompts: When its description is generated', () => {
    it('WorkflowGenerationPrompts: Then it hands over the description draft and the steps', () => {
      expect(forDescription).toContain(
        `Description draft:\n${workflow.description}`
      );
      expect(forDescription).toContain('2. Compare (asks the AI once)');
    });

    it('WorkflowGenerationPrompts: Then it asks for a "Use when" line within MAX_TEMPLATE_DESCRIPTION_LENGTH', () => {
      expect(forDescription).toContain('"Use when <situation and input>');
      expect(forDescription).toContain(
        `at most ${MAX_TEMPLATE_DESCRIPTION_LENGTH} characters`
      );
    });

    it('WorkflowGenerationPrompts: Then it lists the other workflows but not this one', () => {
      const listed = forDescription.split("The user's other workflows:")[1];
      expect(listed).toContain('"Research Brief"');
      expect(listed.split('# Intent')[0]).not.toContain(`"${workflow.name}"`);
    });
  });

  describe('WorkflowGenerationPrompts: When the first step, an agent, is generated', () => {
    it('WorkflowGenerationPrompts: Then it asks for a goal, not a prompt', () => {
      expect(forAgentStep).toMatch(/^Develop the goal of step 1/);
    });

    it('WorkflowGenerationPrompts: Then it describes only the tools the step may use', () => {
      expect(forAgentStep).toContain('fetch_url: Fetch a public web page.');
      expect(forAgentStep).not.toContain('read_page:');
    });

    it('WorkflowGenerationPrompts: Then it asks the agent goal to say when to stop', () => {
      expect(forAgentStep).toContain('STATE_WHEN_TO_STOP — ');
      expect(forAgentStep).toContain('Stop when <a number or a test>.');
    });

    it('WorkflowGenerationPrompts: Then it offers no earlier results', () => {
      expect(forAgentStep).toContain('none: this is the first step');
    });
  });

  describe('WorkflowGenerationPrompts: When a step in the middle is generated', () => {
    it('WorkflowGenerationPrompts: Then it lists the earlier results by the references the run fills', () => {
      expect(forMiddleStep).toContain(
        '{steps.competitors} is the result of step 1, "Find competitors"'
      );
      expect(forMiddleStep).toContain('{previous} is the result of step 1');
    });

    it('WorkflowGenerationPrompts: Then it names the inputs other steps already ask for, to reuse', () => {
      expect(forMiddleStep).toContain(
        'Inputs other steps already ask the user for: {company}, {audience}'
      );
    });

    it('WorkflowGenerationPrompts: Then it shapes the result for the next step', () => {
      expect(forMiddleStep).toContain('the next step a result it can use');
    });
  });

  describe('WorkflowGenerationPrompts: When the last step is generated', () => {
    it('WorkflowGenerationPrompts: Then it shapes the result for the user', () => {
      expect(forLastStep).toContain('the user the final result');
    });

    it('WorkflowGenerationPrompts: Then it keeps the variables the draft already uses', () => {
      expect(forLastStep).toContain(
        'Variables and references the draft already uses: {audience}'
      );
    });
  });

  describe('WorkflowGenerationPrompts: When any request is read as guidance', () => {
    it.each(requests)(
      'WorkflowGenerationPrompts: Then the %s request settles the intent first',
      (_what, request) => {
        expect(request.split('# Steps')[1].trim()).toMatch(/^INTENT — /);
      }
    );

    it.each(requests)(
      'WorkflowGenerationPrompts: Then every step of the %s request says when it is done',
      (_what, request) => {
        const blocks = request
          .split('# Steps')[1]
          .split('# Principles')[0]
          .trim()
          .split('\n\n');
        for (const block of blocks) {
          expect(block.split('\n')[1]).toMatch(/^Done when /);
        }
      }
    );

    it.each(requests)(
      'WorkflowGenerationPrompts: Then every principle of the %s request gives its reason as "If you…"',
      (_what, request) => {
        const lines = request
          .split('# Principles')[1]
          .split('\n# ')[0]
          .split('\n')
          .filter((line) => /^[A-Z_]+ — /.test(line));
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line).toMatch(/ If you /);
        }
      }
    );

    it.each(requests)(
      'WorkflowGenerationPrompts: Then the %s request ends by asking for the text alone',
      (_what, request) => {
        expect(request.trim().split('\n').at(-1)).toMatch(/^Output only /);
      }
    );

    it.each(requests)(
      'WorkflowGenerationPrompts: Then the %s request holds no square brackets for the model to copy',
      (_what, request) => {
        expect(request).not.toMatch(/\[[^\]\n]*\]/);
      }
    );

    it('WorkflowGenerationPrompts: Then a step is held to MAX_TEMPLATE_PROMPT_LENGTH', () => {
      expect(forMiddleStep).toContain(
        `at most ${MAX_TEMPLATE_PROMPT_LENGTH} characters`
      );
    });
  });
});
