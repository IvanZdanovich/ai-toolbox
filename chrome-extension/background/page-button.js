import {
  agentRuntime,
  aiService,
  askForSiteAccess,
  entryKey,
  getPageButton,
  giveUpSiteAccess,
  hasSiteAccess,
  markdownHTML,
  pageActionInputs,
  pageActionOpensPanel,
  pageEntries,
  setPageButton,
  sitePattern,
  storage,
  templateForSelection,
  workflowNeedsSites,
  HISTORY_STATUS,
  LIMITS,
  STORAGE_KEYS,
} from '../shared/index.js';
import { PAGE_BUTTON_ITEM } from './selection-menu.js';

/**
 * The worker's side of the button beside selected text (content/page-button.js).
 *
 * The button is put only into pages of the sites the user turned on, and every
 * message from a page is checked against that list again: a page's process can
 * be compromised, and what it asks for costs the user money.
 */

const SCRIPT_ID = 'page-button';
const SCRIPT_FILES = [
  'content/page-layer.js',
  'content/page-card.js',
  'content/page-button.js',
];

const isWebPage = (url) => /^https?:/.test(url ?? '');

// What the card says while an agent step works.
function progressText({ type, step, tool, args }) {
  if (type === 'step-start') {
    return `${step.name}…`;
  }
  if (type === 'tool-call' && tool === 'fetch_url') {
    try {
      return `Reading ${new URL(args.url).hostname}…`;
    } catch {
      return null;
    }
  }
  return null;
}

export class PageButton {
  /** @param worker the background's own runner, which records and opens */
  constructor(worker) {
    this.worker = worker;
    this.syncing = Promise.resolve();
  }

  start() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) =>
      this.answer(request, sender, sendResponse)
    );
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name === SCRIPT_ID) {
        this.serve(port);
      }
    });
    chrome.contextMenus.onClicked.addListener(
      ({ menuItemId, pageUrl }, tab) => {
        if (menuItemId === PAGE_BUTTON_ITEM) {
          this.toggleSite(tab?.url ?? pageUrl).catch((error) =>
            console.error('Failed to change the site:', error)
          );
        }
      }
    );
    storage.onChanged((keys) => {
      if (keys.has(STORAGE_KEYS.PAGE_BUTTON)) {
        void this.sync();
      }
    });
    chrome.permissions.onAdded?.addListener(() => void this.sync());
    chrome.permissions.onRemoved?.addListener(() => void this.sync());
    // An update of the extension drops its registered scripts.
    void this.sync();
  }

  // One at a time: two at once could both register the script, which throws.
  sync() {
    this.syncing = this.syncing
      .then(() => this.registerScript())
      .catch((error) =>
        console.error('Failed to put the button on its sites:', error)
      );
    return this.syncing;
  }

  /** Has Chrome load the button into the pages of its sites, and into those
   * already open. */
  async registerScript() {
    const { sites } = await getPageButton();
    const access = await Promise.all(
      sites.map((site) => hasSiteAccess([site]))
    );
    const matches = sites.filter((_, index) => access[index]);
    const ids = [SCRIPT_ID];

    if ((await chrome.scripting.getRegisteredContentScripts({ ids })).length) {
      await chrome.scripting.unregisterContentScripts({ ids });
    }
    if (matches.length === 0) {
      return;
    }
    await chrome.scripting.registerContentScripts([
      { id: SCRIPT_ID, matches, js: SCRIPT_FILES, runAt: 'document_idle' },
    ]);
    const tabs = await chrome.tabs.query({ url: matches });
    await Promise.allSettled(
      tabs.map(({ id }) =>
        chrome.scripting.executeScript({
          target: { tabId: id },
          files: SCRIPT_FILES,
        })
      )
    );
  }

  /** Turns the button on or off for a page's site, from the right-click menu. */
  async toggleSite(url) {
    if (!isWebPage(url)) {
      this.worker.notify(
        'The button cannot be shown here',
        'It works on web pages only.'
      );
      return;
    }
    const site = sitePattern(url);
    const { hostname } = new URL(url);
    // Before anything is awaited: Chrome asks the user only while it is still
    // handling the click. Nothing is asked when access is there already.
    const allowed = await askForSiteAccess([site]);
    const { sites } = await getPageButton();
    if (sites.includes(site)) {
      await setPageButton({ sites: sites.filter((other) => other !== site) });
      await giveUpSiteAccess(site);
      this.worker.notify(
        `The button is off on ${hostname}`,
        'Turn it on again from the right-click menu.'
      );
    } else if (allowed) {
      await setPageButton({ sites: [...sites, site] });
      await this.sync();
      this.worker.notify(
        `The button is on for ${hostname}`,
        'Select some text there and point at the button beside it.'
      );
    }
  }

  // What the button may do for the page that asks, or null when it is not on
  // for its site.
  async optionsFor({ tab, frameId, url }) {
    if (!tab || frameId !== 0 || !isWebPage(url)) {
      return null;
    }
    const [choices, library] = await Promise.all([
      getPageButton(),
      this.worker.getLibrary(),
    ]);
    return choices.sites.includes(sitePattern(url))
      ? { choices, library, entries: pageEntries(choices, library) }
      : null;
  }

  // Returns true when it answers later, as Chrome asks.
  answer(request, sender, sendResponse) {
    switch (request?.action) {
      case 'pageActions':
        this.listActions(sender)
          .then(sendResponse)
          .catch((error) => {
            console.error('Failed to list the actions:', error);
            sendResponse(null);
          });
        return true;
      case 'openPageAction':
        // At once, while Chrome still counts the click on the page.
        void this.openInPanel(
          request,
          sender,
          this.worker.openSidePanel(sender.tab?.id)
        );
        return false;
      case 'openPageSettings':
        void chrome.tabs.create({
          url: chrome.runtime.getURL(
            'settings/settings.html?view=tab#pageButton'
          ),
        });
        return false;
      default:
        return false;
    }
  }

  async listActions(sender) {
    const options = await this.optionsFor(sender);
    if (!options) {
      return { on: false };
    }
    return {
      on: true,
      css: await this.worker.overlayStyles(),
      maxAround: LIMITS.MAX_TEXT_AROUND_CHARS,
      actions: options.entries.map((entry) => ({
        key: entryKey(entry.type, entry.item.id),
        name: entry.item.name,
        inPanel: pageActionOpensPanel(entry, options.library),
      })),
    };
  }

  async findEntry(key, sender) {
    const options = await this.optionsFor(sender);
    const entry = options?.entries.find(
      ({ type, item }) => entryKey(type, item.id) === key
    );
    return entry ? { ...options, entry } : null;
  }

  async openInPanel({ key, text }, sender, opened) {
    try {
      const found = await this.findEntry(key, sender);
      if (found) {
        const { type, item } = found.entry;
        await this.worker.runTarget(
          { type, id: item.id, inPanel: true },
          String(text ?? ''),
          sender.tab,
          opened
        );
      }
    } catch (error) {
      console.error('Failed to open the action:', error);
    }
  }

  /** Runs one action for a page, which holds the port open while it wants the
   * answer: closing it, or leaving the page, stops the run. */
  serve(port) {
    const controller = new AbortController();
    const post = (message) => {
      if (!controller.signal.aborted) {
        port.postMessage(message);
      }
    };
    let started = false;
    port.onDisconnect.addListener(() => controller.abort());
    port.onMessage.addListener((request) => {
      if (started) {
        return;
      }
      started = true;
      void this.worker.stayAwake(
        this.run(request, port.sender, post, controller.signal).catch(
          (error) => {
            console.error('The action failed:', error);
            post({ type: 'error', message: error.message });
          }
        )
      );
    });
  }

  async run({ key, text, around }, sender, post, signal) {
    const found = await this.findEntry(key, sender);
    if (!found || !String(text ?? '').trim()) {
      throw new Error(
        'This action is no longer on the list. Select the text again.'
      );
    }
    const selected = String(text);
    if (selected.length > LIMITS.MAX_PAGE_SELECTION_CHARS) {
      throw new Error(
        `That is more text than this button takes (${LIMITS.MAX_PAGE_SELECTION_CHARS.toLocaleString('en')} characters). Select less of it, or right-click the selection.`
      );
    }
    const { entry, library, choices } = found;
    const { type, item } = entry;
    if (
      type === 'workflow' &&
      workflowNeedsSites(item) &&
      !(await hasSiteAccess())
    ) {
      post({ type: 'needs-access' });
      return;
    }

    const inputs = pageActionInputs(entry, library, {
      text: selected,
      around: String(around ?? ''),
      language: choices.language,
    });
    const record = (...outcome) =>
      this.worker.recordRun(
        type === 'workflow'
          ? { ...item, name: `${item.name} (workflow)` }
          : item,
        Object.keys(inputs).length > 0 ? inputs : { selected_text: selected },
        ...outcome
      );

    try {
      const { result, duration } = await this.carryOut(entry, inputs, {
        text: selected,
        tabId: sender.tab.id,
        post,
        signal,
      });
      signal.throwIfAborted();
      if (!result.trim()) {
        throw new Error('The AI returned an empty reply. Try again.');
      }
      post({ type: 'result', text: result, html: markdownHTML(result) });
      await record(result, HISTORY_STATUS.COMPLETED, duration);
    } catch (error) {
      if (signal.aborted) {
        await record('', HISTORY_STATUS.CANCELLED);
        return;
      }
      await record('', HISTORY_STATUS.FAILED, 0, error.message);
      throw error;
    }
  }

  async carryOut({ type, item }, inputs, { text, tabId, post, signal }) {
    if (type === 'template') {
      return aiService.processTemplate(
        templateForSelection(item),
        { selected_text: text, ...inputs },
        { signal }
      );
    }
    const { output, duration } = await agentRuntime.runWorkflow(item, inputs, {
      signal,
      page: { tabId },
      onEvent: (event) => {
        const progress = progressText(event);
        if (progress) {
          post({ type: 'progress', text: progress });
        }
      },
    });
    return { result: output, duration };
  }
}
