import historyManager from '../../history-manager.js';
import { sanitizeText } from '../../helpers.js';
import Toast from '../toast.js';
import { formProblemsMethods } from './form-problems.js';
import { templateEditHTML, templateEditMethods } from './template-edit.js';
import { templateGenerateMethods } from './template-generate.js';
import { templateVariablesMethods } from './template-variables.js';
import { templateRunHTML, templateRunMethods } from './template-run.js';
import { workflowEditHTML, workflowEditMethods } from './workflow-edit.js';
import { workflowGenerateMethods } from './workflow-generate.js';
import { workflowStepsMethods } from './workflow-steps-edit.js';
import { runTimelineMethods } from './run-timeline.js';
import { runShowcaseMethods } from './run-showcase.js';
import { workflowRunHTML, workflowRunMethods } from './workflow-run.js';
import { chatSectionHTML, chatMethods } from './chat.js';
import { runConversationMethods } from './run-conversation.js';

let uidCounter = 0;

// A template/workflow editor or runner, or an ad-hoc chat, rendered as one
// <section> that the side panel mounts alongside a nav tab — so several of
// these can be open and switched between at once, instead of one modal
// blocking everything.
//
// Each of the four template/workflow x edit/run combinations is implemented
// in its own file (./template-edit.js, ./template-run.js, ./workflow-edit.js,
// ./workflow-run.js) and mixed onto this prototype below, alongside chat.js
// for the plain chat type, so this file only holds what's shared across all
// of them: lifecycle, DOM helpers, and dispatch by type/mode.
class EditorTab {
  constructor({
    type,
    mode,
    id = null,
    prefillInputs = null,
    entryId = null,
    onTitleChange = null,
    onOpen = null,
  }) {
    this.type = type; // 'template' | 'workflow' | 'chat'
    this.mode = mode; // 'edit' | 'run', unused for 'chat'
    this.id = id;
    // For type 'chat', prefillInputs is the seed message text (if any)
    // rather than an inputs object.
    this.prefillInputs = prefillInputs;
    // For a run: the History entry to reopen it from, with its result and
    // the conversation about it.
    this.entryId = entryId;
    // The History entry of the run shown, which its conversation is kept in.
    this.runEntryId = null;
    this.onTitleChange = onTitleChange;
    // Opens another tab: onOpen(type, mode, id).
    this.onOpen = onOpen;

    this.uid = `editor-tab-${++uidCounter}`;
    this.title = 'Loading…';

    this.currentTemplate = null;
    this.currentWorkflow = null;
    this.workflowDraftSteps = [];
    // What can be undone in each step's fields, which are often redrawn.
    this.stepHistories = new WeakMap();
    this.runController = null;
    // The showcase playing from a finished step, and its end.
    this.showcase = null;
    this.showcasePlaying = null;
    // Set while an interrupted workflow run can be continued.
    this.resume = null;
    this.root = null;

    // Follow-up chat thread shown once a template/workflow run completes.
    this.conversation = [];
    this.chatPending = false;
    this.chatFormBound = false;
  }

  setTitle(text) {
    this.title = text;
    const titleEl = this.root?.querySelector('.editor-tab-title');
    if (titleEl) {
      titleEl.textContent = text;
    }
    this.onTitleChange?.(this);
  }

  // Called when the tab is closed: stops whatever it is waiting for, and lets
  // the code resuming afterwards know not to touch the removed DOM.
  destroy() {
    this.runController?.abort();
    this.showcase?.stop();
    this.chatController?.abort();
    this.stopFollowing?.();
    this.root = null;
  }

  // What is typed into the editor, for telling whether any of it is unsaved.
  formState() {
    return JSON.stringify(
      [...this.qa('input, select, textarea')].map((field) =>
        field.type === 'checkbox' ? field.checked : field.value
      )
    );
  }

  // What reopens this tab as it is once the page has been left: a run with
  // what is typed into it and the result it got, an editor on what it edits,
  // a chat from History. Null for a chat History doesn't have yet.
  restorable() {
    const { type, mode, id } = this;
    if (type === 'chat') {
      return id ? { type, mode, id } : null;
    }
    const form = this.root?.querySelector('form') ?? undefined;
    const inputs =
      mode === 'run' && form
        ? Object.fromEntries(new FormData(form).entries())
        : this.prefillInputs;
    return { type, mode, id, inputs, entryId: this.runEntryId };
  }

  markSaved() {
    this.savedState = this.formState();
  }

  // A chat with nothing said and nothing typed: closing it loses nothing.
  isBlank() {
    return (
      this.type === 'chat' &&
      !this.conversation?.length &&
      !this.root?.querySelector('[data-role="chat-input"]')?.value.trim()
    );
  }

  hasUnsavedChanges() {
    return (
      this.savedState !== undefined &&
      this.root !== null &&
      this.formState() !== this.savedState
    );
  }

  // Runs `save` unless one is already under way, so a double click on Save
  // can't create the same thing twice. Resolves to whether it was saved; `save`
  // returns false when there is something to correct first.
  async saveOnce(save) {
    if (this.saving) {
      return false;
    }
    this.saving = true;
    try {
      // Taken first: anything typed while the save is under way isn't in it.
      const state = this.formState();
      if ((await save()) === false) {
        return false;
      }
      if (this.root) {
        this.savedState = state;
        this.updateEditHeaderActions();
      }
      return true;
    } finally {
      this.saving = false;
    }
  }

  // Not being able to note a run down is no reason to withhold its result.
  // Resolves to the entry, or null.
  async recordRun(...entry) {
    try {
      return await historyManager.addHistoryEntry(...entry);
    } catch (error) {
      console.error('Failed to record the run:', error);
      Toast.show(`This run is not in History: ${error.message}`, 'warning');
      return null;
    }
  }

  showRunning(startBtn, stopBtn, running, label) {
    const stopHadFocus = document.activeElement === stopBtn;
    startBtn.disabled = running;
    startBtn.textContent = label;
    stopBtn.classList.toggle('hidden', !running);
    if (!running && stopHadFocus) {
      startBtn.focus();
    }
  }

  q(selector) {
    return this.root.querySelector(selector);
  }

  qa(selector) {
    return this.root.querySelectorAll(selector);
  }

  render() {
    const section = document.createElement('section');
    section.className = 'section editor-tab-section';
    section.id = this.uid;
    section.setAttribute('role', 'tabpanel');
    section.setAttribute('aria-labelledby', `tab-${this.uid}`);
    section.tabIndex = 0;
    section.innerHTML = this.skeletonHTML();
    this.root = section;

    // Exposed so the opener can wait for it: init() is what fills in the
    // run/edit fields, and anything wanting to focus the first one has to
    // happen after that, not after render().
    this.ready = this.init().catch((error) => {
      if (!this.root) {
        return;
      }
      console.error('Failed to initialize editor tab:', error);
      Toast.show('This tab could not open. Close it and try again.', 'error');
    });

    return section;
  }

  skeletonHTML() {
    const header = `
      <div class="editor-tab-header">
        <h3 class="editor-tab-title">${sanitizeText(this.title)}</h3>
        <div class="editor-tab-actions">
          <button type="button" class="btn btn-secondary btn-small hidden" data-role="editor-edit-btn">
            <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-edit"></use></svg>Edit
          </button>
          <button type="button" class="btn btn-secondary btn-small hidden" data-role="editor-duplicate-btn">
            <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-copy"></use></svg>Duplicate
          </button>
          <button type="button" class="btn btn-secondary btn-small hidden" data-role="editor-export-btn">
            <svg class="icon icon--sm" aria-hidden="true"><use href="#icon-export"></use></svg>Export
          </button>
        </div>
      </div>
    `;

    if (this.type === 'template' && this.mode === 'edit') {
      return header + templateEditHTML(this.uid);
    }
    if (this.type === 'template' && this.mode === 'run') {
      return header + templateRunHTML() + chatSectionHTML();
    }
    if (this.type === 'workflow' && this.mode === 'edit') {
      return header + workflowEditHTML(this.uid);
    }
    if (this.type === 'workflow' && this.mode === 'run') {
      return header + workflowRunHTML() + chatSectionHTML();
    }
    if (this.type === 'chat') {
      return header + chatSectionHTML(null);
    }
    return header + '<p>Unknown editor request.</p>';
  }

  async init() {
    if (this.type === 'template' && this.mode === 'edit') {
      await this.initTemplateEdit();
    } else if (this.type === 'template' && this.mode === 'run') {
      await this.initTemplateRun();
      await this.reopenRun();
    } else if (this.type === 'workflow' && this.mode === 'edit') {
      await this.initWorkflowEdit();
    } else if (this.type === 'workflow' && this.mode === 'run') {
      await this.initWorkflowRun();
      await this.reopenRun();
    } else if (this.type === 'chat') {
      await this.initChatTab(this.prefillInputs);
    } else {
      this.setTitle('Unknown editor request');
    }
  }

  // In a run tab, the way to what is being run.
  offerEdit() {
    const button = this.q('[data-role="editor-edit-btn"]');
    button.classList.remove('hidden');
    button.addEventListener('click', () =>
      this.onOpen?.(this.type, 'edit', this.id)
    );
  }

  // Saves, then opens a run of what was saved if "Save and run" was pressed.
  async handleSave(e, save) {
    e.preventDefault();
    const wantsRun = e.submitter?.dataset.role === 'save-run-btn';
    try {
      const saved = await this.saveOnce(save);
      if (saved && wantsRun) {
        this.onOpen?.(this.type, 'run', this.id);
      }
    } catch (error) {
      console.error(`Failed to save ${this.type}:`, error);
      Toast.show(`Failed to save ${this.type}: ${error.message}`, 'error');
    }
  }

  // Duplicate and Export take what is saved, which may not be what is on screen.
  warnIfUnsaved(done) {
    if (this.hasUnsavedChanges()) {
      Toast.show(
        `${done} the last saved version, without the changes made since.`,
        'warning'
      );
    }
  }

  // Shown once the template/workflow being edited already exists — there is
  // nothing to duplicate or export before the first save. Shared by both
  // edit modes.
  updateEditHeaderActions() {
    const show = Boolean(this.currentTemplate || this.currentWorkflow);
    this.q('[data-role="editor-duplicate-btn"]').classList.toggle(
      'hidden',
      !show
    );
    this.q('[data-role="editor-export-btn"]').classList.toggle('hidden', !show);
  }
}

Object.assign(
  EditorTab.prototype,
  formProblemsMethods,
  templateEditMethods,
  templateGenerateMethods,
  templateVariablesMethods,
  templateRunMethods,
  workflowEditMethods,
  workflowGenerateMethods,
  workflowStepsMethods,
  workflowRunMethods,
  runTimelineMethods,
  runShowcaseMethods,
  chatMethods,
  runConversationMethods
);

export default EditorTab;
