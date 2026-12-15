import {
  templateManager,
  workflowManager,
  historyManager,
  aiService,
  storage,
  debounce,
  onRunRequested,
  selectionInputs,
  EVENTS,
} from '../shared/index.js';
import {
  Toast,
  createSearchBox,
  enableTextEditing,
  startAssistant,
} from '../shared/components/index.js';
import { offerBrowserAi } from './browser-ai-hint.js';
import { EditorTabs } from './editor-tabs.js';
import { panelHints } from './assistant-hints.js';
import { clearHistory, copyResult, deleteEntry } from './entry-actions.js';
import { ListView } from './list-view.js';
import { LISTS } from './lists.js';
import { enableArrowKeys, selectTab } from './tab-list.js';
import { toggleFold } from './entry-actions.js';

const pageParams = new URLSearchParams(window.location.search);
const isFullScreen = pageParams.get('view') === 'fullscreen';

class SidePanelApp {
  constructor() {
    this.currentSection = 'templates';
    // The list to come back to when the last editor tab closes.
    this.lastList = 'templates';
    this.templates = [];
    this.workflows = [];
    this.history = [];
    this.settings = null;

    // What each list is narrowed down to.
    this.queries = { templates: '', workflows: '', history: '' };
    this.views = Object.fromEntries(
      Object.entries(LISTS).map(([list, { entryHTML }]) => [
        list,
        new ListView(list, entryHTML),
      ])
    );

    this.editorTabs = new EditorTabs({
      row: document.getElementById('editorTabsRow'),
      content: document.querySelector('.sidepanel-content'),
      onSelect: (uid) => this.switchSection(uid ?? this.lastList),
    });
  }

  async init() {
    try {
      // First, so that Settings can be opened even if nothing else loads.
      this.setupEventListeners();
      const bar = () => document.querySelector('.sidepanel-footer');
      void startAssistant({
        // It stands above the bottom bar, clear of its buttons; it sits on it.
        home: () => ({ right: 12, bottom: bar().offsetHeight + 8 }),
        seat: () => bar().offsetHeight - 16,
        onActivate: () => this.editorTabs.add('chat', null),
        label: 'Toolbox assistant: open a chat',
        hints: () =>
          panelHints(
            this.currentSection,
            this.editorTabs.get(this.currentSection)
          ),
      });

      await Promise.all([
        templateManager.init(),
        workflowManager.init(),
        historyManager.init(),
        aiService.init(),
      ]);
      await Promise.all(Object.keys(LISTS).map((list) => this.load(list)));
      this.settings = await storage.getSettings();

      await this.restoreUIState();
      this.openFromAddress();
      this.setupExternalChangeListener();
      await this.answerRunRequests();
      void offerBrowserAi();
    } catch (error) {
      console.error('Failed to initialize SidePanelApp:', error);
      Toast.show('Failed to initialize application', 'error');
    }
  }

  // Re-reads one list, still narrowed to what is in its search box.
  async load(list) {
    this[list] = await LISTS[list].search(this.queries[list]);
    this.render(list);
  }

  // Templates/workflows can change in another window or on another device, so
  // the lists follow storage rather than only this page's own actions.
  setupExternalChangeListener() {
    const changed = new Set();
    const reload = debounce(async () => {
      const lists = [...changed];
      changed.clear();
      for (const list of lists) {
        try {
          await LISTS[list].manager.refresh();
          await this.load(list);
        } catch (error) {
          console.error(`Failed to reload ${list}:`, error);
        }
      }
    }, 150);

    storage.onChanged((keys) => {
      const lists = Object.keys(LISTS).filter((list) =>
        keys.has(LISTS[list].storageKey)
      );
      if (lists.length > 0) {
        lists.forEach((list) => changed.add(list));
        reload();
      }
    });
  }

  // A right-click on a page can ask for a template that needs more than the
  // selection. The full-screen page leaves those to the panel beside the page.
  async answerRunRequests() {
    if (isFullScreen) {
      return;
    }
    await onRunRequested(async ({ templateId, selectedText }) => {
      const template = await templateManager.getTemplate(templateId);
      this.editorTabs.add(
        'template',
        'run',
        templateId,
        template && selectionInputs(template, selectedText)
      );
    });
  }

  async restoreUIState() {
    try {
      const { last_active_section: section } = await chrome.storage.local.get([
        'last_active_section',
      ]);
      if (Object.hasOwn(LISTS, section ?? '')) {
        // Applied through switchSection rather than assigned: setting
        // currentSection alone left the panel showing Templates while
        // believing it was on the restored section, so the first click on
        // that section's tab was swallowed by switchSection's early return
        // and the panel looked frozen.
        this.switchSection(section);
      }
    } catch (error) {
      console.error('Failed to restore UI state:', error);
      // Keep default section if restore fails
    }
  }

  setupEventListeners() {
    const onClick = (id, handler) =>
      document.getElementById(id).addEventListener('click', handler);

    document.querySelectorAll('.nav-tabs .nav-tab').forEach((tab) => {
      tab.addEventListener('click', () =>
        this.switchSection(tab.dataset.section)
      );
    });
    enableArrowKeys(document.querySelector('.nav-tabs'));
    enableArrowKeys(document.getElementById('editorTabsRow'));

    onClick('settingsBtn', () => this.openSettingsPage());
    onClick('expandBtn', () => this.openFullScreen());
    onClick('newChatBtn', () => this.editorTabs.add('chat', null));
    document
      .getElementById('expandBtn')
      .classList.toggle('hidden', isFullScreen);

    onClick('createTemplateBtn', () => this.editorTabs.add('template', 'edit'));
    onClick('createWorkflowBtn', () => this.editorTabs.add('workflow', 'edit'));
    onClick('clearHistoryBtn', clearHistory);

    Object.keys(LISTS).forEach((list) => {
      this.setupSearchBox(list);
      document
        .getElementById(`${list}List`)
        .addEventListener('click', (e) => this.handleListClick(list, e));
    });
    this.setupManagerEventListeners();

    window.addEventListener('beforeunload', (e) => {
      if (this.editorTabs.hasUnsavedChanges()) {
        e.preventDefault();
      }
    });
  }

  setupSearchBox(list) {
    const { prefix, meta } = LISTS[list];
    createSearchBox({
      input: document.getElementById(`${prefix}Search`),
      dropdown: document.getElementById(`${prefix}SearchDropdown`),
      onSearch: async (query) => {
        this.queries[list] = query.trim();
        await this.load(list);
        return this[list].map((entry) => ({
          id: entry.id,
          title: entry.name ?? entry.templateName,
          meta: meta(entry),
        }));
      },
      onSelect: (id) => this.openEntry(list, id),
      onAsk: (text) => this.editorTabs.add('chat', null, null, text),
    });
  }

  setupManagerEventListeners() {
    const follow = (manager, event, list, message) =>
      manager.on(event, () => {
        this.load(list).catch((error) => {
          console.error(`Failed to reload ${list}:`, error);
        });
        if (message) {
          Toast.show(message, 'success');
        }
      });

    for (const [manager, list, noun, created, updated, deleted] of [
      [
        templateManager,
        'templates',
        'Template',
        EVENTS.TEMPLATE_CREATED,
        EVENTS.TEMPLATE_UPDATED,
        EVENTS.TEMPLATE_DELETED,
      ],
      [
        workflowManager,
        'workflows',
        'Workflow',
        EVENTS.WORKFLOW_CREATED,
        EVENTS.WORKFLOW_UPDATED,
        EVENTS.WORKFLOW_DELETED,
      ],
    ]) {
      follow(manager, created, list, `${noun} created successfully`);
      follow(manager, updated, list, `${noun} updated successfully`);
      follow(manager, deleted, list, `${noun} deleted successfully`);
    }
    follow(historyManager, EVENTS.HISTORY_UPDATED, 'history');
  }

  switchSection(section) {
    if (section === this.currentSection) {
      return;
    }

    this.currentSection = section;
    selectTab(document.querySelector('.nav-tabs'), section);
    selectTab(document.getElementById('editorTabsRow'), section);
    document.querySelectorAll('.section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === section);
    });

    if (Object.hasOwn(LISTS, section)) {
      this.lastList = section;
      // Reopening the panel starts here; editor tabs don't outlive the page.
      chrome.storage.local.set({ last_active_section: section });
      // Brings "5 minutes ago" up to date.
      this.render(section);
    }
  }

  render(list) {
    this.views[list].show(this[list], this.queries[list]);
  }

  // Clicks anywhere on a template or workflow card open it, except beside its
  // edit and delete buttons. Enter on the card's title arrives here as a click.
  async handleListClick(list, e) {
    const id = e.target.closest('[data-id]')?.dataset.id;
    const action = e.target.closest('[data-action]')?.dataset.action;
    const entry = this[list].find((candidate) => candidate.id === id);
    if (!entry) {
      return;
    }

    switch (action) {
      case 'edit':
        this.editorTabs.add(LISTS[list].prefix, 'edit', id);
        break;
      case 'delete':
        await deleteEntry(list, entry);
        break;
      case 'copy':
        await copyResult(entry);
        break;
      case 'rerun':
        await this.openEntry(list, id);
        break;
      case 'continue':
        this.editorTabs.add('chat', null, id);
        break;
      case 'expand':
        toggleFold(e.target.closest('[data-action]'));
        break;
      default:
        if (list !== 'history' && !e.target.closest('.template-card-actions')) {
          await this.openEntry(list, id);
        }
    }
  }

  // Opens the run form for a template or workflow, or for what a history entry
  // ran, filled in with what it ran on.
  async openEntry(list, id) {
    if (list !== 'history') {
      this.editorTabs.add(LISTS[list].prefix, 'run', id);
      return;
    }

    const entry = this.history.find((candidate) => candidate.id === id);
    if (!entry) {
      return;
    }
    const { templateId, templateName, inputs } = entry;
    if (await templateManager.getTemplate(templateId)) {
      this.editorTabs.add('template', 'run', templateId, inputs);
    } else if (await workflowManager.getWorkflow(templateId)) {
      this.editorTabs.add('workflow', 'run', templateId, inputs);
    } else {
      Toast.show(
        `“${templateName}” has been deleted, so it can't be run again`,
        'warning'
      );
    }
  }

  // Opens the side panel UI as a full browser tab, on whatever is open here.
  openFullScreen() {
    const tab = this.editorTabs.get(this.currentSection);
    const params = new URLSearchParams({ view: 'fullscreen' });
    if (tab?.id) {
      params.set('type', tab.type);
      params.set('mode', tab.mode);
      params.set('id', tab.id);
      if (tab.hasUnsavedChanges()) {
        Toast.show(
          'Full screen shows the saved version. Your unsaved changes are still here.',
          'warning'
        );
      }
    }
    chrome.tabs.create({
      url: chrome.runtime.getURL(`sidepanel/sidepanel.html?${params}`),
    });
  }

  // The other end of openFullScreen().
  openFromAddress() {
    const { type, mode, id } = Object.fromEntries(pageParams);
    if (
      isFullScreen &&
      ['template', 'workflow'].includes(type) &&
      ['edit', 'run'].includes(mode) &&
      id
    ) {
      this.editorTabs.add(type, mode, id);
    } else if (isFullScreen && type === 'chat' && id) {
      this.editorTabs.add('chat', null, id);
    }
  }

  // In place of the panel, unless that would close what is open in it: a run
  // that failed over a wrong key can then be continued with the right one.
  openSettingsPage() {
    const url = chrome.runtime.getURL('settings/settings.html');
    if (this.editorTabs.hasWork()) {
      chrome.tabs.create({ url: `${url}?view=tab` });
    } else {
      window.location.href = `${url}${isFullScreen ? '?view=fullscreen' : ''}`;
    }
  }
}

// Initialize the app when the sidepanel loads
document.addEventListener('DOMContentLoaded', () => {
  enableTextEditing();
  // Exposed for debugging
  window.aiToolboxSidePanel = new SidePanelApp();
  // Reports its own failure.
  void window.aiToolboxSidePanel.init();
});
