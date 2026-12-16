import { BROWSER_COMMANDS } from '../../constraints/agent.constraints.js';

const PROTOCOL_VERSION = '1.3';

// The port a page holds open to the service worker while it drives a tab.
// Chrome keeps a tab attached after the page that attached it closes, with
// its "is debugging" bar up and nobody in control. The page cannot detach
// while it unloads, and only the context that attached can detach; so when a
// port drops without saying the tab was let go, the worker closes the tab,
// which ends the session with it.
const HOLD_PORT = 'browser-tab-hold';

// Messages keep the service worker from being stopped while it holds tabs.
const HOLD_PING_MS = 20 * 1000;

// What the model is told when the tab can no longer be driven.
function detachedMessage(reason) {
  return reason === 'canceled_by_user'
    ? 'The user stopped AI Toolbox from controlling the browser tab'
    : 'The browser tab is no longer open';
}

/**
 * The only code that touches chrome.debugger (debugger.boundary.js holds the
 * rest of the extension to that). One session drives one tab, and sends only
 * the commands BROWSER_COMMANDS lists.
 */
export class CdpSession {
  constructor(tabId) {
    this.target = { tabId };
    this.detachedReason = null;
    this.handlers = new Set();
    this.hold = null;
    this.onDetach = (source, reason) => {
      if (source.tabId === tabId) {
        this.detachedReason = reason;
        this.release();
      }
    };
    this.onEvent = (source, method, params) => {
      if (source.tabId !== tabId) {
        return;
      }
      for (const handler of this.handlers) {
        handler(method, params ?? {});
      }
    };
  }

  /** Attaches to the tab. Chrome shows its "is debugging this browser" bar. */
  static async attach(tabId) {
    const session = new CdpSession(tabId);
    await chrome.debugger.attach(session.target, PROTOCOL_VERSION);
    chrome.debugger.onDetach.addListener(session.onDetach);
    chrome.debugger.onEvent.addListener(session.onEvent);
    session.holdTab();
    return session;
  }

  get isAttached() {
    return this.detachedReason === null;
  }

  get stoppedByUser() {
    return this.detachedReason === 'canceled_by_user';
  }

  async send(method, params = {}) {
    if (!BROWSER_COMMANDS.includes(method)) {
      throw new Error(`The browser command ${method} is not allowed`);
    }
    if (!this.isAttached) {
      throw new Error(detachedMessage(this.detachedReason));
    }
    return chrome.debugger.sendCommand(this.target, method, params);
  }

  /** Calls `handler(method, params)` for each event the tab sends; returns a
   * function that stops it. */
  on(handler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /**
   * Resolves to true once the tab reports `event`, or to false after
   * `timeoutMs`: a page that never finishes loading is still read as it is.
   */
  waitFor(event, timeoutMs, signal) {
    return new Promise((resolve, reject) => {
      const done = (result) => {
        clearTimeout(timer);
        off();
        signal?.removeEventListener('abort', aborted);
        result instanceof Error ? reject(result) : resolve(result);
      };
      const off = this.on((method) => method === event && done(true));
      const aborted = () => done(signal.reason ?? new Error('Cancelled'));
      const timer = setTimeout(() => done(false), timeoutMs);
      signal?.addEventListener('abort', aborted, { once: true });
    });
  }

  /** Detaches, which removes Chrome's bar; the tab itself stays open. */
  async detach() {
    if (!this.isAttached) {
      return;
    }
    this.detachedReason = 'closed';
    this.release();
    try {
      await chrome.debugger.detach(this.target);
    } catch {
      // The tab was closed first; there is nothing left to detach from.
    }
  }

  // Tells the service worker which tab this page holds, and holds it again
  // if the worker was stopped and the port dropped with it.
  holdTab() {
    const port = chrome.runtime.connect({ name: HOLD_PORT });
    port.postMessage({ tabId: this.target.tabId });
    const ping = setInterval(
      () => port.postMessage({ ping: true }),
      HOLD_PING_MS
    );
    port.onDisconnect.addListener(() => {
      clearInterval(ping);
      if (this.hold?.port === port && this.isAttached) {
        this.holdTab();
      }
    });
    this.hold = { port, ping };
  }

  release() {
    chrome.debugger.onDetach.removeListener(this.onDetach);
    chrome.debugger.onEvent.removeListener(this.onEvent);
    this.handlers.clear();
    if (this.hold) {
      const { port, ping } = this.hold;
      this.hold = null;
      clearInterval(ping);
      port.postMessage({ released: true });
      port.disconnect();
    }
  }
}

/**
 * Run once by the service worker: when a page goes away while it drives a
 * tab, the worker closes that tab, the only way left to end the session.
 */
export function releaseTabsOfClosedPages() {
  chrome.runtime.onConnect.addListener((port) => {
    // Only the extension's own pages drive tabs, in the side panel or in a
    // tab of their own; a content script, sent from a website, never does.
    const fromOwnPage = port.sender?.url?.startsWith(chrome.runtime.getURL(''));
    if (port.name !== HOLD_PORT || !fromOwnPage) {
      return;
    }
    let tabId = null;
    port.onMessage.addListener((message) => {
      tabId = message.released ? null : (message.tabId ?? tabId);
    });
    port.onDisconnect.addListener(() => {
      if (tabId !== null) {
        chrome.tabs.remove(tabId).catch(() => {});
      }
    });
  });
}
