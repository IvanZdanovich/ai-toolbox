/**
 * Filling in a template from what a chat said.
 */

import { describe, expect, it, vi } from 'vitest';

// Loaded with the module, and touching chrome.storage when it is; filling in
// a template uses none of it.
vi.mock('../../../chrome-extension/shared/storage/storage.js', () => ({
  default: { onChanged: vi.fn() },
}));

const { fillTemplate } =
  await import('../../../chrome-extension/shared/agent/chat-templates.js');

const template = {
  name: 'Reply',
  prompt: 'Answer {who} about {topic} in a {tone} tone',
  inputs: [
    { name: 'who', label: 'Recipient' },
    { name: 'topic', label: 'Topic' },
    { name: 'tone', label: 'Tone', defaultValue: 'friendly' },
  ],
};

describe('ChatTemplates: Given a template with variables', () => {
  describe('ChatTemplates: When the chat gives values for it', () => {
    it('ChatTemplates: Then they and the defaults fill it in', () => {
      const filled = fillTemplate(template, [
        { name: 'who', value: 'Ada' },
        { name: 'topic', value: 'the invoice' },
      ]);

      expect(filled.prompt).toBe(
        'Answer Ada about the invoice in a friendly tone'
      );
      expect(filled.missing).toEqual([]);
    });

    it('ChatTemplates: Then a value given overrides the default', () => {
      const filled = fillTemplate(template, {
        who: 'Ada',
        topic: 'x',
        tone: 'formal',
      });

      expect(filled.values.tone).toBe('formal');
    });

    it('ChatTemplates: Then an empty value counts as not given', () => {
      const filled = fillTemplate(template, [
        { name: 'who', value: '  ' },
        { name: 'topic', value: 'x' },
      ]);

      expect(filled.missing.map(({ name }) => name)).toEqual(['who']);
    });
  });

  describe('ChatTemplates: When the template lists no inputs', () => {
    it('ChatTemplates: Then its variables are read from the prompt', () => {
      const filled = fillTemplate({ prompt: 'Summarise {text}' }, []);

      expect(filled.missing).toEqual([{ name: 'text', label: 'text' }]);
    });
  });
});
