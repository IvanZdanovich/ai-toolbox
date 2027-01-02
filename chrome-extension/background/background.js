import {
  aiService,
  getQuickAccess,
  historyManager,
  menuEntries,
  opensPanel,
  releaseTabsOfClosedPages,
  requestRun,
  selectionInputs,
  shortcutEntry,
  storage,
  templateForSelection,
  templateManager,
  truncateText,
  workflowManager,
  HISTORY_STATUS,
  STORAGE_KEYS,
} from '../shared/index.js';
import {
  OPEN_PANEL_ITEM,
  SETTINGS_ITEM,
  createSelectionMenu,
  menuTarget,
} from './selection-menu.js';
import { PageButton } from './page-button.js';
import { runShortcut } from './shortcut.js';

// Rebuilt when one of these changes, rather than on every right-click: the
// menu is already on screen by the time a right-click could update it.
const MENU_SOURCES = [
  STORAGE_KEYS.TEMPLATES,
  STORAGE_KEYS.WORKFLOWS,
  STORAGE_KEYS.QUICK_ACCESS,
];

const KEEP_AWAKE_INTERVAL_MS = 20 * 1000;

// content.css as text, read once per worker.
let overlayCss = null;
function overlayStyles() {
  overlayCss ??= fetch(chrome.runtime.getURL('content/content.css'))
    .then((response) => response.text())
    .catch((error) => {
      overlayCss = null;
      throw error;
    });
  return overlayCss;
}

class AIToolboxBackground {
  constructor() {
    this.badgeClearTimer = null;
    // What the keyboard shortcut runs, as `{type, id, inPanel}`, or null for
    // nothing; undefined until worked out with the menu, so that the shortcut
    // can open the panel at once.
    this.shortcutTarget = undefined;
  }

  async init() {
    this.setupEventListeners();
    await this.setupContextMenus();
  }

  setupEventListeners() {
    chrome.runtime.onInstalled.addListener((details) => {
      if (details.reason === 'install') {
        this.showWelcomeNotification();
        // Puts the starters in place, so the right-click menu and the button
        // on pages offer them before the panel is first opened.
        void templateManager.init();
        void workflowManager.init();
      }
    });

    chrome.runtime.onStartup.addListener(() => {
      void this.setupContextMenus();
    });

    storage.onChanged((keys) => {
      if (MENU_SOURCES.some((key) => keys.has(key))) {
        void this.setupContextMenus();
      }
    });

    chrome.contextMenus.onClicked.addListener((info, tab) => {
      this.handleContextMenuClick(info, tab).catch((error) =>
        console.error('Context menu action failed:', error)
      );
    });

    chrome.commands?.onCommand.addListener((command, tab) => {
      runShortcut(this, command, tab).catch((error) =>
        console.error('Shortcut failed:', error)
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
      const [library, choices] = await Promise.all([
        this.getLibrary(),
        getQuickAccess(),
      ]);
      createSelectionMenu(
        menuEntries(choices, library),
        Array.isArray(choices.menu)
      );
      const entry = shortcutEntry(choices, library);
      this.shortcutTarget = entry && {
        type: entry.type,
        id: entry.item.id,
        inPanel: opensPanel(entry),
      };
    } catch (error) {
      console.error('Failed to setup context menus:', error);
    }
  }

  async handleContextMenuClick({ menuItemId, selectionText = '' }, tab) {
    if (menuItemId === OPEN_PANEL_ITEM) {
      await this.openSidePanel(tab.id);
    } else if (menuItemId === SETTINGS_ITEM) {
      await chrome.tabs.create({
        url: chrome.runtime.getURL(
          'settings/settings.html?view=tab#quickAccess'
        ),
      });
    } else {
      const target = menuTarget(menuItemId);
      if (target) {
        await this.runTarget(target, selectionText, tab);
      }
    }
  }

  // `opened` is the panel already opening, if the caller had to start it.
  async runTarget(target, selectedText, tab, opened = null) {
    if (!target.inPanel) {
      await this.stayAwake(this.runOnSelection(target.id, selectedText, tab));
      return;
    }
    // Called before anything is awaited: Chrome only opens the panel while
    // it is still handling the click.
    const opening = opened ?? this.openSidePanel(tab.id);
    await requestRun({
      type: target.type,
      id: target.id,
      selectedText,
      windowId: tab.windowId,
    });
    await opening;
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

    this.setBadge('…', '#2563eb');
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

  overlayStyles() {
    return overlayStyles();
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
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content/page-layer.js', 'content/content.js'],
        });
        // The overlay is drawn in a shadow root, which a stylesheet inserted
        // into the page cannot reach, so it is handed its CSS as text.
        await send({ action: 'useStyles', css: await overlayStyles() });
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

  async getLibrary() {
    const workflows = await storage.getWorkflows().catch((error) => {
      console.error('Failed to get workflows:', error);
      return [];
    });
    return { templates: await this.getTemplates(), workflows };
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

// Registered first, at the top level, so a page that closes while it drives
// a tab always reaches a listener.
releaseTabsOfClosedPages();

const aiToolboxBackground = new AIToolboxBackground();
// Rebuilding the menu catches its own errors.
void aiToolboxBackground.init();
new PageButton(aiToolboxBackground).start();

chrome.runtime.onSuspend?.addListener(() => {
  aiToolboxBackground.cleanup();
});
