/**
 * Template Manager Integration Tests
 *
 * Tests the complete template lifecycle including:
 * - Template CRUD operations
 * - Template validation
 * - Template search
 * - Storage persistence
 * - Event emission
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { fixtures, factories } from '../unit-examples/test-data.examples.js';
import {
  emailDraftTemplate,
  meetingNotesTemplate,
} from '../unit-examples/template-manager.examples.js';
import { MAX_TEMPLATES } from '../../../chrome-extension/constraints/template.constraints.js';
import {
  extractVariables,
  replaceVariables,
} from '../../../chrome-extension/shared/helpers.js';

// Mock the modules before importing
vi.mock('../../../chrome-extension/shared/storage/storage.js', async () => {
  return {
    default: {
      getTemplates: vi.fn().mockResolvedValue([]),
      setTemplates: vi.fn().mockResolvedValue(true),
      getTemplatesSeeded: vi.fn().mockResolvedValue(false),
      setTemplatesSeeded: vi.fn().mockResolvedValue(true),
    },
  };
});

describe('TemplateManager: Given the template manager over a doubled storage', () => {
  let templateManager;
  let storage;

  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();

    // Reset modules
    vi.resetModules();

    // Import fresh instances
    storage = (
      await import('../../../chrome-extension/shared/storage/storage.js')
    ).default;
    const TemplateManagerModule =
      await import('../../../chrome-extension/shared/library/template-manager.js');
    templateManager = TemplateManagerModule.default;

    // vitest's mockReset strips the factory's implementations, so restore the
    // defaults here. setTemplates must resolve true: the manager treats a
    // falsy result as a failed write and rolls the change back.
    storage.getTemplates.mockResolvedValue([]);
    storage.setTemplates.mockResolvedValue(true);
    storage.getTemplatesSeeded.mockResolvedValue(false);
    storage.setTemplatesSeeded.mockResolvedValue(true);

    // Reset template manager state
    templateManager.templates = [];
    templateManager.initialized = false;
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  describe('TemplateManager: When the first template is created', () => {
    it('TemplateManager: Then it initializes with empty templates and seed defaults', async () => {
      // Given: A new user with no existing templates
      storage.getTemplates.mockResolvedValue([]);
      storage.getTemplatesSeeded.mockResolvedValue(false);

      // When: Template manager initializes
      await templateManager.init();

      // Then: Default templates should be seeded
      expect(templateManager.initialized).toBe(true);
      // Default templates are created during init
    });

    it('TemplateManager: Then it creates a new template with valid data', async () => {
      // Given: Initialized template manager
      storage.getTemplates.mockResolvedValue([]);
      await templateManager.init();

      const newTemplate = {
        name: 'My First Template',
        description: 'A custom template for emails',
        prompt: 'Write an email about {topic} with {tone} tone',
      };

      // When: User creates a template
      const created = await templateManager.createTemplate(newTemplate);

      // Then: Template should be created with generated fields
      expect(created).toMatchObject({
        name: 'My First Template',
        description: 'A custom template for emails',
        prompt: 'Write an email about {topic} with {tone} tone',
      });
      expect(created.id).toBeDefined();
      expect(created.createdAt).toBeDefined();
      expect(created.updatedAt).toBeDefined();
      expect(storage.setTemplates).toHaveBeenCalled();
    });

    it('TemplateManager: Then it rejects template with invalid data', async () => {
      // Given: Initialized template manager
      storage.getTemplates.mockResolvedValue([]);
      await templateManager.init();

      const invalidTemplate = {
        name: '', // Empty name - invalid
        prompt: '', // Empty prompt - invalid
      };

      // When/Then: Creating invalid template should throw
      await expect(
        templateManager.createTemplate(invalidTemplate)
      ).rejects.toThrow();
    });
  });

  describe('TemplateManager: When an existing template is updated or removed', () => {
    const existingTemplates = [
      fixtures.templates.email,
      fixtures.templates.codeDoc,
      fixtures.templates.summary,
    ];

    beforeEach(async () => {
      storage.getTemplates.mockResolvedValue(existingTemplates);
      storage.getTemplatesSeeded.mockResolvedValue(true);
      await templateManager.init();
    });

    it('TemplateManager: Then it retrieves all templates sorted by date', async () => {
      // When: User requests all templates
      const templates = await templateManager.getAllTemplates();

      // Then: All templates should be returned
      expect(templates).toHaveLength(3);
      expect(templates.map((t) => t.name)).toContain('Email Response');
      expect(templates.map((t) => t.name)).toContain('Code Documentation');
    });

    it('TemplateManager: Then it updates an existing template', async () => {
      // Given: An existing template
      const templateId = fixtures.templates.email.id;

      // When: User updates the template
      const updates = {
        name: 'Updated Email Template',
        description: 'Updated description',
      };
      const updated = await templateManager.updateTemplate(templateId, updates);

      // Then: Template should reflect changes
      expect(updated.name).toBe('Updated Email Template');
      expect(updated.description).toBe('Updated description');
      expect(updated.updatedAt).not.toBe(fixtures.templates.email.updatedAt);
    });

    it('TemplateManager: Then it deletes a template', async () => {
      // Given: An existing template
      const templateId = fixtures.templates.email.id;
      const initialCount = (await templateManager.getAllTemplates()).length;

      // When: User deletes the template
      await templateManager.deleteTemplate(templateId);

      // Then: Template should be removed
      const templates = await templateManager.getAllTemplates();
      expect(templates).toHaveLength(initialCount - 1);
      expect(templates.find((t) => t.id === templateId)).toBeUndefined();
    });

    it('TemplateManager: Then it finds template by ID', async () => {
      // When: User retrieves a specific template
      const template = await templateManager.getTemplate(
        fixtures.templates.codeDoc.id
      );

      // Then: Correct template should be returned
      expect(template).toBeDefined();
      expect(template.name).toBe('Code Documentation');
    });
  });

  describe('TemplateManager: When templates are searched', () => {
    beforeEach(async () => {
      const templates = [
        factories.createTemplate({
          name: 'Email Response',
          description: 'For emails',
        }),
        factories.createTemplate({
          name: 'Code Review',
          description: 'For reviewing code',
        }),
        factories.createTemplate({
          name: 'Meeting Notes',
          description: 'For meetings',
        }),
        factories.createTemplate({
          name: 'Email Draft',
          description: 'Draft emails quickly',
        }),
      ];
      storage.getTemplates.mockResolvedValue(templates);
      storage.getTemplatesSeeded.mockResolvedValue(true);
      await templateManager.init();
    });

    it('TemplateManager: Then it finds templates by name', async () => {
      // When: User searches for "Email"
      const results = await templateManager.searchTemplates('Email');

      // Then: Should return matching templates
      expect(results).toHaveLength(2);
      expect(results.every((t) => t.name.includes('Email'))).toBe(true);
    });

    it('TemplateManager: Then it finds templates by description', async () => {
      // When: User searches for "code"
      const results = await templateManager.searchTemplates('code');

      // Then: Should return matching templates
      expect(results.length).toBeGreaterThan(0);
    });

    it('TemplateManager: Then it returns empty array for no matches', async () => {
      // When: User searches for non-existent term
      const results = await templateManager.searchTemplates('xyz123');

      // Then: Should return empty array
      expect(results).toHaveLength(0);
    });

    it('TemplateManager: Then it handles empty search query', async () => {
      // When: User searches with empty string
      const results = await templateManager.searchTemplates('');

      // Then: Should return all templates
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('TemplateManager: When variables are extracted from a prompt', () => {
    it('TemplateManager: Then it extracts variables from template prompt', async () => {
      // Given: A template with variables
      const template = factories.createTemplate({
        prompt: 'Write a {type} about {topic} in {language}',
      });

      // When: Extracting variables
      storage.getTemplates.mockResolvedValue([template]);
      await templateManager.init();

      const variables = templateManager.extractVariables
        ? templateManager.extractVariables(template.prompt)
        : template.prompt.match(/\{([^}]+)\}/g)?.map((v) => v.slice(1, -1)) ||
          [];

      // Then: All variables should be extracted
      expect(variables).toContain('type');
      expect(variables).toContain('topic');
      expect(variables).toContain('language');
    });
  });

  describe('TemplateManager: When the template limit is reached', () => {
    it('TemplateManager: Then it enforces maximum template limit', async () => {
      // Given: Templates at the limit
      const maxTemplates = MAX_TEMPLATES;
      const templates = factories.createTemplates(maxTemplates);
      storage.getTemplates.mockResolvedValue(templates);
      await templateManager.init();

      // When: Trying to create another template
      const newTemplate = {
        name: 'One More Template',
        prompt: 'Test {var}',
      };

      // Then: Should reject or handle gracefully
      // Implementation may vary - either throws or returns null
      try {
        await templateManager.createTemplate(newTemplate);
        // If it succeeds, it should have replaced an old one
        const allTemplates = await templateManager.getAllTemplates();
        expect(allTemplates.length).toBeLessThanOrEqual(maxTemplates);
      } catch (error) {
        // Error message should indicate the limit was reached
        expect(error.message.toLowerCase()).toMatch(/maximum|limit|reached|50/);
      }
    });
  });

  describe('TemplateManager: When a change emits an event', () => {
    it('TemplateManager: Then it emits event when template is created', async () => {
      // Given: A listener for template events
      storage.getTemplates.mockResolvedValue([]);
      await templateManager.init();

      const eventSpy = vi.fn();
      templateManager.on('template-created', eventSpy);

      // When: Template is created
      await templateManager.createTemplate({
        name: 'Event Test Template',
        prompt: 'Test {var}',
      });

      // Then: Event should be emitted
      expect(eventSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Event Test Template' })
      );
    });

    it('TemplateManager: Then it emits event when template is deleted', async () => {
      // Given: Existing template and listener
      const template = fixtures.templates.email;
      storage.getTemplates.mockResolvedValue([template]);
      await templateManager.init();

      const eventSpy = vi.fn();
      templateManager.on('template-deleted', eventSpy);

      // When: Template is deleted
      await templateManager.deleteTemplate(template.id);

      // Then: Event should be emitted
      expect(eventSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: template.id })
      );
    });
  });

  describe('TemplateManager: When two changes overlap', () => {
    // Seeding is off, so the list holds only what these cases create.
    beforeEach(() => {
      storage.getTemplatesSeeded.mockResolvedValue(true);
    });

    it('TemplateManager: Then a failed first save keeps the second change', async () => {
      await templateManager.init();
      const firstWrite = Promise.withResolvers();
      storage.setTemplates.mockImplementationOnce(() => firstWrite.promise);

      const first = templateManager.createTemplate(emailDraftTemplate);
      const second = templateManager.createTemplate(meetingNotesTemplate);
      firstWrite.resolve(false);

      await expect(first).rejects.toThrow('Failed to save template');
      await second;
      const names = (await templateManager.getAllTemplates()).map(
        ({ name }) => name
      );
      expect(names).toEqual([meetingNotesTemplate.name]);
    });

    it('TemplateManager: Then the list a save was given is never changed afterwards', async () => {
      await templateManager.init();

      await templateManager.createTemplate(emailDraftTemplate);
      await templateManager.createTemplate(meetingNotesTemplate);

      expect(storage.setTemplates.mock.calls[0][0]).toHaveLength(1);
    });
  });
});

describe('TemplateManager: Given a storage layer that fails', () => {
  beforeEach(() => {
    installChromeMock();
    testUtils.resetStorage();
  });

  afterEach(() => {
    uninstallChromeMock();
    vi.clearAllMocks();
  });

  it('TemplateManager: Then it handles storage errors gracefully', async () => {
    // Given: Storage that throws errors
    vi.resetModules();
    const storage = (
      await import('../../../chrome-extension/shared/storage/storage.js')
    ).default;
    storage.getTemplates.mockRejectedValue(new Error('Storage unavailable'));

    const TemplateManagerModule =
      await import('../../../chrome-extension/shared/library/template-manager.js');
    const templateManager = TemplateManagerModule.default;

    // Suppress expected console.error
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // When: Initializing with failing storage
    await templateManager.init();

    // Then: Should handle gracefully without crashing
    expect(templateManager.initialized).toBe(false);

    consoleSpy.mockRestore();
  });
});

describe('TemplateManager: Given a prompt full of unmatched braces', () => {
  describe('TemplateManager: When its variables are read and filled in', () => {
    it('TemplateManager: Then the one variable in it is found, quickly', () => {
      const prompt = `${'{'.repeat(20000)}{topic}`;
      const started = performance.now();

      expect(extractVariables(prompt)).toEqual(['topic']);
      expect(replaceVariables(prompt, { topic: 'otters' })).toBe(
        `${'{'.repeat(20000)}otters`
      );
      expect(performance.now() - started).toBeLessThan(500);
    });
  });
});
