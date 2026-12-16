/**
 * Generation prompts.
 *
 * What the template editor's Generate buttons send to the model. What the user
 * has typed is a draft the model develops, starting from the intent behind
 * the template. The requests follow this repo's guidance format: steps that
 * say when they are done, and principles that carry their reason.
 */

import { describe, it, expect } from 'vitest';
import {
  descriptionPrompt,
  promptPrompt,
} from '../../../chrome-extension/shared/library/generation-prompts.js';
import {
  MAX_TEMPLATE_DESCRIPTION_LENGTH,
  MAX_TEMPLATE_PROMPT_LENGTH,
} from '../../../chrome-extension/constraints/template.constraints.js';
import {
  largeLibrary,
  neighbouringTemplates,
  replyTemplateBeingWritten,
  templateWithOnlyAName,
} from '../unit-examples/generation-prompts.examples.js';

const withNeighbours = descriptionPrompt({
  ...replyTemplateBeingWritten,
  others: [replyTemplateBeingWritten, ...neighbouringTemplates],
});
const descriptionFromNameOnly = descriptionPrompt(templateWithOnlyAName);
const forPrompt = promptPrompt(replyTemplateBeingWritten);
const forPromptFromNameOnly = promptPrompt(templateWithOnlyAName);

const requests = [
  ['description', withNeighbours],
  ['prompt', forPrompt],
];

// The entries of a request: a tag line and the lines under it.
function entries(request) {
  return request
    .split('\n\n')
    .flatMap((block) => block.split('\n'))
    .filter((line) => /^[A-Z_]+ — /.test(line));
}

describe('GenerationPrompts: Given a template being written in the editor', () => {
  describe('GenerationPrompts: When its description is generated', () => {
    it('GenerationPrompts: Then it hands over the description and prompt drafts to develop', () => {
      expect(withNeighbours).toContain(
        `Description draft:\n${replyTemplateBeingWritten.description}`
      );
      expect(withNeighbours).toContain(
        `Prompt draft:\n${replyTemplateBeingWritten.prompt}`
      );
    });

    it('GenerationPrompts: Then a field left empty is named as having no draft yet', () => {
      expect(descriptionFromNameOnly).toContain('Description draft: none yet');
    });

    it('GenerationPrompts: Then it asks for a "Use when" line within MAX_TEMPLATE_DESCRIPTION_LENGTH', () => {
      expect(withNeighbours).toContain('"Use when <situation and input>');
      expect(withNeighbours).toContain(
        `at most ${MAX_TEMPLATE_DESCRIPTION_LENGTH} characters`
      );
    });

    it('GenerationPrompts: Then it lists the other templates the description may point to', () => {
      for (const { name } of neighbouringTemplates) {
        expect(withNeighbours).toContain(`"${name}"`);
      }
    });

    it('GenerationPrompts: Then it does not list the template as its own neighbour', () => {
      const listed = withNeighbours
        .split("The user's other templates:")[1]
        .split('# Intent')[0];
      expect(listed).not.toContain(`"${replyTemplateBeingWritten.name}"`);
    });

    it('GenerationPrompts: Then with no other templates it asks for no neighbour list', () => {
      expect(descriptionFromNameOnly).not.toContain(
        "The user's other templates:"
      );
    });

    it('GenerationPrompts: Then a large library is not listed in full', () => {
      const prompt = descriptionPrompt({
        ...templateWithOnlyAName,
        others: largeLibrary,
      });
      expect(prompt).toContain(`"${largeLibrary[0].name}"`);
      expect(prompt).not.toContain(`"${largeLibrary.at(-1).name}"`);
    });
  });

  describe('GenerationPrompts: When its prompt is generated', () => {
    it('GenerationPrompts: Then it hands over the prompt draft to develop', () => {
      expect(forPrompt).toContain(
        `Prompt draft:\n${replyTemplateBeingWritten.prompt}`
      );
    });

    it('GenerationPrompts: Then it names the variables the user set up, to be kept', () => {
      expect(forPrompt).toContain(
        'Variables the user already set up: {complaint}'
      );
    });

    it('GenerationPrompts: Then with no draft it names no variables to keep', () => {
      expect(forPromptFromNameOnly).toContain('Prompt draft: none yet');
      expect(forPromptFromNameOnly).not.toContain('Variables the user');
    });

    it('GenerationPrompts: Then it asks for each rule of the new prompt to carry an "If you" reason', () => {
      expect(forPrompt).toContain(
        '<A rule>. If you <wrong move>, <what the user would see>.'
      );
    });

    it('GenerationPrompts: Then it holds the prompt to MAX_TEMPLATE_PROMPT_LENGTH', () => {
      expect(forPrompt).toContain(
        `at most ${MAX_TEMPLATE_PROMPT_LENGTH} characters`
      );
    });
  });

  describe('GenerationPrompts: When either request is read as guidance', () => {
    it.each(requests)(
      'GenerationPrompts: Then the %s request settles the intent before anything else is written',
      (_what, request) => {
        const steps = request.split('# Steps')[1];
        expect(steps.trim()).toMatch(/^INTENT — /);
      }
    );

    it.each(requests)(
      'GenerationPrompts: Then every step of the %s request says when it is done',
      (_what, request) => {
        const steps = request.split('# Steps')[1].split('# Principles')[0];
        const blocks = steps.trim().split('\n\n');
        for (const block of blocks) {
          expect(block.split('\n')[1]).toMatch(/^Done when /);
        }
      }
    );

    it.each(requests)(
      'GenerationPrompts: Then every principle of the %s request gives its reason as "If you…"',
      (_what, request) => {
        const principles = request.split('# Principles')[1].split('\n# ')[0];
        const tagged = entries(principles);
        expect(tagged.length).toBeGreaterThan(0);
        for (const line of tagged) {
          expect(line).toMatch(/ If you /);
        }
      }
    );

    it.each(requests)(
      'GenerationPrompts: Then the %s request keeps the user’s meaning when drafts and principles conflict',
      (_what, request) => {
        expect(request).toContain(
          "When the drafts and these principles conflict, keep the user's meaning."
        );
      }
    );

    it.each(requests)(
      'GenerationPrompts: Then the %s request ends by asking for the text alone',
      (_what, request) => {
        expect(request.trim().split('\n').at(-1)).toMatch(/^Output only /);
      }
    );

    it.each(requests)(
      'GenerationPrompts: Then the %s request holds no square brackets for the model to copy',
      (_what, request) => {
        expect(request).not.toMatch(/\[[^\]\n]*\]/);
      }
    );
  });
});
