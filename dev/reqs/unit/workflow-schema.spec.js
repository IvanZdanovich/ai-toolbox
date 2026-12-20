/**
 * Workflow schema.
 *
 * What a run has to ask the user for. Validation is covered through the
 * manager that applies it, in workflow-manager.spec.js.
 */

import { describe, it, expect } from 'vitest';
import {
  describeWorkflowInputs,
  extractWorkflowVariables,
  normalizeStep,
  validateWorkflow,
} from '../../../chrome-extension/shared/library/workflow-schema.js';

describe('WorkflowSchema: Given a workflow about to be run', () => {
  describe('WorkflowSchema: When its prompts refer to inputs', () => {
    it('WorkflowSchema: Then it treats plain placeholders as run inputs', () => {
      const variables = extractWorkflowVariables({
        steps: [
          { prompt: 'Research {topic} for {audience}' },
          { prompt: 'Rewrite {steps.findings} for {audience}' },
        ],
      });

      expect(variables).toEqual(['topic', 'audience']);
    });

    it('WorkflowSchema: Then it does not treat step references as inputs', () => {
      const variables = extractWorkflowVariables({
        steps: [{ prompt: 'Polish {previous} using {steps.critique}' }],
      });

      expect(variables).toEqual([]);
    });
  });

  describe('WorkflowSchema: When an input has only its variable name to go on', () => {
    it('WorkflowSchema: Then it labels the field from the name in sentence case', () => {
      const [input] = describeWorkflowInputs({
        steps: [{ prompt: 'Summarise the page. {what_to_look_for}' }],
      });

      expect(input.label).toBe('What to look for');
    });
  });

  describe('WorkflowSchema: When a step runs a saved template', () => {
    const template = {
      id: 't1',
      prompt: 'Translate {text} into {language}, after {previous}',
      inputs: [
        { name: 'text', label: 'Text', placeholder: 'Paste it' },
        { name: 'language', label: 'Target', defaultValue: 'Spanish' },
        { name: 'previous', label: 'Previous' },
      ],
    };
    const workflow = {
      steps: [
        { type: 'prompt', prompt: 'Summarize {text}' },
        { type: 'template', templateId: 't1', prompt: '' },
      ],
    };

    it('WorkflowSchema: Then it asks for the template’s inputs too, each once', () => {
      const names = describeWorkflowInputs(workflow, [template]).map(
        ({ name }) => name
      );

      expect(names).toEqual(['text', 'language']);
    });

    it('WorkflowSchema: Then it keeps the label and default the template gives them', () => {
      const [text, language] = describeWorkflowInputs(workflow, [template]);

      expect(text).toMatchObject({ label: 'Text', placeholder: 'Paste it' });
      expect(language).toMatchObject({
        label: 'Target',
        placeholder: 'Enter language...',
        defaultValue: 'Spanish',
      });
    });

    it('WorkflowSchema: Then a deleted template adds nothing to ask for', () => {
      expect(describeWorkflowInputs(workflow, [])).toHaveLength(1);
    });

    it('WorkflowSchema: Then a field filled from an earlier result is not asked for', () => {
      const filled = {
        steps: [
          workflow.steps[0],
          { ...workflow.steps[1], fill: { text: 'steps.step_1' } },
        ],
      };

      const names = describeWorkflowInputs(filled, [template]).map(
        ({ name }) => name
      );

      expect(names).toEqual(['text', 'language']);
      expect(
        describeWorkflowInputs({ steps: [filled.steps[1]] }, [template]).map(
          ({ name }) => name
        )
      ).toEqual(['language']);
    });

    it('WorkflowSchema: Then saving keeps what fills a field and drops what is not a result', () => {
      const saved = normalizeStep(
        {
          type: 'template',
          templateId: 't1',
          fill: {
            text: 'steps.step_1',
            language: 'anything',
            'a b': 'steps.x',
          },
        },
        1
      );

      expect(saved.fill).toEqual({ text: 'steps.step_1' });
    });

    it('WorkflowSchema: Then a field filled from a step that is not before it is a problem', () => {
      const problems = validateWorkflow({
        name: 'Flow',
        steps: [
          {
            type: 'template',
            templateId: 't1',
            outputKey: 'first',
            fill: { text: 'steps.later' },
          },
          { type: 'prompt', prompt: 'x', outputKey: 'later' },
        ],
      });

      expect(problems).toContain(
        "Step 1: fill “text” from an earlier step's result, or have it asked for"
      );
    });
  });
});

describe('WorkflowSchema: Given an agent step that uses the browser tab', () => {
  const step = (fields) =>
    normalizeStep(
      { type: 'agent', prompt: 'Look', tools: ['browser'], ...fields },
      0
    );

  describe('WorkflowSchema: When it is saved without a choice', () => {
    it('WorkflowSchema: Then it browses signed out, the default', () => {
      expect(step({}).browserSignedIn).toBeUndefined();
    });
  });

  describe('WorkflowSchema: When it is saved to browse signed in', () => {
    it('WorkflowSchema: Then the choice is kept', () => {
      expect(step({ browserSignedIn: true }).browserSignedIn).toBe(true);
    });

    it('WorkflowSchema: Then it is dropped once the step no longer uses the tab', () => {
      expect(
        step({ tools: ['fetch_url'], browserSignedIn: true }).browserSignedIn
      ).toBeUndefined();
    });

    it('WorkflowSchema: Then anything but true counts as signed out', () => {
      expect(step({ browserSignedIn: 'yes' }).browserSignedIn).toBeUndefined();
    });
  });
});
