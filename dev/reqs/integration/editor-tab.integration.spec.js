/**
 * Editor tab — integration.
 *
 * Primary module: chrome-extension/shared/components/editor-tab/index.js — the
 * directory module the side panel mounts for every edit, run and chat pane.
 * Its contract is with the managers behind it: template-manager and
 * workflow-manager (what it loads and what a run needs), agent-runtime and
 * ai-service (how a run is driven and what comes back), history-manager (what
 * a finished run leaves behind). All of them stay real; only the platform edge
 * is doubled — chrome.* from the mock, and `fetch` for the provider endpoint.
 *
 * A real provider is configured rather than the demo one: the demo provider
 * sleeps for a random interval and picks a random reply, which is exactly
 * what a spec must not depend on.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { installChromeModel } from '../support/chrome-model.mock.js';
import { MAX_TEMPLATE_USES_PER_REPLY } from '../../../chrome-extension/constraints/agent.constraints.js';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
  testUtils,
} from '../support/chrome-api.mock.js';
import { STORAGE_KEYS } from '../../../chrome-extension/constraints/storage.constraints.js';
import { MAX_TEMPLATE_PROMPT_LENGTH } from '../../../chrome-extension/constraints/template.constraints.js';

const EDITOR_TAB =
  '../../../chrome-extension/shared/components/editor-tab/index.js';
const TEMPLATE_MANAGER =
  '../../../chrome-extension/shared/library/template-manager.js';
const WORKFLOW_MANAGER =
  '../../../chrome-extension/shared/library/workflow-manager.js';
const HISTORY_MANAGER = '../../../chrome-extension/shared/history-manager.js';
const TEXT_EDITING =
  '../../../chrome-extension/shared/components/text-editing.js';
const AI_SERVICE = '../../../chrome-extension/shared/ai/ai-service.js';

let chatReplies;
let chatRequests;
let modules;

function modelSays(content) {
  return { choices: [{ message: { content } }] };
}

// The accessible name of a field, however it was given one: a <label for> or
// an aria-label both satisfy the requirement, so the spec asks for the name
// rather than for one particular attribute.
function accessibleName(field) {
  const labelled = field.id
    ? field.ownerDocument.querySelector(`label[for="${field.id}"]`)
    : null;
  return (labelled?.textContent ?? field.getAttribute('aria-label'))?.trim();
}

function installFetchDouble() {
  globalThis.fetch = vi.fn(async (url, init) => {
    chatRequests.push(JSON.parse(init.body));
    const reply = chatReplies.shift();
    if (!reply) {
      return {
        ok: false,
        status: 500,
        statusText: 'Server Error',
        json: async () => ({ error: { message: 'No reply queued' } }),
      };
    }
    // A string is what the model says; an object is a whole reply, such as
    // one calling a tool.
    const data = typeof reply === 'string' ? modelSays(reply) : reply;
    return { ok: true, status: 200, json: async () => data };
  });
  return globalThis.fetch;
}

// As a provider that takes forever: pending until the request is cancelled.
function neverAnswer() {
  globalThis.fetch = vi.fn(
    (url, { signal }) =>
      new Promise((resolve, reject) => {
        // As fetch does, one cancelled before it was sent fails at once.
        if (signal.aborted) {
          reject(signal.reason);
        }
        signal.addEventListener('abort', () => reject(signal.reason));
      })
  );
}

// The toast singleton grabs #toastContainer when it is first imported, so the
// page's container has to exist before the module graph is loaded.
async function loadModules() {
  document.body.innerHTML = '<div id="toastContainer"></div>';
  vi.resetModules();
  const [
    EditorTab,
    templateManager,
    workflowManager,
    historyManager,
    aiService,
    textEditing,
  ] = await Promise.all([
    import(EDITOR_TAB).then((m) => m.default),
    import(TEMPLATE_MANAGER).then((m) => m.default),
    import(WORKFLOW_MANAGER).then((m) => m.default),
    import(HISTORY_MANAGER).then((m) => m.default),
    import(AI_SERVICE).then((m) => m.default),
    import(TEXT_EDITING),
  ]);
  await aiService.init();
  modules = {
    EditorTab,
    templateManager,
    workflowManager,
    historyManager,
    aiService,
    textEditing,
  };
  return modules;
}

async function openTab(options) {
  const tab = new modules.EditorTab(options);
  document.body.appendChild(tab.render());
  await vi.waitFor(() => {
    expect(tab.title).not.toBe('Loading…');
  });
  return tab;
}

function fill(tab, name, value) {
  tab.q(`[name="${name}"]`).value = value;
}

function submit(tab, role) {
  tab
    .q(`[data-role="${role}"]`)
    .dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

const promptStep = (overrides = {}) => ({
  name: 'Draft',
  type: 'prompt',
  outputKey: 'draft',
  prompt: 'Write about {topic}',
  ...overrides,
});

describe('EditorTab: Given the editor tab against the real managers behind it', () => {
  beforeEach(async () => {
    installChromeMock();
    testUtils.resetStorage();
    testUtils.setStorageState({
      [STORAGE_KEYS.SETTINGS]: {
        provider: 'openai',
      },
      [STORAGE_KEYS.TEMPLATES_SEEDED]: true,
      [STORAGE_KEYS.WORKFLOWS_SEEDED]: true,
    });
    testUtils.addStorageState(
      { [STORAGE_KEYS.API_KEYS]: { openai: 'sk-test' } },
      'local'
    );
    chatReplies = [];
    chatRequests = [];
    installFetchDouble();
    await loadModules();
  });

  afterEach(() => {
    uninstallChromeMock();
    document.body.innerHTML = '';
    delete globalThis.fetch;
    vi.restoreAllMocks();
  });

  describe('EditorTab: When a template is run', () => {
    async function openTemplateRun(overrides = {}, tabOptions = {}) {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello to {name}',
        ...overrides,
      });
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
        ...tabOptions,
      });
      return { template, tab };
    }

    it('EditorTab: Then it offers one field per variable the saved template declares', async () => {
      const { tab } = await openTemplateRun({
        prompt: 'Say {greeting} to {name}',
      });

      const names = [...tab.qa('[data-role="execute-inputs"] textarea')].map(
        (field) => field.name
      );
      expect(names).toEqual(['greeting', 'name']);
    });

    it('EditorTab: Then it gives every field an accessible name, not just a placeholder', async () => {
      const { tab } = await openTemplateRun();

      const field = tab.q('[data-role="execute-inputs"] textarea');
      expect(accessibleName(field)).toBe('Name');
    });

    it('EditorTab: Then it says so when the template it was opened for is gone', async () => {
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: 'deleted',
      });

      expect(tab.title).toBe('Template not found');
    });

    it('EditorTab: Then it starts from the values it was opened with', async () => {
      const { tab } = await openTemplateRun(
        {},
        { prefillInputs: { name: 'Ada' } }
      );

      expect(tab.q('[name="name"]').value).toBe('Ada');
    });

    it('EditorTab: Then it shows the provider’s answer as the result', async () => {
      const { tab } = await openTemplateRun();
      chatReplies.push('Hello Ada');
      fill(tab, 'name', 'Ada');

      submit(tab, 'execute-form');

      await vi.waitFor(() => {
        expect(
          tab.q('[data-role="execute-result"]').classList.contains('hidden')
        ).toBe(false);
      });
      expect(tab.q('[data-role="result-content"]').textContent).toBe(
        'Hello Ada'
      );
    });

    it('EditorTab: Then it sends the template prompt with the filled-in values', async () => {
      const { tab } = await openTemplateRun();
      chatReplies.push('Hello Ada');
      fill(tab, 'name', 'Ada');

      submit(tab, 'execute-form');

      await vi.waitFor(() => {
        expect(chatRequests).toHaveLength(1);
      });
      expect(chatRequests[0].messages.at(-1).content).toBe('Say hello to Ada');
    });

    it('EditorTab: Then it records the finished run in history', async () => {
      const { template, tab } = await openTemplateRun();
      chatReplies.push('Hello Ada');
      fill(tab, 'name', 'Ada');

      submit(tab, 'execute-form');

      await vi.waitFor(async () => {
        const history = await modules.historyManager.getAllHistory();
        expect(history).toHaveLength(1);
        expect(history[0]).toMatchObject({
          templateId: template.id,
          templateName: 'Greeter',
          status: 'completed',
          result: 'Hello Ada',
        });
      });
    });

    it('EditorTab: Then it shows the provider’s error and records the run as failed', async () => {
      const { tab } = await openTemplateRun();
      fill(tab, 'name', 'Ada'); // nothing queued: the endpoint answers 500

      submit(tab, 'execute-form');

      await vi.waitFor(() => {
        expect(
          tab.q('[data-role="execute-error"]').classList.contains('hidden')
        ).toBe(false);
      });
      expect(tab.q('.error-message').textContent).toMatch(/No reply queued/);
      const history = await modules.historyManager.getAllHistory();
      expect(history[0].status).toBe('failed');
    });

    it('EditorTab: Then it re-enables the run button once a run ends', async () => {
      const { tab } = await openTemplateRun();
      chatReplies.push('Hello Ada');

      submit(tab, 'execute-form');

      await vi.waitFor(() => {
        expect(tab.q('[data-role="execute-run-btn"]').disabled).toBe(false);
      });
      expect(tab.q('[data-role="execute-run-btn"]').textContent).toBe(
        'Run Template'
      );
    });

    it('EditorTab: Then it renders a template’s input label as text rather than markup', async () => {
      const { tab } = await openTemplateRun({
        name: 'Nasty',
        prompt: 'Do {thing}',
        inputs: [{ name: 'thing', label: '<img src=x onerror=alert(1)>' }],
      });

      expect(tab.q('[data-role="execute-inputs"] img')).toBeNull();
    });
  });

  describe('EditorTab: When a result is followed up', () => {
    it('EditorTab: Then it opens a thread seeded with the run once it completes', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello to {name}',
      });
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
      });
      chatReplies.push('Hello Ada');
      fill(tab, 'name', 'Ada');

      submit(tab, 'execute-form');

      await vi.waitFor(() => {
        expect(
          tab.q('[data-role="chat-section"]').classList.contains('hidden')
        ).toBe(false);
      });
      expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
        'Hello Ada'
      );
    });

    it('EditorTab: Then the run’s History entry keeps the conversation as it goes on', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello to {name}',
      });
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
      });
      chatReplies.push('Hello Ada', 'Hi Ada');
      fill(tab, 'name', 'Ada');
      submit(tab, 'execute-form');
      await vi.waitFor(() =>
        expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
          'Hello Ada'
        )
      );

      tab.q('[data-role="chat-input"]').value = 'Shorter';
      submit(tab, 'chat-form');

      await vi.waitFor(async () => {
        const [entry] = await modules.historyManager.getAllHistory();
        expect(entry.messages.map(({ content }) => content).slice(-2)).toEqual([
          'Shorter',
          'Hi Ada',
        ]);
      });
    });

    it('EditorTab: Then a run reopened from its History entry shows its result and conversation', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello to {name}',
      });
      const run = await modules.historyManager.addHistoryEntry(
        template.id,
        template.name,
        { name: 'Ada' },
        'Hello Ada'
      );
      await modules.historyManager.saveConversation(run.id, [
        { role: 'user', content: 'Say hello to Ada' },
        { role: 'assistant', content: 'Hello Ada' },
      ]);

      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
        entryId: run.id,
      });

      await vi.waitFor(() => expect(tab.qa('.chat-message')).toHaveLength(2));
      expect(tab.q('[data-role="result-content"]').textContent).toBe(
        'Hello Ada'
      );
      expect(tab.restorable()).toMatchObject({ entryId: run.id });
    });

    it('EditorTab: Then a run recorded before conversations were kept can still be carried on', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello to {name}',
      });
      const run = await modules.historyManager.addHistoryEntry(
        template.id,
        template.name,
        { name: 'Ada' },
        'Hello Ada'
      );

      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
        entryId: run.id,
      });

      await vi.waitFor(() =>
        expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
          'Hello Ada'
        )
      );
      expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
        'name: Ada'
      );
    });

    it('EditorTab: Then it sends the whole thread, so a follow-up keeps the run’s context', async () => {
      const tab = await openTab({ type: 'chat' });
      chatReplies.push('Hi there', 'Still here');
      tab.q('[data-role="chat-input"]').value = 'Hello';

      submit(tab, 'chat-form');
      await vi.waitFor(() => {
        expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
          'Hi there'
        );
      });
      tab.q('[data-role="chat-input"]').value = 'And again';
      submit(tab, 'chat-form');

      await vi.waitFor(() => {
        expect(chatRequests).toHaveLength(2);
      });
      expect(
        chatRequests[1].messages
          .filter(({ role }) => role !== 'system')
          .map((m) => m.content)
      ).toEqual(['Hello', 'Hi there', 'And again']);
    });

    it('EditorTab: Then it hands an unanswered message back so it can be sent again', async () => {
      const tab = await openTab({ type: 'chat' });
      // Nothing queued: the endpoint answers 500.
      tab.q('[data-role="chat-input"]').value = 'Hello';

      submit(tab, 'chat-form');

      await vi.waitFor(() => {
        expect(tab.q('[data-role="chat-input"]').value).toBe('Hello');
      });
      expect(tab.conversation).toHaveLength(0);
    });

    it('EditorTab: Then it titles a chat tab after the first message sent in it', async () => {
      const tab = await openTab({ type: 'chat' });
      chatReplies.push('Hi there');
      tab.q('[data-role="chat-input"]').value = 'Explain otters';

      submit(tab, 'chat-form');

      await vi.waitFor(() => {
        expect(tab.title).toBe('Explain otters');
      });
    });
  });

  describe('EditorTab: When a workflow is run', () => {
    async function openWorkflowRun(steps, tabOptions = {}) {
      const workflow = await modules.workflowManager.createWorkflow({
        name: 'Two step',
        steps,
      });
      const tab = await openTab({
        type: 'workflow',
        mode: 'run',
        id: workflow.id,
        ...tabOptions,
      });
      return { workflow, tab };
    }

    describe('EditorTab: When the agent asks to go ahead with an action', () => {
      async function asking() {
        const { workflow, tab } = await openWorkflowRun([promptStep()]);
        tab.resetRunUi(workflow);
        tab.runController = new AbortController();
        const answer = tab.confirmAction({
          step: workflow.steps[0],
          question:
            'Click “Send” on a.test?\nIt may send what was entered:\nName: Ada',
        });
        return { tab, answer };
      }
      const button = (tab, label) =>
        [...tab.qa('.run-step-ask button')].find(
          (candidate) => candidate.textContent === label
        );

      it('EditorTab: Then the question shows in the step’s row, read first, with Allow and Don’t allow', async () => {
        const { tab } = await asking();

        const question = tab.q('.run-step .run-step-question');
        expect(question.textContent).toBe(
          'Click “Send” on a.test?\nIt may send what was entered:\nName: Ada'
        );
        expect(document.activeElement).toBe(question);
        expect(button(tab, 'Allow')).toBeTruthy();
        expect(button(tab, "Don't allow")).toBeTruthy();
        expect(tab.q('.run-step-detail').textContent).toBe('waiting for you…');
      });

      it.each([
        ['Allow', true],
        ["Don't allow", false],
      ])(
        'EditorTab: Then %s answers it and takes the question away',
        async (label, allowed) => {
          const { tab, answer } = await asking();

          button(tab, label).click();

          await expect(answer).resolves.toBe(allowed);
          expect(tab.q('.run-step-ask')).toBeNull();
        }
      );

      it('EditorTab: Then stopping the run answers no', async () => {
        const { tab, answer } = await asking();

        tab.runController.abort();

        await expect(answer).resolves.toBe(false);
        expect(tab.q('.run-step-ask')).toBeNull();
      });
    });

    describe('EditorTab: When a finished step marked places to show', () => {
      const SHOWCASE = '../../../chrome-extension/shared/browser/showcase.js';
      const stops = [
        { url: 'https://a.test/', note: 'Open Settings.' },
        { url: 'https://a.test/s', note: 'Privacy is here.' },
      ];
      let showcase;
      let end;

      async function shown() {
        const { Showcase, SHOWCASE_STATE, SHOWCASE_PHASE } = await import(
          SHOWCASE
        );
        vi.spyOn(Showcase.prototype, 'play').mockImplementation(function () {
          showcase = this;
          return new Promise((resolve) => {
            end = resolve;
          });
        });
        for (const action of ['pause', 'resume', 'next', 'back', 'stop']) {
          vi.spyOn(Showcase.prototype, action).mockImplementation(() => {});
        }
        const { workflow, tab } = await openWorkflowRun([
          promptStep({ name: 'Find it' }),
          promptStep({ name: 'Sum up', outputKey: 'sum' }),
        ]);
        tab.resetRunUi(workflow);
        tab.showStepDone({
          stepId: workflow.steps[0].id,
          output: 'The way',
          duration: 1000,
          showcase: stops,
        });
        const view = (fields) =>
          showcase.onChange({
            state: SHOWCASE_STATE.PLAYING,
            phase: SHOWCASE_PHASE.SHOWING,
            index: 0,
            total: 2,
            note: 'Open Settings.',
            leftToUser: false,
            error: null,
            ...fields,
          });
        return { tab, view, SHOWCASE_STATE };
      }
      const control = (tab, name) => tab.q(`[data-showcase="${name}"]`);

      beforeEach(() => {
        showcase = null;
        end = null;
      });

      afterEach(() => {
        end?.();
      });

      it('EditorTab: Then its row offers “Show me” with how many places there are', async () => {
        const { tab } = await shown();

        expect(control(tab, 'start').textContent).toBe('Show me (2 places)');
        expect(tab.q('.run-showcase-player').classList).toContain('hidden');
      });

      it('EditorTab: Then “Show me” plays them, showing the place, its note and Pause', async () => {
        const { tab, view } = await shown();

        control(tab, 'start').click();
        await vi.waitFor(() => expect(showcase).toBeTruthy());
        view();

        expect(control(tab, 'start').classList).toContain('hidden');
        expect(tab.q('.run-showcase-progress').textContent).toBe(
          'Place 1 of 2'
        );
        expect(tab.q('.run-showcase-note').textContent).toBe('Open Settings.');
        expect(control(tab, 'toggle').textContent).toBe('Pause');
        expect(document.activeElement).toBe(control(tab, 'toggle'));
      });

      it.each([
        ['toggle', 'pause', {}],
        ['toggle', 'resume', { state: 'paused' }],
        ['next', 'next', {}],
        ['back', 'back', { index: 1 }],
        ['stop', 'stop', {}],
      ])(
        'EditorTab: Then the %s button asks the showcase to %s',
        async (button, action, fields) => {
          const { tab, view } = await shown();
          control(tab, 'start').click();
          await vi.waitFor(() => expect(showcase).toBeTruthy());
          showcase.state = fields.state ?? showcase.state;
          view(fields);

          control(tab, button).click();

          expect(showcase[action]).toHaveBeenCalledTimes(1);
        }
      );

      it('EditorTab: Then paused, it says so and offers Continue', async () => {
        const { tab, view, SHOWCASE_STATE } = await shown();
        control(tab, 'start').click();
        await vi.waitFor(() => expect(showcase).toBeTruthy());

        view({ state: SHOWCASE_STATE.PAUSED });

        expect(control(tab, 'toggle').textContent).toBe('Continue');
        expect(tab.q('.run-showcase-status').textContent).toBe('Paused.');
      });

      it('EditorTab: Then a place left for the user to do says so', async () => {
        const { tab, view } = await shown();
        control(tab, 'start').click();
        await vi.waitFor(() => expect(showcase).toBeTruthy());

        view({ leftToUser: true });

        expect(tab.q('.run-showcase-status').textContent).toContain(
          'Do this one yourself'
        );
      });

      it('EditorTab: Then once it has ended, “Show me” comes back in the player’s place', async () => {
        const { tab, view, SHOWCASE_STATE } = await shown();
        control(tab, 'start').click();
        await vi.waitFor(() => expect(showcase).toBeTruthy());

        view({ state: SHOWCASE_STATE.ENDED });

        expect(control(tab, 'start').classList).not.toContain('hidden');
        expect(tab.q('.run-showcase-player').classList).toContain('hidden');
      });

      it('EditorTab: Then closing the tab stops it', async () => {
        const { tab } = await shown();
        control(tab, 'start').click();
        await vi.waitFor(() => expect(showcase).toBeTruthy());

        tab.destroy();

        expect(showcase.stop).toHaveBeenCalled();
      });
    });

    it('EditorTab: Then it offers one field per input its steps reference', async () => {
      const { tab } = await openWorkflowRun([
        promptStep(),
        promptStep({
          outputKey: 'polish',
          prompt: 'Polish {steps.draft} for {audience}',
        }),
      ]);

      const names = [...tab.qa('[data-role="run-inputs"] textarea')].map(
        (field) => field.name
      );
      // {steps.draft} is a reference to an earlier step, not a user input.
      expect(names).toEqual(['topic', 'audience']);
    });

    it('EditorTab: Then it gives every input an accessible name, not just a placeholder', async () => {
      const { tab } = await openWorkflowRun([promptStep()]);

      expect(accessibleName(tab.q('[data-role="run-inputs"] textarea'))).toBe(
        'Topic'
      );
    });

    it('EditorTab: Then one whose step reads web pages asks Chrome for access before it starts', async () => {
      const request = vi.spyOn(chromeMock.permissions, 'request');
      const { tab } = await openWorkflowRun([
        promptStep({ type: 'agent', tools: ['read_page'] }),
      ]);
      chatReplies.push('done');

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        expect(request).toHaveBeenCalledWith({ origins: ['<all_urls>'] });
      });
    });

    it('EditorTab: Then one with no web tools asks for no access', async () => {
      const request = vi.spyOn(chromeMock.permissions, 'request');
      const { tab } = await openWorkflowRun([promptStep()]);
      chatReplies.push('output');

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        expect(tab.q('.run-step-status').dataset.status).toBe('completed');
      });
      expect(request).not.toHaveBeenCalled();
    });

    it('EditorTab: Then it shows a timeline row per step and marks each one done', async () => {
      const { tab } = await openWorkflowRun([
        promptStep(),
        promptStep({ outputKey: 'polish', prompt: 'Polish {previous}' }),
      ]);
      chatReplies.push('draft text', 'polished text');

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        const statuses = [...tab.qa('.run-step-status')].map(
          (element) => element.dataset.status
        );
        expect(statuses).toEqual(['completed', 'completed']);
      });
    });

    it('EditorTab: Then an imported step id holding markup stays text, and its row still updates', async () => {
      const { tab } = await openWorkflowRun([
        promptStep({ id: '"><img id="injected">' }),
      ]);
      chatReplies.push('output');

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        expect(tab.q('.run-step-status').dataset.status).toBe('completed');
      });
      expect(document.getElementById('injected')).toBeNull();
    });

    it('EditorTab: Then it shows the last step’s output as the run result', async () => {
      const { tab } = await openWorkflowRun([promptStep()]);
      chatReplies.push('the finished piece');

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        expect(tab.q('[data-role="run-result-content"]').textContent).toBe(
          'the finished piece'
        );
      });
    });

    it('EditorTab: Then it records the run in history under the workflow’s name', async () => {
      const { workflow, tab } = await openWorkflowRun([promptStep()]);
      chatReplies.push('output');

      submit(tab, 'run-form');

      await vi.waitFor(async () => {
        const [entry] = await modules.historyManager.getAllHistory();
        expect(entry).toMatchObject({
          templateId: workflow.id,
          templateName: 'Two step (workflow)',
          status: 'completed',
        });
      });
    });

    it('EditorTab: Then it marks the failing step and records the run as failed', async () => {
      const { tab } = await openWorkflowRun([
        promptStep(),
        promptStep({ outputKey: 'polish', prompt: 'Polish {previous}' }),
      ]);
      chatReplies.push('draft text'); // the second call has nothing queued

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        const statuses = [...tab.qa('.run-step-status')].map(
          (element) => element.dataset.status
        );
        expect(statuses).toEqual(['completed', 'failed']);
      });
      expect(
        tab.q('[data-role="run-error"]').classList.contains('hidden')
      ).toBe(false);
      const [entry] = await modules.historyManager.getAllHistory();
      expect(entry.status).toBe('failed');
    });

    it('EditorTab: Then it offers a stop button only while a run is in flight', async () => {
      const { tab } = await openWorkflowRun([promptStep()]);
      chatReplies.push('output');
      expect(
        tab.q('[data-role="run-stop-btn"]').classList.contains('hidden')
      ).toBe(true);

      submit(tab, 'run-form');

      await vi.waitFor(() => {
        expect(
          tab.q('[data-role="run-stop-btn"]').classList.contains('hidden')
        ).toBe(false);
      });
      await vi.waitFor(() => {
        expect(
          tab.q('[data-role="run-stop-btn"]').classList.contains('hidden')
        ).toBe(true);
      });
    });

    it('EditorTab: Then it aborts the run in flight when the tab is closed', async () => {
      const { tab } = await openWorkflowRun([
        promptStep(),
        promptStep({ outputKey: 'polish', prompt: 'Polish {previous}' }),
      ]);
      chatReplies.push('draft text', 'polished text');

      submit(tab, 'run-form');
      await vi.waitFor(() => {
        expect(tab.runController).not.toBeNull();
      });
      const controller = tab.runController;
      tab.destroy();

      expect(controller.signal.aborted).toBe(true);
    });

    it('EditorTab: Then a run stopped by closing the tab is noted as cancelled', async () => {
      const { tab } = await openWorkflowRun([promptStep()]);
      neverAnswer();
      submit(tab, 'run-form');
      await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());

      tab.destroy();

      await vi.waitFor(async () => {
        const [entry] = await modules.historyManager.getAllHistory();
        expect(entry?.status).toBe('cancelled');
      });
      expect(document.getElementById('toastContainer').children).toHaveLength(
        0
      );
    });

    it('EditorTab: Then a template step’s inputs are asked for, defaults filled in', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Translate',
        prompt: 'Translate {text} into {language}',
        inputs: [
          { name: 'text', label: 'Text' },
          { name: 'language', label: 'Target', defaultValue: 'Spanish' },
        ],
      });
      const { tab } = await openWorkflowRun([
        promptStep({ type: 'template', prompt: '', templateId: template.id }),
      ]);

      await vi.waitFor(() =>
        expect(tab.q('[name="language"]')?.value).toBe('Spanish')
      );
      expect(tab.q('[name="text"]').value).toBe('');
    });

    it('EditorTab: Then a rerun starts from what the last run was given', async () => {
      const { tab } = await openWorkflowRun([promptStep()], {
        prefillInputs: { topic: 'otters' },
      });

      await vi.waitFor(() =>
        expect(tab.q('[name="topic"]')?.value).toBe('otters')
      );
    });
  });

  describe('EditorTab: When a chat request fits a saved template', () => {
    const callsTemplate = (name, variables) => ({
      choices: [
        {
          finish_reason: 'tool_calls',
          message: {
            content: null,
            tool_calls: [
              {
                id: `call-${name}`,
                type: 'function',
                function: {
                  name: 'use_template',
                  arguments: JSON.stringify({
                    template_name: name,
                    variables: Object.entries(variables).map(
                      ([key, value]) => ({ name: key, value })
                    ),
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    const thread = (tab) => tab.q('[data-role="chat-thread"]').textContent;
    const toolResult = (request) =>
      request.messages.find(({ role }) => role === 'tool')?.content;

    async function chatWith(...replies) {
      await modules.templateManager.createTemplate({
        name: 'Trip planner',
        description: 'Plans a trip day by day',
        prompt: 'Plan {days} days in {city} for {travellers}',
        inputs: [
          { name: 'days', label: 'Days' },
          { name: 'city', label: 'City' },
          { name: 'travellers', label: 'Travellers', defaultValue: 'two' },
        ],
      });
      const tab = await openTab({ type: 'chat' });
      chatReplies.push(...replies);
      tab.q('[data-role="chat-input"]').value = 'Three days in Rome, please';
      submit(tab, 'chat-form');
      return tab;
    }

    it('EditorTab: Then the model is told of the template and may use it', async () => {
      await chatWith('Sure');

      await vi.waitFor(() => expect(chatRequests).toHaveLength(1));
      const [request] = chatRequests;
      expect(request.messages[0].content).toContain(
        '"Trip planner": Plans a trip day by day (variables: days, city, travellers)'
      );
      expect(
        request.tools[0].function.parameters.properties.template_name.enum
      ).toContain('Trip planner');
    });

    it('EditorTab: Then the variables come from the chat and the reply follows the template', async () => {
      const tab = await chatWith(
        callsTemplate('Trip planner', { days: '3', city: 'Rome' }),
        'Day 1: the Forum'
      );

      await vi.waitFor(() => expect(thread(tab)).toContain('Day 1: the Forum'));
      expect(toolResult(chatRequests[1])).toContain(
        'Plan 3 days in Rome for two'
      );
      expect(thread(tab)).toContain('Used template “Trip planner”');
      expect(tab.q('.chat-note-values').textContent).toBe(
        'days3cityRometravellerstwo'
      );
    });

    it('EditorTab: Then a value the chat does not give is asked for, not made up', async () => {
      const tab = await chatWith(
        callsTemplate('Trip planner', { city: 'Rome' }),
        'How many days?'
      );

      await vi.waitFor(() => expect(thread(tab)).toContain('How many days?'));
      expect(toolResult(chatRequests[1])).toContain('still needs: Days (days)');
      expect(tab.q('.chat-note')).toBeNull();
    });

    it('EditorTab: Then it has to answer after MAX_TEMPLATE_USES_PER_REPLY uses', async () => {
      const use = callsTemplate('Trip planner', { days: '1', city: 'Oslo' });
      const tab = await chatWith(
        ...Array(MAX_TEMPLATE_USES_PER_REPLY).fill(use),
        'Done'
      );

      await vi.waitFor(() => expect(thread(tab)).toContain('Done'));
      expect(chatRequests).toHaveLength(MAX_TEMPLATE_USES_PER_REPLY + 1);
      expect(chatRequests.at(-1).tools).toBeUndefined();
    });
  });

  describe('EditorTab: When Chrome’s built-in model can answer first', () => {
    let model;
    // The template picked, as JSON, when asked for it; otherwise a reply.
    function answerWith(choice) {
      return (text, { responseConstraint }) =>
        responseConstraint ? JSON.stringify(choice) : `Reply to: ${text}`;
    }

    // With OpenAI saved in Settings, as the second choice.
    async function chatOnChrome(choice, { status, useFirst = true } = {}) {
      // Added to what is stored here, the API keys among it.
      testUtils.setStorageState(
        {
          ...testUtils.getStorageState('local'),
          [STORAGE_KEYS.BROWSER_AI]: { useFirst },
        },
        'local'
      );
      await loadModules();
      model = installChromeModel({ answer: answerWith(choice), status });
      await modules.templateManager.createTemplate({
        name: 'Trip planner',
        prompt: 'Plan {days} days in {city}',
        inputs: [
          { name: 'days', label: 'Days' },
          { name: 'city', label: 'City' },
        ],
      });
      const tab = await openTab({ type: 'chat' });
      tab.q('[data-role="chat-input"]').value = 'Three days in Rome';
      submit(tab, 'chat-form');
      await vi.waitFor(() =>
        expect(tab.q('[data-role="chat-thread"]').textContent).toMatch(
          /Reply to:|From OpenAI/
        )
      );
      return tab;
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('EditorTab: Then it picks the template and its values first, as JSON', async () => {
      await chatOnChrome({
        template_name: 'Trip planner',
        variables: [
          { name: 'days', value: '3' },
          { name: 'city', value: 'Rome' },
        ],
      });

      const [choosing, replying] = model.sessions;
      expect(
        choosing.prompts[0].responseConstraint.properties.template_name.enum
      ).toEqual(['(none)', 'Trip planner']);
      expect(replying.prompts[0].text).toContain('Plan 3 days in Rome');
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('EditorTab: Then the chat shows the template it used', async () => {
      const tab = await chatOnChrome({
        template_name: 'Trip planner',
        variables: [
          { name: 'days', value: '3' },
          { name: 'city', value: 'Rome' },
        ],
      });

      expect(tab.q('.chat-note').textContent).toContain(
        'Used template “Trip planner”'
      );
      // What the template asked of the model is not shown as said by the user.
      expect(tab.qa('.chat-message--user')).toHaveLength(1);
    });

    it('EditorTab: Then a missing value is asked for', async () => {
      const tab = await chatOnChrome({
        template_name: 'Trip planner',
        variables: [{ name: 'city', value: 'Rome' }],
      });

      expect(model.sessions[1].prompts[0].text).toContain(
        'still needs: Days (days)'
      );
      expect(tab.q('.chat-note')).toBeNull();
    });

    it('EditorTab: Then a template run is answered on this computer too', async () => {
      await loadModules();
      model = installChromeModel({ answer: () => 'Answered locally' });
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello',
      });
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
      });

      submit(tab, 'execute-form');

      await vi.waitFor(() =>
        expect(tab.q('[data-role="result-content"]').textContent).toBe(
          'Answered locally'
        )
      );
      expect(model.sessions[0].prompts[0].text).toBe('Say hello');
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('EditorTab: Then with “use it first” turned off, the provider in Settings answers', async () => {
      chatReplies.push('From OpenAI');

      const tab = await chatOnChrome(null, { useFirst: false });

      expect(model.sessions).toHaveLength(0);
      expect(globalThis.fetch).toHaveBeenCalled();
      expect(tab.q('[data-role="chat-thread"]').textContent).toContain(
        'From OpenAI'
      );
    });

    it('EditorTab: Then until it is downloaded, the provider in Settings answers', async () => {
      chatReplies.push('From OpenAI');

      await chatOnChrome(null, { status: 'downloadable' });

      expect(model.sessions).toHaveLength(0);
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    it('EditorTab: Then with no template fitting it just answers', async () => {
      const tab = await chatOnChrome({ template_name: '(none)' });

      expect(model.sessions[1].prompts[0].text).toBe('Three days in Rome');
      expect(tab.q('.chat-note')).toBeNull();
    });
  });

  describe('EditorTab: When a workflow run was interrupted', () => {
    const steps = [
      promptStep(),
      promptStep({
        name: 'Polish',
        outputKey: 'polish',
        prompt: 'Polish {previous} for {audience}',
      }),
    ];
    const button = (tab, what) => tab.q(`[data-role="run-${what}-btn"]`);
    const shown = (tab, what) =>
      !button(tab, what).classList.contains('hidden');
    const prompts = () =>
      chatRequests.map(({ messages }) => messages.at(-1).content);
    const result = (tab) =>
      tab.q('[data-role="run-result-content"]').textContent;

    function typeInput(tab, name, value) {
      fill(tab, name, value);
      tab
        .q(`[name="${name}"]`)
        .dispatchEvent(new Event('input', { bubbles: true }));
    }

    // The second step has no reply queued, so it fails.
    async function openFailedRun() {
      const workflow = await modules.workflowManager.createWorkflow({
        name: 'Two step',
        steps,
      });
      const tab = await openTab({
        type: 'workflow',
        mode: 'run',
        id: workflow.id,
      });
      expect(shown(tab, 'continue')).toBe(false);
      expect(button(tab, 'start').textContent).toBe('Run Workflow');
      fill(tab, 'topic', 'otters');
      chatReplies.push('draft');
      submit(tab, 'run-form');
      await vi.waitFor(() => expect(shown(tab, 'continue')).toBe(true));
      chatRequests.length = 0;
      return { workflow, tab };
    }

    it('EditorTab: Then Continue runs only what is left', async () => {
      const { tab } = await openFailedRun();
      expect(button(tab, 'continue').textContent).toBe('Continue from step 2');
      chatReplies.push('polished');

      button(tab, 'continue').click();

      expect(shown(tab, 'continue')).toBe(false);
      await vi.waitFor(() => expect(result(tab)).toBe('polished'));
      expect(prompts()).toEqual(['Polish draft for ']);
      expect(
        [...tab.qa('.run-step-status')].map(({ dataset }) => dataset.status)
      ).toEqual(['completed', 'completed']);
      await vi.waitFor(() => expect(button(tab, 'start').disabled).toBe(false));
      expect(shown(tab, 'continue')).toBe(false);
    });

    it('EditorTab: Then Restart runs every step again', async () => {
      const { tab } = await openFailedRun();
      expect(button(tab, 'start').textContent).toBe('Restart');
      chatReplies.push('new draft', 'polished');

      submit(tab, 'run-form');

      await vi.waitFor(() => expect(result(tab)).toBe('polished'));
      expect(prompts()).toEqual([
        'Write about otters',
        'Polish new draft for ',
      ]);
    });

    it('EditorTab: Then it can’t continue with an input the finished steps didn’t have', async () => {
      const { tab } = await openFailedRun();

      typeInput(tab, 'topic', 'beavers');
      expect(shown(tab, 'continue')).toBe(false);
      expect(tab.q('[data-role="run-continue-note"]').textContent).toContain(
        'Topic'
      );

      typeInput(tab, 'topic', 'otters');
      expect(shown(tab, 'continue')).toBe(true);

      // Only the step still to come uses this one.
      typeInput(tab, 'audience', 'children');
      expect(shown(tab, 'continue')).toBe(true);
    });

    it('EditorTab: Then Continue uses the failed step as edited since', async () => {
      const { workflow, tab } = await openFailedRun();
      await modules.workflowManager.updateWorkflow(workflow.id, {
        steps: [
          workflow.steps[0],
          { ...workflow.steps[1], prompt: 'Shorten {previous}' },
        ],
      });
      await vi.waitFor(() => expect(tab.q('[name="audience"]')).toBeNull());
      expect(tab.q('[name="topic"]').value).toBe('otters');
      chatReplies.push('short');

      button(tab, 'continue').click();

      await vi.waitFor(() => expect(result(tab)).toBe('short'));
      expect(prompts()).toEqual(['Shorten draft']);
    });

    it('EditorTab: Then a finished step edited since leaves only Restart', async () => {
      const { workflow, tab } = await openFailedRun();

      await modules.workflowManager.updateWorkflow(workflow.id, {
        steps: [
          { ...workflow.steps[0], prompt: 'Sing about {topic}' },
          workflow.steps[1],
        ],
      });

      await vi.waitFor(() => expect(shown(tab, 'continue')).toBe(false));
      expect(button(tab, 'start').textContent).toBe('Restart');
    });

    it('EditorTab: Then a stopped step is not shown as failed, and can be continued', async () => {
      const workflow = await modules.workflowManager.createWorkflow({
        name: 'Two step',
        steps,
      });
      const tab = await openTab({
        type: 'workflow',
        mode: 'run',
        id: workflow.id,
      });
      chatReplies.push('draft');
      const answer = globalThis.fetch;
      neverAnswer();
      globalThis.fetch.mockImplementationOnce(answer);
      submit(tab, 'run-form');
      await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(2));

      button(tab, 'stop').focus();
      button(tab, 'stop').click();

      await vi.waitFor(() => expect(shown(tab, 'continue')).toBe(true));
      expect(document.activeElement).toBe(button(tab, 'continue'));
      expect(tab.qa('.run-step-status')[1].dataset.status).toBe('pending');
    });
  });

  describe('EditorTab: When a template run is stopped', () => {
    it('EditorTab: Then it says so, and is ready to run again', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Say hello',
      });
      const tab = await openTab({
        type: 'template',
        mode: 'run',
        id: template.id,
      });
      neverAnswer();
      submit(tab, 'execute-form');
      await vi.waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());

      tab.q('[data-role="execute-stop-btn"]').click();

      await vi.waitFor(() =>
        expect(tab.q('.error-message').textContent).toBe('Run stopped.')
      );
      expect(tab.q('[data-role="execute-run-btn"]').disabled).toBe(false);
      const [entry] = await modules.historyManager.getAllHistory();
      expect(entry.status).toBe('cancelled');
    });
  });

  describe('EditorTab: When a template is edited', () => {
    const variable = (tab, name, field) =>
      tab.q(`[data-variable="${name}"] [data-field="${field}"]`);

    function type(tab, role, value) {
      const field = tab.q(`[data-role="${role}"]`);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }

    async function openEditor() {
      const tab = await openTab({ type: 'template', mode: 'edit' });
      type(tab, 'template-name', 'Greeter');
      type(tab, 'template-prompt', 'Greet {who}');
      variable(tab, 'who', 'label').value = 'Person';
      variable(tab, 'who', 'defaultValue').value = 'Ada';
      return tab;
    }

    it('EditorTab: Then changing the prompt keeps what was typed about its variables', async () => {
      const tab = await openEditor();

      type(tab, 'template-prompt', 'Greet {who} {how}');
      expect(variable(tab, 'who', 'label').value).toBe('Person');

      // Retyping the name passes through other names on the way back.
      type(tab, 'template-prompt', 'Greet {wh} {how}');
      type(tab, 'template-prompt', 'Greet {who} {how}');
      expect(variable(tab, 'who', 'defaultValue').value).toBe('Ada');
    });

    it('EditorTab: Then submitting twice creates it once', async () => {
      const tab = await openEditor();

      submit(tab, 'template-form');
      submit(tab, 'template-form');

      await vi.waitFor(() => expect(tab.title).toBe('Edit: Greeter'));
      expect(await modules.templateManager.getAllTemplates()).toHaveLength(1);
    });

    it('EditorTab: Then everything missing is listed, and drops off once corrected', async () => {
      const tab = await openTab({ type: 'template', mode: 'edit' });
      const summary = tab.q('[data-role="form-problems"]');
      const listed = () =>
        [...summary.querySelectorAll('button')].map((b) => b.textContent);

      submit(tab, 'template-form');
      expect(document.activeElement).toBe(summary);
      expect(listed()).toEqual(['Give the template a name', 'Write a prompt']);

      summary.querySelectorAll('button')[1].click();
      const prompt = tab.q('[data-role="template-prompt"]');
      expect(document.activeElement).toBe(prompt);
      expect(prompt.getAttribute('aria-invalid')).toBe('true');

      type(tab, 'template-prompt', 'Hello');
      expect(listed()).toEqual(['Give the template a name']);
      expect(prompt.hasAttribute('aria-invalid')).toBe(false);

      type(tab, 'template-name', 'Greeter');
      expect(summary.classList.contains('hidden')).toBe(true);
    });

    it('EditorTab: Then a prompt that is too long is kept whole and refused', async () => {
      const tab = await openEditor();
      const prompt = tab.q('[data-role="template-prompt"]');
      expect(prompt.hasAttribute('maxlength')).toBe(false);

      type(tab, 'template-prompt', 'x'.repeat(MAX_TEMPLATE_PROMPT_LENGTH + 5));
      submit(tab, 'template-form');

      expect(tab.q('[data-role="prompt-length"]').textContent).toContain(
        '5 characters too long'
      );
      expect(tab.q('[data-role="form-problems"]').textContent).toContain(
        'by 5 characters'
      );
      expect(await modules.templateManager.getAllTemplates()).toHaveLength(0);
    });

    it('EditorTab: Then an opened variable stays open while the prompt changes', async () => {
      const tab = await openEditor();
      tab.q('[data-variable="who"]').open = true;

      type(tab, 'template-prompt', 'Greet {who} {how}');

      expect(tab.q('[data-variable="who"]').open).toBe(true);
      expect(tab.q('[data-variable="how"]').open).toBe(false);
    });

    it('EditorTab: Then duplicating opens the copy', async () => {
      const onOpen = vi.fn();
      const template = await modules.templateManager.createTemplate({
        name: 'Greeter',
        prompt: 'Hi',
      });
      const tab = await openTab({
        type: 'template',
        mode: 'edit',
        id: template.id,
        onOpen,
      });

      tab.q('[data-role="editor-duplicate-btn"]').click();

      await vi.waitFor(() => expect(onOpen).toHaveBeenCalledOnce());
      const [, copy] = await modules.templateManager.getAllTemplates();
      expect(onOpen).toHaveBeenCalledWith('template', 'edit', copy.id);
    });

    it('EditorTab: Then a generated prompt can be undone', async () => {
      const tab = await openEditor();
      chatReplies.push('Say hi to {person}');
      const prompt = tab.q('[data-role="template-prompt"]');

      tab.q('[data-role="generate-prompt-btn"]').click();
      await vi.waitFor(() => expect(prompt.value).toBe('Say hi to {person}'));
      modules.textEditing.undo(prompt);

      expect(prompt.value).toBe('Greet {who}');
      expect(variable(tab, 'who', 'label').value).toBe('Person');
    });

    it('EditorTab: Then a generated description can be undone', async () => {
      const tab = await openEditor();
      const description = tab.q('[data-role="template-description"]');
      const undoButton = tab.q('[data-role="undo-description-btn"]');
      description.value = 'Mine';
      chatReplies.push('Generated');

      tab.q('[data-role="generate-description-btn"]').click();
      await vi.waitFor(() => expect(description.value).toBe('Generated'));
      undoButton.click();

      expect(description.value).toBe('Mine');
      expect(undoButton.classList.contains('hidden')).toBe(true);
    });

    it('EditorTab: Then the demo provider writes nothing into the template', async () => {
      testUtils.setStorageState({
        [STORAGE_KEYS.SETTINGS]: { provider: 'mock' },
      });
      await loadModules();
      const tab = await openEditor();

      tab.q('[data-role="generate-description-btn"]').click();

      await vi.waitFor(() =>
        expect(document.getElementById('toastContainer').textContent).toContain(
          'demo provider'
        )
      );
      expect(tab.q('[data-role="template-description"]').value).toBe('');
    });

    it('EditorTab: Then it knows whether anything is unsaved', async () => {
      const tab = await openEditor();
      expect(tab.hasUnsavedChanges()).toBe(true);

      submit(tab, 'template-form');
      await vi.waitFor(() => expect(tab.hasUnsavedChanges()).toBe(false));

      variable(tab, 'who', 'label').value = 'Somebody';
      expect(tab.hasUnsavedChanges()).toBe(true);
    });

    it('EditorTab: Then every field has an accessible name', async () => {
      const tab = await openEditor();

      tab.qa('input, textarea, select').forEach((field) => {
        expect(accessibleName(field), field.outerHTML).toBeTruthy();
      });
    });
  });

  describe('EditorTab: When the steps of a workflow are edited', () => {
    const names = (tab) =>
      [...tab.qa('[data-field="name"]')].map(({ value }) => value);
    const click = (tab, index, action) =>
      [...tab.qa('.workflow-step')]
        .at(index)
        .querySelector(`[data-step-action="${action}"]`)
        .click();

    async function openEditor(steps = 1) {
      const tab = await openTab({ type: 'workflow', mode: 'edit' });
      await vi.waitFor(() => expect(tab.qa('.workflow-step')).toHaveLength(1));
      for (let i = 1; i < steps; i++) {
        tab.q('[data-role="add-step-btn"]').click();
      }
      return tab;
    }

    it('EditorTab: Then a step added after one was removed gets a key of its own', async () => {
      const tab = await openEditor(3);
      click(tab, 0, 'remove');

      tab.q('[data-role="add-step-btn"]').click();

      const keys = [...tab.qa('[data-field="outputKey"]')].map((f) => f.value);
      expect(new Set(keys).size).toBe(3);
    });

    it('EditorTab: Then focus follows a step that is moved', async () => {
      const tab = await openEditor(3);

      click(tab, 0, 'down');
      expect(names(tab)).toEqual(['Step 2', 'Step 1', 'Step 3']);
      expect(document.activeElement.getAttribute('aria-label')).toBe(
        'Move down: step 2'
      );

      // At the end of the list "down" is no longer there to hold focus.
      click(tab, 1, 'down');
      expect(document.activeElement.getAttribute('aria-label')).toBe(
        'Move up: step 3'
      );
    });

    it('EditorTab: Then it offers every template, whatever the panel shows', async () => {
      await modules.templateManager.createTemplate({ name: 'A', prompt: 'x' });
      await modules.templateManager.createTemplate({ name: 'B', prompt: 'y' });
      const tab = await openEditor();

      const typeField = tab.q('[data-field="type"]');
      typeField.value = 'template';
      typeField.dispatchEvent(new Event('change', { bubbles: true }));

      expect(
        [...tab.q('[data-field="templateId"]').options].map((o) => o.text)
      ).toEqual(['Choose a template…', 'A', 'B']);
    });

    it('EditorTab: Then a browsing step is signed out unless “Browse signed in” is ticked, and keeps the choice', async () => {
      const tab = await openEditor();
      const typeField = tab.q('[data-field="type"]');
      typeField.value = 'agent';
      typeField.dispatchEvent(new Event('change', { bubbles: true }));
      tab.q('.step-tool[data-tool="browser"]').checked = true;
      const signedIn = tab.q('.step-signed-in');
      expect(signedIn.checked).toBe(false);

      signedIn.checked = true;
      tab.q('[data-role="add-step-btn"]').click();

      expect(tab.q('.step-signed-in').checked).toBe(true);
      expect(tab.workflowDraftSteps[0].browserSignedIn).toBe(true);
    });

    it('EditorTab: Then every field and button has an accessible name', async () => {
      const tab = await openEditor(2);
      const typeField = tab.q('[data-field="type"]');
      typeField.value = 'agent';
      typeField.dispatchEvent(new Event('change', { bubbles: true }));

      tab
        .qa('input:not([type="checkbox"]), textarea, select')
        .forEach((field) => {
          expect(accessibleName(field), field.outerHTML).toBeTruthy();
        });
      tab.qa('[data-step-action]').forEach((button) => {
        expect(button.getAttribute('aria-label')).toMatch(/step \d$/);
      });
    });
  });

  describe('EditorTab: When a workflow is put together', () => {
    const step = (tab, index) => tab.qa('.workflow-step')[index];
    const field = (tab, index, name) =>
      step(tab, index).querySelector(`[data-field="${name}"]`);

    function set(control, value) {
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }

    const insert = (tab, index, label) =>
      [...step(tab, index).querySelectorAll('[data-insert]')]
        .find(({ textContent }) => textContent.includes(label))
        .click();

    async function openEditor(steps = 2) {
      const tab = await openTab({ type: 'workflow', mode: 'edit' });
      await vi.waitFor(() => expect(tab.qa('.workflow-step')).toHaveLength(1));
      for (let i = 1; i < steps; i++) {
        tab.q('[data-role="add-step-btn"]').click();
      }
      tab.q('[data-role="workflow-name"]').value = 'Flow';
      return tab;
    }

    // A saved template run as the second step, the way most chains reuse one.
    async function templateSecond() {
      const template = await modules.templateManager.createTemplate({
        name: 'Translate',
        prompt: 'Translate {text} into {language}',
        inputs: [
          { name: 'text', label: 'Text' },
          { name: 'language', label: 'Target' },
        ],
      });
      const tab = await openEditor();
      set(field(tab, 0, 'prompt'), 'Summarize {article}');
      set(field(tab, 1, 'type'), 'template');
      set(field(tab, 1, 'templateId'), template.id);
      return tab;
    }
    const fill = (tab, name) =>
      step(tab, 1).querySelector(`[data-fill="${name}"]`);

    it('EditorTab: Then a template step shows its fields, the first filled with the step before’s result', async () => {
      const tab = await templateSecond();

      expect(fill(tab, 'text').value).toBe('steps.step_1');
      expect(fill(tab, 'language').value).toBe('');
      expect(
        step(tab, 1).querySelector('.step-template-preview pre').textContent
      ).toBe('Translate {text} into {language}');
      expect(tab.readWorkflow().steps[1].fill).toEqual({
        text: 'steps.step_1',
      });
    });

    it('EditorTab: Then a field filled from a result is not asked for on the run', async () => {
      const tab = await templateSecond();
      const asked = () => tab.q('[data-role="workflow-inputs"]').textContent;
      expect(asked()).not.toContain('Text');
      expect(asked()).toContain('Target');

      set(fill(tab, 'text'), '');

      expect(asked()).toContain('Text');
      expect(tab.readWorkflow().steps[1].fill).toEqual({});
    });

    it('EditorTab: Then renaming the result keeps the field filled with it', async () => {
      const tab = await templateSecond();

      set(field(tab, 0, 'outputKey'), 'summary');

      expect(tab.readWorkflow().steps[1].fill).toEqual({
        text: 'steps.summary',
      });
    });

    it('EditorTab: Then renaming a result leaves the saved workflow as it was until it is saved', async () => {
      const template = await modules.templateManager.createTemplate({
        name: 'Translate',
        prompt: 'Translate {text}',
        inputs: [{ name: 'text', label: 'Text' }],
      });
      const saved = await modules.workflowManager.createWorkflow({
        name: 'Flow',
        steps: [
          {
            name: 'Summary',
            type: 'prompt',
            outputKey: 'step_1',
            prompt: 'Summarize {article}',
          },
          {
            name: 'Translation',
            type: 'template',
            outputKey: 'step_2',
            templateId: template.id,
            fill: { text: 'steps.step_1' },
          },
        ],
      });
      const tab = await openTab({
        type: 'workflow',
        mode: 'edit',
        id: saved.id,
      });
      await vi.waitFor(() => expect(tab.qa('.workflow-step')).toHaveLength(2));

      set(field(tab, 0, 'outputKey'), 'summary');
      expect(tab.readWorkflow().steps[1].fill).toEqual({
        text: 'steps.summary',
      });

      const stored = await modules.workflowManager.getWorkflow(saved.id);
      expect(stored.steps[1].fill).toEqual({ text: 'steps.step_1' });
    });

    it('EditorTab: Then a template step moved before the result it uses is flagged', async () => {
      const tab = await templateSecond();

      step(tab, 1).querySelector('[data-step-action="up"]').click();

      expect(
        tab.findWorkflowProblems().map(({ message }) => message)
      ).toContain(
        "Step 1: fill “text” from an earlier step's result, or have it asked for"
      );
    });

    it('EditorTab: Then an earlier result is inserted into a prompt without typing its name', async () => {
      const tab = await openEditor();
      set(field(tab, 1, 'prompt'), 'Improve: ');

      insert(tab, 1, 'Step 1');

      expect(field(tab, 1, 'prompt').value).toBe('Improve: {steps.step_1}');
      expect(step(tab, 0).textContent).not.toContain('Result of');
    });

    it('EditorTab: Then it tells what a run will ask for', async () => {
      const tab = await openEditor();

      set(field(tab, 0, 'prompt'), 'About {topic}');

      expect(tab.q('[data-role="workflow-inputs"]').textContent).toContain(
        'Topic'
      );
    });

    it('EditorTab: Then it warns of a result no earlier step has', async () => {
      const tab = await openEditor();
      set(field(tab, 1, 'prompt'), 'Improve: {steps.step_1}');
      expect(tab.q('.field-warning')).toBeNull();

      step(tab, 1).querySelector('[data-step-action="up"]').click();

      expect(
        step(tab, 0).querySelector('.field-warning').textContent
      ).toContain('{steps.step_1}');
    });

    it('EditorTab: Then renaming a result takes the prompts using it along', async () => {
      const tab = await openEditor();
      set(field(tab, 1, 'prompt'), 'Improve: {steps.step_1}');

      set(field(tab, 0, 'outputKey'), 'draft');

      expect(field(tab, 1, 'prompt').value).toBe('Improve: {steps.draft}');
    });

    it('EditorTab: Then renaming a result to one already there mixes up no prompts', async () => {
      const tab = await openEditor(3);
      set(field(tab, 2, 'prompt'), '{steps.step_1} {steps.step_2}');

      set(field(tab, 0, 'outputKey'), 'step_2');
      set(field(tab, 0, 'outputKey'), 'draft');

      expect(field(tab, 2, 'prompt').value).toBe(
        '{steps.draft} {steps.step_2}'
      );
    });

    it('EditorTab: Then a removed step comes back as it was', async () => {
      const tab = await openEditor();
      set(field(tab, 0, 'prompt'), 'Long and precious');
      step(tab, 0).querySelector('[data-step-action="remove"]').click();
      expect(tab.qa('.workflow-step')).toHaveLength(1);

      document.activeElement.click();

      expect(tab.qa('.workflow-step')).toHaveLength(2);
      expect(field(tab, 0, 'prompt').value).toBe('Long and precious');
    });

    it('EditorTab: Then every problem is listed and leads to its step', async () => {
      const tab = await openEditor();

      submit(tab, 'workflow-form');

      const summary = tab.q('[data-role="form-problems"]');
      await vi.waitFor(() => expect(document.activeElement).toBe(summary));
      const problems = [...summary.querySelectorAll('button')];
      expect(problems.map(({ textContent }) => textContent)).toEqual([
        'Step 1: write a prompt',
        'Step 2: write a prompt',
      ]);

      problems[1].click();
      expect(document.activeElement).toBe(field(tab, 1, 'prompt'));
      expect(await modules.workflowManager.getAllWorkflows()).toHaveLength(0);
    });

    it('EditorTab: Then a step can be given a provider and model of its own', async () => {
      const tab = await openEditor(1);
      set(field(tab, 0, 'prompt'), 'Hello');
      expect(field(tab, 0, 'model')).toBeNull();

      set(field(tab, 0, 'provider'), 'claude');
      field(tab, 0, 'model').value = 'claude-haiku-5-5';
      submit(tab, 'workflow-form');

      await vi.waitFor(async () => {
        const [saved] = await modules.workflowManager.getAllWorkflows();
        expect(saved?.steps[0]).toMatchObject({
          provider: 'claude',
          model: 'claude-haiku-5-5',
        });
      });
    });

    it('EditorTab: Then changing the provider drops the model of the one before', async () => {
      const tab = await openEditor(1);
      set(field(tab, 0, 'provider'), 'claude');
      field(tab, 0, 'model').value = 'claude-haiku-5-5';

      set(field(tab, 0, 'provider'), 'gemini');

      expect(field(tab, 0, 'model').value).toBe('');
    });

    it('EditorTab: Then "Save and run" opens a run of what was saved', async () => {
      const onOpen = vi.fn();
      const tab = await openTab({ type: 'workflow', mode: 'edit', onOpen });
      await vi.waitFor(() => expect(tab.qa('.workflow-step')).toHaveLength(1));
      tab.q('[data-role="workflow-name"]').value = 'Flow';
      set(field(tab, 0, 'prompt'), 'Hello');

      tab
        .q('[data-role="workflow-form"]')
        .requestSubmit(tab.q('[data-role="save-run-btn"]'));

      await vi.waitFor(() => expect(onOpen).toHaveBeenCalledOnce());
      const [saved] = await modules.workflowManager.getAllWorkflows();
      expect(onOpen).toHaveBeenCalledWith('workflow', 'run', saved.id);
    });

    it('EditorTab: Then a finished run shows in full what each step wrote', async () => {
      const long = `${'word '.repeat(60)}<b>end</b>`;
      const workflow = await modules.workflowManager.createWorkflow({
        name: 'Flow',
        steps: [
          promptStep({ prompt: 'one' }),
          promptStep({ name: 'Two', outputKey: 'two', prompt: '{previous}' }),
        ],
      });
      chatReplies.push(long, 'final');
      const tab = await openTab({
        type: 'workflow',
        mode: 'run',
        id: workflow.id,
      });

      submit(tab, 'run-form');

      await vi.waitFor(() =>
        expect(tab.q('[data-role="run-result-content"]').textContent).toBe(
          'final'
        )
      );
      const outputs = [...tab.qa('.run-step-output .result-content')];
      expect(outputs.map(({ textContent }) => textContent)).toEqual([long]);
    });
  });

  describe('EditorTab: When parts of a workflow are generated', () => {
    const stepPrompt = (tab, index) =>
      tab.qa('.workflow-step')[index].querySelector('[data-field="prompt"]');
    const generateStep = (tab, index) => {
      const card = tab.qa('.workflow-step')[index];
      card.querySelector('[data-role="generate-step-btn"]').click();
    };

    async function openEditor(steps = 2) {
      const tab = await openTab({ type: 'workflow', mode: 'edit' });
      await vi.waitFor(() => expect(tab.qa('.workflow-step')).toHaveLength(1));
      for (let i = 1; i < steps; i++) {
        tab.q('[data-role="add-step-btn"]').click();
      }
      tab.q('[data-role="workflow-name"]').value = 'Flow';
      return tab;
    }

    it('EditorTab: Then a generated step prompt is written into that step only', async () => {
      const tab = await openEditor();
      chatReplies.push('Compare {previous} with last year.');

      generateStep(tab, 1);

      await vi.waitFor(() =>
        expect(stepPrompt(tab, 1).value).toBe(
          'Compare {previous} with last year.'
        )
      );
      expect(stepPrompt(tab, 0).value).toBe('');
    });

    it('EditorTab: Then the request for a step shows it the result of the step before', async () => {
      const tab = await openEditor();
      chatReplies.push('Done');

      generateStep(tab, 1);

      await vi.waitFor(() => expect(chatRequests).toHaveLength(1));
      expect(chatRequests[0].messages.at(-1).content).toContain(
        '{previous} is the result of step 1'
      );
    });

    it('EditorTab: Then the step’s draft is sent to be developed, and can be had back', async () => {
      const tab = await openEditor();
      const field = stepPrompt(tab, 1);
      modules.textEditing.writeText(field, 'Compare things');
      chatReplies.push('Compare {previous} with last year.');

      generateStep(tab, 1);
      await vi.waitFor(() =>
        expect(field.value).toBe('Compare {previous} with last year.')
      );
      modules.textEditing.undo(field);

      expect(chatRequests[0].messages.at(-1).content).toContain(
        "Draft of this step's prompt:\nCompare things"
      );
      expect(field.value).toBe('Compare things');
    });

    it('EditorTab: Then a step is generated only once the workflow has a name', async () => {
      const tab = await openEditor();
      tab.q('[data-role="workflow-name"]').value = '';

      generateStep(tab, 0);

      await vi.waitFor(() =>
        expect(document.getElementById('toastContainer').textContent).toContain(
          'Give the workflow a name first'
        )
      );
      expect(chatRequests).toHaveLength(0);
    });

    it('EditorTab: Then a generated workflow description can be undone', async () => {
      const tab = await openEditor();
      const description = tab.q('[data-role="workflow-description"]');
      const undoButton = tab.q('[data-role="undo-workflow-description-btn"]');
      description.value = 'Mine';
      chatReplies.push('Use when you need a flow.');

      tab.q('[data-role="generate-workflow-description-btn"]').click();
      await vi.waitFor(() =>
        expect(description.value).toBe('Use when you need a flow.')
      );
      undoButton.click();

      expect(description.value).toBe('Mine');
      expect(undoButton.classList.contains('hidden')).toBe(true);
    });

    it('EditorTab: Then a step that runs a saved template offers nothing to generate', async () => {
      const tab = await openEditor(1);
      const type = tab.q('[data-field="type"]');
      type.value = 'template';
      type.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() =>
        expect(tab.q('[data-field="templateId"]')).not.toBeNull()
      );
      expect(tab.q('[data-role="generate-step-btn"]')).toBeNull();
    });
  });

  describe('EditorTab: When a chat goes on', () => {
    it('EditorTab: Then messages already there are left in place', async () => {
      chatReplies.push('first', 'second');
      const tab = await openTab({
        type: 'chat',
        mode: null,
        prefillInputs: 'hello',
      });
      await vi.waitFor(() => expect(tab.qa('.chat-message')).toHaveLength(2));
      const [earlier] = tab.qa('.chat-message');

      tab.q('[data-role="chat-input"]').value = 'and?';
      submit(tab, 'chat-form');
      await vi.waitFor(() => expect(tab.qa('.chat-message')).toHaveLength(4));

      // The same node, so a screen reader hears only what is new.
      expect(tab.qa('.chat-message')[0]).toBe(earlier);
    });

    async function chatTab() {
      return openTab({ type: 'chat', mode: null });
    }

    function say(tab, text) {
      tab.q('[data-role="chat-input"]').value = text;
      submit(tab, 'chat-form');
    }

    it('EditorTab: Then a reply in Markdown is drawn, and what the user wrote is not', async () => {
      chatReplies.push('**Done**: `x < y`\n\n- one');
      const tab = await chatTab();

      say(tab, '**not bold** <b>');
      await vi.waitFor(() =>
        expect(tab.q('.chat-message--assistant strong')?.textContent).toBe(
          'Done'
        )
      );

      expect(tab.q('.chat-message--assistant code').textContent).toBe('x < y');
      expect(tab.q('.chat-message--assistant li').textContent).toBe('one');
      expect(tab.q('.chat-message--user').textContent).toContain(
        '**not bold** <b>'
      );
      expect(tab.q('.chat-message--user b')).toBeNull();
    });

    it('EditorTab: Then while it waits it says so, and Stop gives the message back', async () => {
      neverAnswer();
      const tab = await chatTab();

      say(tab, 'Take your time');
      await vi.waitFor(() =>
        expect(
          tab.q('[data-role="chat-typing"]').classList.contains('hidden')
        ).toBe(false)
      );
      expect(tab.q('[data-role="chat-send-btn"]').textContent.trim()).toBe(
        'Stop'
      );

      submit(tab, 'chat-form');

      await vi.waitFor(() =>
        expect(tab.q('[data-role="chat-input"]').value).toBe('Take your time')
      );
      expect(tab.qa('.chat-message')).toHaveLength(0);
      expect(
        tab.q('[data-role="chat-typing"]').classList.contains('hidden')
      ).toBe(true);
      expect(tab.q('[data-role="chat-send-btn"]').textContent.trim()).toBe(
        'Send'
      );
      expect(
        tab.q('[data-role="chat-error"]').classList.contains('hidden')
      ).toBe(true);
    });

    it('EditorTab: Then Enter while it waits does not stop it', async () => {
      neverAnswer();
      const tab = await chatTab();
      say(tab, 'Wait');
      await vi.waitFor(() => expect(tab.qa('.chat-message')).toHaveLength(1));

      tab
        .q('[data-role="chat-input"]')
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(tab.q('[data-role="chat-send-btn"]').textContent.trim()).toBe(
        'Stop'
      );
    });

    it('EditorTab: Then a failed reply is said in place, and Try again sends it again', async () => {
      const tab = await chatTab();

      say(tab, 'Hello?');
      await vi.waitFor(() =>
        expect(
          tab.q('[data-role="chat-error"]').classList.contains('hidden')
        ).toBe(false)
      );
      expect(tab.q('[data-role="chat-error-text"]').textContent).toContain(
        'No reply'
      );
      expect(tab.q('[data-role="chat-input"]').value).toBe('Hello?');

      chatReplies.push('Hi!');
      tab.q('[data-role="chat-retry-btn"]').click();

      await vi.waitFor(() =>
        expect(tab.q('.chat-message--assistant')?.textContent).toContain('Hi!')
      );
      expect(
        tab.q('[data-role="chat-error"]').classList.contains('hidden')
      ).toBe(true);
    });

    it('EditorTab: Then a reply can be copied as it was written', async () => {
      chatReplies.push('**Copy** me');
      const write = vi.fn(async () => {});
      vi.stubGlobal('navigator', {
        ...navigator,
        clipboard: { writeText: write },
      });
      const tab = await chatTab();
      say(tab, 'Say something');
      await vi.waitFor(() => expect(tab.q('.chat-copy-btn')).not.toBeNull());

      tab.q('.chat-copy-btn').click();

      await vi.waitFor(() =>
        expect(tab.q('.chat-copy-btn').textContent.trim()).toBe('Copied')
      );
      expect(write).toHaveBeenCalledWith('**Copy** me');
      expect(tab.q('[data-role="chat-announce"]').textContent).toBe('Copied');
      vi.unstubAllGlobals();
    });

    it('EditorTab: Then code in a reply can be copied on its own', async () => {
      chatReplies.push('Here:\n\n```js\nconst x = 1;\n```\n\nDone.');
      const write = vi.fn(async () => {});
      vi.stubGlobal('navigator', {
        ...navigator,
        clipboard: { writeText: write },
      });
      const tab = await chatTab();
      say(tab, 'Some code please');
      await vi.waitFor(() =>
        expect(tab.q('.chat-code-copy-btn')).not.toBeNull()
      );

      tab.q('.chat-code-copy-btn').click();

      await vi.waitFor(() =>
        expect(write).toHaveBeenCalledWith('const x = 1;')
      );
      vi.unstubAllGlobals();
    });

    it('EditorTab: Then Send sits under the message box', async () => {
      const tab = await chatTab();

      const input = tab.q('[data-role="chat-input"]');
      const send = tab.q('[data-role="chat-send-btn"]');
      expect(
        input.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(send.closest('.chat-form-footer')).not.toBeNull();
      expect(input.closest('.chat-form-footer')).toBeNull();
    });
  });
});
