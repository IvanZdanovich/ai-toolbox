/**
 * Default library.
 *
 * The templates and workflows a fresh install seeds are plain data that no
 * editor validates, so a starter that breaks a limit or names a field nothing
 * fills would only show up on a new user's first run. These cases hold the
 * starters to the rules the editors and the Template Builder state.
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_TEMPLATES } from '../../../chrome-extension/shared/library/default-templates.js';
import { DEFAULT_WORKFLOWS } from '../../../chrome-extension/shared/library/default-workflows.js';
import {
  findWorkflowProblems,
  normalizeStep,
} from '../../../chrome-extension/shared/library/workflow-schema.js';
import {
  extractVariables,
  findTemplateProblems,
} from '../../../chrome-extension/shared/helpers.js';
import { AGENT_TOOL_NAMES } from '../../../chrome-extension/shared/agent/agent-tools.js';
import {
  MAX_TEMPLATES,
  MAX_MENU_TEMPLATES,
} from '../../../chrome-extension/constraints/template.constraints.js';
import { TEMPLATE_EXAMPLES } from '../../evals/template-usage.examples.js';
import { WORKFLOW_EXAMPLES } from '../../evals/workflow-usage.examples.js';
import { MAX_WORKFLOWS } from '../../../chrome-extension/constraints/workflow.constraints.js';

const templateCases = DEFAULT_TEMPLATES.map((template) => [
  template.name,
  template,
]);
const workflowCases = DEFAULT_WORKFLOWS.map((workflow) => [
  workflow.name,
  workflow,
]);

const stepCases = DEFAULT_WORKFLOWS.flatMap((workflow) =>
  workflow.steps.map((step) => [`${workflow.name} › ${step.name}`, step])
);

describe('DefaultLibrary: Given the starter templates a fresh install seeds', () => {
  describe('DefaultLibrary: When the library is counted', () => {
    it('DefaultLibrary: Then it leaves room under MAX_TEMPLATES for the user’s own templates', () => {
      expect(DEFAULT_TEMPLATES.length).toBeGreaterThanOrEqual(
        MAX_MENU_TEMPLATES
      );
      expect(DEFAULT_TEMPLATES.length).toBeLessThan(MAX_TEMPLATES);
    });

    it('DefaultLibrary: Then no two starter templates share a name', () => {
      const names = DEFAULT_TEMPLATES.map(({ name }) => name.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
    });
  });

  describe('DefaultLibrary: When each template is checked as the editor would check it', () => {
    it.each(templateCases)(
      'DefaultLibrary: Then "%s" stays within the name, description, and prompt limits',
      (_name, template) => {
        expect(findTemplateProblems(template)).toEqual([]);
      }
    );

    it.each(templateCases)(
      'DefaultLibrary: Then "%s" has exactly one field for each variable in its prompt',
      (_name, template) => {
        const fields = template.inputs.map(({ name }) => name).sort();
        expect(fields).toEqual(extractVariables(template.prompt).sort());
      }
    );

    it.each(templateCases)(
      'DefaultLibrary: Then "%s" holds no square-bracket placeholder the model would copy',
      (_name, template) => {
        expect(template.prompt).not.toMatch(/\[[^\]\n]*\]/);
      }
    );

    it.each(templateCases)(
      'DefaultLibrary: Then every field of "%s" has a label and an example placeholder',
      (_name, template) => {
        for (const input of template.inputs) {
          expect(input.label.trim()).not.toBe('');
          expect(input.placeholder.trim()).not.toBe('');
        }
      }
    );
  });

  describe('DefaultLibrary: When the chat chooses a template by its description', () => {
    it.each(templateCases)(
      'DefaultLibrary: Then the description of "%s" opens with when to use it',
      (_name, template) => {
        expect(template.description).toMatch(/^Use when /);
      }
    );

    it.each(templateCases)(
      'DefaultLibrary: Then a "Not for" line in "%s" points to another starter template',
      (name, template) => {
        const pointer = template.description.match(
          /Not for [^;]+; use (.+)\.$/
        );
        const names = DEFAULT_TEMPLATES.map((other) => other.name);
        if (pointer) {
          expect(pointer[1]).not.toBe(name);
          expect(names).toContain(pointer[1]);
        } else {
          expect(template.description).not.toMatch(/; use /);
        }
      }
    );
  });

  describe('DefaultLibrary: When each prompt is read for its shape', () => {
    it.each(templateCases)(
      'DefaultLibrary: Then "%s" states a goal and how to lean when instructions conflict',
      (_name, template) => {
        expect(template.prompt).toMatch(/^Goal: .*\bWhen\b/m);
      }
    );

    it.each(templateCases)(
      'DefaultLibrary: Then "%s" asks for a check before the answer',
      (_name, template) => {
        expect(template.prompt).toMatch(/^Before you answer, check /m);
      }
    );
  });
});

describe('DefaultLibrary: Given the starter workflows a fresh install seeds', () => {
  describe('DefaultLibrary: When the workflows are counted', () => {
    it('DefaultLibrary: Then they leave room under MAX_WORKFLOWS for the user’s own workflows', () => {
      expect(DEFAULT_WORKFLOWS.length).toBeLessThan(MAX_WORKFLOWS);
    });
  });

  describe('DefaultLibrary: When each workflow is read for its shape', () => {
    it.each(workflowCases)(
      'DefaultLibrary: Then the description of workflow "%s" opens with when to use it',
      (_name, workflow) => {
        expect(workflow.description).toMatch(/^Use when /);
      }
    );

    it.each(stepCases)(
      'DefaultLibrary: Then step "%s" states a goal and how to lean when instructions conflict',
      (_name, step) => {
        expect(step.prompt).toMatch(/^Goal: .*\bWhen\b/m);
      }
    );

    it.each(stepCases)(
      'DefaultLibrary: Then step "%s" asks for a check before the answer',
      (_name, step) => {
        expect(step.prompt).toMatch(/^Before you answer, check /m);
      }
    );

    it.each(stepCases)(
      'DefaultLibrary: Then step "%s" is named with a verb first, so the run log reads as actions',
      (_name, step) => {
        expect(step.name).toMatch(
          /^(Gather|Write|Read|List|Rewrite|Check|Fill|Find) /
        );
      }
    );
  });

  describe('DefaultLibrary: When each workflow is normalized as seeding does', () => {
    it.each(workflowCases)(
      'DefaultLibrary: Then "%s" passes the workflow schema',
      (_name, workflow) => {
        const seeded = {
          ...workflow,
          steps: workflow.steps.map((step, index) =>
            normalizeStep(step, index)
          ),
        };
        expect(findWorkflowProblems(seeded)).toEqual([]);
      }
    );

    it.each(workflowCases)(
      'DefaultLibrary: Then every agent step of "%s" asks only for tools that exist',
      (_name, workflow) => {
        const asked = workflow.steps.flatMap(({ tools = [] }) => tools);
        expect(
          asked.filter((tool) => !AGENT_TOOL_NAMES.includes(tool))
        ).toEqual([]);
      }
    );

    it.each(workflowCases)(
      'DefaultLibrary: Then "%s" refers only to results of earlier steps',
      (_name, workflow) => {
        const seen = [];
        for (const step of workflow.steps) {
          const refs = extractVariables(step.prompt)
            .filter((name) => name.startsWith('steps.'))
            .map((name) => name.slice('steps.'.length));
          expect(refs.filter((key) => !seen.includes(key))).toEqual([]);
          seen.push(step.outputKey);
        }
      }
    );
  });
});

describe('DefaultLibrary: Given the usage examples that show what each starter is for', () => {
  const examples = [...TEMPLATE_EXAMPLES, ...WORKFLOW_EXAMPLES];
  const starters = [...DEFAULT_TEMPLATES, ...DEFAULT_WORKFLOWS];
  const exampleCases = examples.map((example) => [
    `${example.for}: ${example.title}`,
    example,
  ]);

  // What the user fills in to run a starter, required fields only.
  const fieldsOf = ({ inputs, steps }) =>
    inputs
      ? inputs.map(({ name, defaultValue }) => ({ name, defaultValue }))
      : [...new Set(steps.flatMap(({ prompt }) => extractVariables(prompt)))]
          .filter((name) => name !== 'previous' && !name.startsWith('steps.'))
          .map((name) => ({ name }));

  describe('DefaultLibrary: When the examples are counted', () => {
    it.each(starters.map(({ name }) => [name]))(
      'DefaultLibrary: Then "%s" has 2 or 3 of them',
      (name) => {
        const count = examples.filter((example) => example.for === name).length;
        expect(count).toBeGreaterThanOrEqual(2);
        expect(count).toBeLessThanOrEqual(3);
      }
    );
  });

  describe('DefaultLibrary: When an example is read', () => {
    it.each(exampleCases)(
      'DefaultLibrary: Then "%s" fills the starter’s fields and no others',
      (_name, example) => {
        const starter = starters.find(({ name }) => name === example.for);
        const fields = fieldsOf(starter);
        const given = Object.keys(example.inputs);
        const needed = fields.filter(({ defaultValue }) => !defaultValue);

        expect(given).toEqual(
          expect.arrayContaining(needed.map(({ name }) => name))
        );
        expect(fields.map(({ name }) => name)).toEqual(
          expect.arrayContaining(given)
        );
      }
    );

    it.each(exampleCases)(
      'DefaultLibrary: Then "%s" says who it is for, what a right answer means and what would be wrong',
      (_name, { audience, means, wrong }) => {
        expect(audience.trim()).not.toBe('');
        expect(means.length).toBeGreaterThan(0);
        expect(wrong.length).toBeGreaterThan(0);
      }
    );
  });
});
