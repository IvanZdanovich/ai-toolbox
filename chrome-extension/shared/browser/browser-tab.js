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
 * where the agent left it.
 *
 * Every page the tab loads, in any frame, is checked before it is requested:
 * a public page can redirect, or navigate by script, to an address on the
 * user's own network, and this tab carries the user's sign-ins. An answer
 * that would be saved as a download is refused, so no page can put a file on
 * the user's disk through it.
 */
export class BrowserTab {
  constructor({ signedIn = false } = {}) {
    this.signedIn = signedIn;
    this.windowId = null;
    this.tabId = null;
    this.session = null;
    this.mainFrameId = null;
    this.blocked = null;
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
    // The page may have tried to leave by script after it loaded.
    if (this.blocked) {
      throw new Error(this.blocked);
    }
  }

  async start() {
    const tab = this.signedIn
      ? await chrome.tabs.create({ url: 'about:blank', active: false })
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
    const { text } = outlinePage(nodes, MAX_OUTLINE_ITEMS);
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
