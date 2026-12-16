import {
  BROWSER_LOAD_TIMEOUT_MS,
  BROWSER_SETTLE_MS,
  MAX_OUTLINE_ITEMS,
} from '../../constraints/agent.constraints.js';
import { sleep } from '../helpers.js';
import { assertPublicUrl } from '../agent/url-policy.js';
import { INCOGNITO_OFF } from '../site-access.js';
import { CdpSession } from './cdp-session.js';
import { outlinePage } from './page-outline.js';
import { chooseOption, clickNode, typeInto } from './page-input.js';

// Controls that take typed text. A native drop-down is a combobox too, but it
// lists its options, and is chosen in with `choose`.
const TYPED_INTO = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);

function isPublic(url) {
  try {
    assertPublicUrl(url);
    return true;
  } catch {
    return false;
  }
}

// What a browser shows rather than saves. Anything else, or anything sent
// as an attachment, would be saved to the user's Downloads folder.
const SHOWN_TYPES =
  /^(text\/|image\/|application\/(xhtml\+xml|xml|json|pdf)\b)/i;

function isDownload(status, headers = []) {
  if (status >= 300 && status < 400) {
    return false;
  }
  const header = (name) =>
    headers.find((h) => h.name.toLowerCase() === name)?.value ?? '';
  const type = header('content-type').trim();
  return (
    /^\s*attachment/i.test(header('content-disposition')) ||
    (type !== '' && !SHOWN_TYPES.test(type))
  );
}

// `promise`, unless `ms` pass or the run is stopped first.
function withDeadline(promise, ms, signal, message) {
  return new Promise((resolve, reject) => {
    const stop = (error) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', aborted);
      reject(error);
    };
    const aborted = () => stop(signal.reason ?? new Error('Cancelled'));
    const timer = setTimeout(() => stop(new Error(message)), ms);
    signal?.addEventListener('abort', aborted, { once: true });
    promise.then((value) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', aborted);
      resolve(value);
    }, stop);
  });
}

/**
 * The tab one agent step works in, never one of the user's, driven only while
 * the step runs.
 *
 * Signed out, the default, it is the one tab of a minimised incognito window,
 * without the user's sign-ins, and `close` closes the window. Signed in, it is
 * a background tab of the user's profile, and `close` detaches and leaves it
 * where the agent left it. `visible`, for the showcase, makes it a signed-in
 * tab brought to the front of the user's window.
 *
 * It reads a page as a numbered outline and acts on the numbered controls
 * with real clicks and typing (page-input.js).
 *
 * Every page the tab loads, in any frame, is checked before it is requested:
 * a public page can redirect, or navigate by script, to an address on the
 * user's own network, and this tab carries the user's sign-ins. An answer
 * that would be saved as a download is refused, so no page can put a file on
 * the user's disk through it.
 */
export class BrowserTab {
  constructor({ signedIn = false, visible = false } = {}) {
    this.signedIn = signedIn || visible;
    this.visible = visible;
    this.windowId = null;
    this.tabId = null;
    this.session = null;
    this.mainFrameId = null;
    this.blocked = null;
    // What the last outline numbered, and what was typed on this page.
    this.refs = new Map();
    this.typed = new Map();
  }

  get isOpen() {
    return Boolean(this.session?.isAttached);
  }

  /** Opens `url` in the agent's tab, making the tab on first use. */
  async open(url, signal) {
    if (this.session?.stoppedByUser) {
      throw new Error(
        'The user stopped AI Toolbox from controlling the browser tab'
      );
    }
    if (!this.isOpen) {
      // Closed by the user, or never opened: start a fresh tab.
      await this.start();
    }

    this.blocked = null;
    // Listening before navigating, so a fast page's load is not missed.
    const loaded = this.session.waitFor(
      'Page.loadEventFired',
      BROWSER_LOAD_TIMEOUT_MS,
      signal
    );
    loaded.catch(() => {});
    const { errorText } = await withDeadline(
      this.session.send('Page.navigate', { url }),
      BROWSER_LOAD_TIMEOUT_MS,
      signal,
      'The page did not answer'
    );
    if (this.blocked) {
      throw new Error(this.blocked);
    }
    if (errorText) {
      throw new Error(`The page did not open: ${errorText}`);
    }
    await loaded;
    await sleep(BROWSER_SETTLE_MS, signal);
    this.refs = new Map();
    this.typed = new Map();
    // The page may have tried to leave by script after it loaded.
    if (this.blocked) {
      throw new Error(this.blocked);
    }
  }

  /** The control numbered `ref` in the last outline. */
  control(ref) {
    const found = this.refs.get(Number(ref));
    if (!found?.node) {
      throw new Error(
        `There is no [${ref}] in the last outline of the page; read the page again for its current numbers`
      );
    }
    return found;
  }

  async click(ref, signal) {
    const { node } = this.control(ref);
    await this.act(() => clickNode(this.session, node), signal);
  }

  async type(ref, text, signal) {
    const control = this.control(ref);
    if (!TYPED_INTO.has(control.role) || control.options) {
      throw new Error(
        control.options
          ? `[${ref}] is a drop-down; choose one of its options with "select"`
          : `[${ref}] is a ${control.role}, not a field to type in`
      );
    }
    if (control.masked) {
      throw new Error('The browser tab does not type into password fields');
    }
    await this.act(() => typeInto(this.session, control.node, text), signal);
    this.typed.set(control.name || `[${ref}]`, text);
  }

  /** Chooses the option labelled `option`, in any case, in drop-down `ref`. */
  async choose(ref, option, signal) {
    const control = this.control(ref);
    if (!control.options) {
      throw new Error(
        `[${ref}] does not list its options; click it, then click the option`
      );
    }
    const label = control.options.find(
      (candidate) => candidate.toLowerCase() === option.trim().toLowerCase()
    );
    if (!label) {
      throw new Error(
        `"${option}" is not an option of [${ref}]; its options are ${control.options.map((o) => `"${o}"`).join(', ')}`
      );
    }
    await this.act(
      () => chooseOption(this.session, control.node, label),
      signal
    );
    const { nodes } = await this.session.send('Accessibility.getFullAXTree');
    const chosen = nodes.find((n) => n.backendDOMNodeId === control.node);
    if (chosen?.value?.value !== label) {
      throw new Error(
        `"${label}" could not be chosen in [${ref}]; click it, then click the option`
      );
    }
    this.typed.set(control.name || `[${ref}]`, label);
  }

  /** What was typed and chosen on the page the tab shows, field by field. */
  typedOnPage() {
    return [...this.typed];
  }

  // Runs one action on the page, then waits as `open` does if it led to
  // another page. Numbers of the old outline no longer hold either way.
  async act(action, signal) {
    this.blocked = null;
    let navigated = false;
    let markLoaded;
    const loaded = new Promise((resolve) => {
      markLoaded = resolve;
    });
    const stopWatching = this.session.on((method, params) => {
      if (
        method === 'Page.frameStartedLoading' &&
        params.frameId === this.mainFrameId
      ) {
        navigated = true;
      } else if (method === 'Page.loadEventFired') {
        markLoaded();
      }
    });
    try {
      await action();
      await sleep(BROWSER_SETTLE_MS, signal);
      if (navigated) {
        await withDeadline(
          loaded,
          BROWSER_LOAD_TIMEOUT_MS,
          signal,
          'slow'
        ).catch((error) => {
          // A page slow to load is read as far as it got.
          if (signal?.aborted) {
            throw error;
          }
        });
        await sleep(BROWSER_SETTLE_MS, signal);
        this.typed = new Map();
      }
    } finally {
      stopWatching();
      this.refs = new Map();
    }
    if (this.blocked) {
      throw new Error(this.blocked);
    }
  }

  async start() {
    const tab = this.signedIn
      ? await chrome.tabs.create({ url: 'about:blank', active: this.visible })
      : await this.openIncognito();
    this.tabId = tab.id;
    this.session = await CdpSession.attach(tab.id);
    this.session.on((method, params) => {
      if (method === 'Fetch.requestPaused') {
        void this.screen(params);
      }
    });
    try {
      await this.session.send('Page.enable');
      const { frameTree } = await this.session.send('Page.getFrameTree');
      this.mainFrameId = frameTree.frame.id;
      // Paused twice: before the request, to check where it goes, and when
      // the answer comes, to check it is a page and not a download.
      await this.session.send('Fetch.enable', {
        patterns: ['Request', 'Response'].map((requestStage) => ({
          urlPattern: '*',
          resourceType: 'Document',
          requestStage,
        })),
      });
    } catch (error) {
      // A tab that is not screened is not used.
      await this.session.detach();
      throw error;
    }
  }

  async openIncognito() {
    if (!(await chrome.extension.isAllowedIncognitoAccess())) {
      throw new Error(INCOGNITO_OFF);
    }
    const window = await chrome.windows.create({
      incognito: true,
      url: 'about:blank',
      focused: false,
      state: 'minimized',
    });
    this.windowId = window.id;
    return window.tabs[0];
  }

  // Lets a page load go on only to a public web address, and only when what
  // comes back is a page. Every paused load must be answered, or the tab
  // waits on it for ever.
  async screen({
    requestId,
    request,
    frameId,
    responseStatusCode,
    responseHeaders,
  }) {
    const answered = responseStatusCode !== undefined;
    const allowed = answered
      ? !isDownload(responseStatusCode, responseHeaders)
      : isPublic(request.url);
    if (!allowed && frameId === this.mainFrameId) {
      this.blocked = answered
        ? 'The page is a file to download, which the browser tab does not save'
        : `The page tried to go to ${request.url}, which is not a public web address, and was stopped`;
    }
    try {
      await this.session.send(
        allowed ? 'Fetch.continueRequest' : 'Fetch.failRequest',
        allowed ? { requestId } : { requestId, errorReason: 'BlockedByClient' }
      );
    } catch {
      // The tab was let go meanwhile; Chrome drops the paused load with it.
    }
  }

  /** The address the tab shows, or '' before anything was opened. */
  async currentUrl() {
    if (!this.isOpen) {
      return '';
    }
    return (await chrome.tabs.get(this.tabId)).url || '';
  }

  /** The page's title, address and outline, as the model reads them. */
  async outline() {
    if (!this.isOpen) {
      throw new Error(
        'No page is open in the browser tab yet; open one with a url first'
      );
    }
    const [{ nodes }, tab] = await Promise.all([
      this.session.send('Accessibility.getFullAXTree'),
      chrome.tabs.get(this.tabId),
    ]);
    const { text, refs } = outlinePage(nodes, MAX_OUTLINE_ITEMS);
    this.refs = refs;
    return { title: tab.title || '', url: tab.url || '', text };
  }

  async close() {
    await this.session?.detach();
    if (this.windowId !== null) {
      const windowId = this.windowId;
      this.windowId = null;
      // Incognito windows share their sign-ins while any is open, so the
      // agent's does not outlive its step.
      await chrome.windows.remove(windowId).catch(() => {});
    }
  }
}
