/**
 * Default library.
 *
 * The templates and workflows a fresh install seeds are plain data that no
 * editor validates, so a starter that breaks a limit or names a field nothing
 * fills would only show up on a new user's first run. These cases hold the
 * starters to the rules the editors and the Template Builder state.
 */

import { describe, it, expect } from 'vitest';
import { DEFAULT_TEMPLATES } from '../../chrome-extension/shared/library/default-templates.js';
import { DEFAULT_WORKFLOWS } from '../../chrome-extension/shared/library/default-workflows.js';
import {
  findWorkflowProblems,
  normalizeStep,
} from '../../chrome-extension/shared/library/workflow-schema.js';
import {
  extractVariables,
  findTemplateProblems,
} from '../../chrome-extension/shared/helpers.js';
import { AGENT_TOOL_NAMES } from '../../chrome-extension/shared/agent/agent-tools.js';
import {
  MAX_TEMPLATES,
  MAX_MENU_TEMPLATES,
} from '../../chrome-extension/constraints/template.constraints.js';
import { MAX_WORKFLOWS } from '../../chrome-extension/constraints/workflow.constraints.js';

const templateCases = DEFAULT_TEMPLATES.map((template) => [
  template.name,
  template,
]);
const workflowCases = DEFAULT_WORKFLOWS.map((workflow) => [
  workflow.name,
  workflow,
]);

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
});

describe('DefaultLibrary: Given the starter workflows a fresh install seeds', () => {
  describe('DefaultLibrary: When the workflows are counted', () => {
    it('DefaultLibrary: Then they leave room under MAX_WORKFLOWS for the user’s own workflows', () => {
      expect(DEFAULT_WORKFLOWS.length).toBeLessThan(MAX_WORKFLOWS);
    });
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
