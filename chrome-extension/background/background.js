import {
  aiService,
  historyManager,
  needsMoreThanSelection,
  requestRun,
  selectionInputs,
  storage,
  templateForSelection,
  templateManager,
  truncateText,
  HISTORY_STATUS,
  STORAGE_KEYS,
} from '../shared/index.js';
import { MAX_MENU_TEMPLATES } from '../constraints/template.constraints.js';

// Menu item ids say what a click does, because opening the side panel has to
// happen at once — before there is time to look the template up.
const RUN_ITEM = 'template-';
const FORM_ITEM = 'form-';

const KEEP_AWAKE_INTERVAL_MS = 20 * 1000;

class AIToolboxBackground {
  constructor() {
    this.badgeClearTimer = null;
  }

  async init() {
    this.setupEventListeners();
    await this.setupContextMenus();
  }

  setupEventListeners() {
    chrome.runtime.onInstalled.addListener((details) => {
      if (details.reason === 'install') {
        this.showWelcomeNotification();
        // Puts the starter templates in place, so the right-click menu offers
        // them before the panel is first opened.
        void templateManager.init();
      }
    });

    chrome.runtime.onStartup.addListener(() => {
      void this.setupContextMenus();
    });

    // Rebuilt when the templates change rather than on every right-click: the
    // menu is already on screen by the time a right-click could update it.
    storage.onChanged((keys) => {
      if (keys.has(STORAGE_KEYS.TEMPLATES)) {
        void this.setupContextMenus();
      }
    });

    chrome.contextMenus.onClicked.addListener((info, tab) => {
      this.handleContextMenuClick(info, tab).catch((error) =>
        console.error('Context menu action failed:', error)
      );
    });

    // Side panel integration
    chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true });
  }

  showWelcomeNotification() {
    if (chrome.notifications) {
      chrome.notifications
        .create('welcome', {
          type: 'basic',
          // Must be absolute: a relative path resolves against the service
          // worker's own directory (/background/), where the icon isn't, and
          // the notification fails with "Unable to download all specified
          // images".
          iconUrl: chrome.runtime.getURL('icons/icon-48.png'),
          title: 'AI Toolbox is ready',
          message:
            'Select text on any page and right-click it, or click the toolbar icon to open your templates.',
        })
        .catch((error) => {
          // A welcome notification is never worth an unhandled rejection.
          console.warn('Welcome notification could not be shown:', error);
        });
    }
  }

  // Rebuilds are serialized: the boolean guard used to be checked only after
  // removeAll() had already run, so two overlapping calls could wipe each
  // other's menus mid-creation or throw duplicate-id errors.
  async setupContextMenus() {
    const rebuild = () => this.rebuildContextMenus();
    this.contextMenuQueue = (this.contextMenuQueue || Promise.resolve()).then(
      rebuild,
      rebuild
    );
    return this.contextMenuQueue;
  }

  async rebuildContextMenus() {
    try {
      // Clear existing menus and wait for completion
      await chrome.contextMenus.removeAll();

      chrome.contextMenus.create({
        id: 'ai-toolbox-main',
        title: 'AI Toolbox',
        contexts: ['selection'],
      });

      chrome.contextMenus.create({
        id: 'ai-toolbox-separator',
        type: 'separator',
        parentId: 'ai-toolbox-main',
        contexts: ['selection'],
      });

      const templates = await this.getTemplates();

      if (templates.length === 0) {
        chrome.contextMenus.create({
          id: 'no-templates',
          title: 'No templates available',
          parentId: 'ai-toolbox-main',
          contexts: ['selection'],
          enabled: false,
        });
      } else {
        templates.slice(0, MAX_MENU_TEMPLATES).forEach((template) => {
          const needsForm = needsMoreThanSelection(template);
          chrome.contextMenus.create({
            id: `${needsForm ? FORM_ITEM : RUN_ITEM}${template.id}`,
            // The ellipsis is the usual sign of more to fill in first.
            title: `Run “${template.name}”${needsForm ? '…' : ''}`,
            parentId: 'ai-toolbox-main',
            contexts: ['selection'],
          });
        });

        if (templates.length > MAX_MENU_TEMPLATES) {
          chrome.contextMenus.create({
            id: 'more-templates',
            title: `${templates.length - MAX_MENU_TEMPLATES} more in the side panel`,
            parentId: 'ai-toolbox-main',
            contexts: ['selection'],
            enabled: false,
          });
        }
      }

      chrome.contextMenus.create({
        id: 'open-popup',
        title: 'Open AI Toolbox',
        parentId: 'ai-toolbox-main',
        contexts: ['selection'],
      });
    } catch (error) {
      console.error('Failed to setup context menus:', error);
    }
  }

  async handleContextMenuClick({ menuItemId, selectionText = '' }, tab) {
    const id = String(menuItemId);

    if (id === 'open-popup') {
      await this.openSidePanel(tab.id);
    } else if (id.startsWith(FORM_ITEM)) {
      // Called before anything is awaited: Chrome only opens the panel while
      // it is still handling the click.
      const opened = this.openSidePanel(tab.id);
      await requestRun({
        templateId: id.slice(FORM_ITEM.length),
        selectedText: selectionText,
        windowId: tab.windowId,
      });
      await opened;
    } else if (id.startsWith(RUN_ITEM)) {
      await this.stayAwake(
        this.runOnSelection(id.slice(RUN_ITEM.length), selectionText, tab)
      );
    }
  }

  // Chrome stops a worker that has been idle for 30 seconds, and waiting for a
  // reply counts as idle; a slow model would lose the run without a trace. Any
  // extension API call starts those 30 seconds over.
  async stayAwake(work) {
    const timer = setInterval(
      () => chrome.runtime.getPlatformInfo(),
      KEEP_AWAKE_INTERVAL_MS
    );
    try {
      return await work;
    } finally {
      clearInterval(timer);
    }
  }

  async runOnSelection(templateId, selectedText, tab) {
    const show = await this.overlayIn(tab?.id);
    const template = await this.getTemplate(templateId);
    if (!template) {
      await show({ action: 'showError', message: 'Template not found' });
      return;
    }

    const { name } = template;
    const inputs = selectionInputs(template, selectedText);
    const shown = { template: { name }, selectedText };

    this.setBadge('⚙️', '#2563eb');
    await show({ ...shown, action: 'showProcessingOverlay' });

    try {
      const { result, duration } = await aiService.processTemplate(
        templateForSelection(template),
        { selected_text: selectedText, ...inputs }
      );
      await this.recordRun(
        template,
        Object.keys(inputs).length > 0
          ? inputs
          : { selected_text: selectedText },
        result,
        HISTORY_STATUS.COMPLETED,
        duration
      );

      this.setBadge('✓', '#059669');
      this.clearBadgeAfter(3000);
      if (!(await show({ ...shown, action: 'showResultOverlay', result }))) {
        this.notify(
          `“${name}” is done`,
          `${truncateText(result, 150)}\n\nThe full result is in AI Toolbox, under History.`
        );
      }
    } catch (error) {
      console.error('Failed to process template:', error);
      await this.recordRun(
        template,
        inputs,
        '',
        HISTORY_STATUS.FAILED,
        0,
        error.message
      );

      this.setBadge('✗', '#dc2626');
      this.clearBadgeAfter(5000);
      const message = error.message;
      if (
        !(await show({ ...shown, action: 'showErrorOverlay', error: message }))
      ) {
        this.notify(`“${name}” failed`, message);
      }
    }
  }

  // Resolves to a function that sends the page a message for its overlay and
  // reports whether it got there. Some pages take no scripts (chrome://, the
  // Web Store), and any page can be closed or left before the reply is in.
  async overlayIn(tabId) {
    const send = async (message) => {
      try {
        await chrome.tabs.sendMessage(tabId, message);
        return true;
      } catch {
        return false;
      }
    };

    if (!(await send({ action: 'ping' }))) {
      const target = { tabId };
      try {
        await Promise.all([
          chrome.scripting.insertCSS({
            target,
            files: ['content/content.css'],
          }),
          chrome.scripting.executeScript({
            target,
            files: ['content/content.js'],
          }),
        ]);
      } catch (error) {
        console.warn('This page takes no overlay:', error);
      }
    }
    return send;
  }

  async recordRun(template, ...run) {
    try {
      // The panel may have changed the history since this worker last read it.
      await historyManager.refresh();
      await historyManager.addHistoryEntry(template.id, template.name, ...run);
    } catch (error) {
      console.error('Failed to record the run:', error);
    }
  }

  notify(title, message) {
    chrome.notifications
      .create({
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon-48.png'),
        title,
        message,
      })
      .catch((error) => {
        console.warn('Notification could not be shown:', error);
      });
  }

  async getTemplates() {
    try {
      return await storage.getTemplates();
    } catch (error) {
      console.error('Failed to get templates:', error);
      return [];
    }
  }

  async getTemplate(templateId) {
    const templates = await this.getTemplates();
    return templates.find((t) => t.id === templateId);
  }

  setBadge(text, color) {
    // A new badge supersedes any pending clear, so a slow earlier operation
    // can't wipe the badge belonging to the one currently in flight.
    clearTimeout(this.badgeClearTimer);
    this.badgeClearTimer = null;

    if (chrome.action) {
      chrome.action.setBadgeText({ text });

      // Only set badge background color if a valid color is provided
      if (color && color.trim() !== '') {
        chrome.action.setBadgeBackgroundColor({ color });
      }
    }
  }

  clearBadgeAfter(ms) {
    clearTimeout(this.badgeClearTimer);
    this.badgeClearTimer = setTimeout(() => {
      this.badgeClearTimer = null;
      if (chrome.action) {
        chrome.action.setBadgeText({ text: '' });
      }
    }, ms);
  }

  async openSidePanel(tabId) {
    try {
      if (chrome.sidePanel && chrome.sidePanel.open) {
        await chrome.sidePanel.open({ tabId });
      } else {
        console.warn('Side panel API not available');
      }
    } catch (error) {
      console.error('Failed to open side panel:', error);
    }
  }

  cleanup() {
    clearTimeout(this.badgeClearTimer);
    this.setBadge('', '');
  }
}

const aiToolboxBackground = new AIToolboxBackground();
// Rebuilding the menu catches its own errors.
void aiToolboxBackground.init();

chrome.runtime.onSuspend?.addListener(() => {
  aiToolboxBackground.cleanup();
});
