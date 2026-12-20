/**
 * CDP session — unit.
 *
 * The only door to chrome.debugger: which commands it lets through, what
 * happens once the tab is let go, and how it waits for a page.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  createMockPort,
  installChromeMock,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';
import {
  CdpSession,
  releaseTabsOfClosedPages,
} from '../../../chrome-extension/shared/browser/cdp-session.js';
import { BROWSER_COMMANDS } from '../../../chrome-extension/constraints/agent.constraints.js';

const TAB = 7;

describe('CdpSession: Given a session attached to the agent’s tab', () => {
  let session;
  let sendCommand;

  let ports;

  beforeEach(async () => {
    installChromeMock();
    sendCommand = vi.spyOn(chromeMock.debugger, 'sendCommand');
    ports = [];
    const connect = chromeMock.runtime.connect;
    vi.spyOn(chromeMock.runtime, 'connect').mockImplementation((info) => {
      ports.push(connect(info));
      return ports.at(-1);
    });
    session = await CdpSession.attach(TAB);
  });

  afterEach(async () => {
    await session.detach();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('CdpSession: When a command in BROWSER_COMMANDS is sent', () => {
    it('CdpSession: Then it reaches the tab', async () => {
      await session.send(BROWSER_COMMANDS[0], { a: 1 });

      expect(sendCommand).toHaveBeenCalledWith(
        { tabId: TAB },
        BROWSER_COMMANDS[0],
        { a: 1 }
      );
    });
  });

  describe('CdpSession: When a command outside BROWSER_COMMANDS is sent', () => {
    it.each(['Runtime.evaluate', 'Network.getCookies', 'Storage.getCookies'])(
      'CdpSession: Then %s is refused before it reaches the tab',
      async (method) => {
        await expect(session.send(method)).rejects.toThrow('not allowed');
        expect(sendCommand).not.toHaveBeenCalled();
      }
    );
  });

  describe('CdpSession: When the user presses Cancel on Chrome’s bar', () => {
    it('CdpSession: Then later commands fail saying the user stopped it', async () => {
      chromeMock.debugger.onDetach._trigger({ tabId: TAB }, 'canceled_by_user');

      expect(session.stoppedByUser).toBe(true);
      await expect(session.send(BROWSER_COMMANDS[0])).rejects.toThrow(
        'The user stopped'
      );
    });
  });

  describe('CdpSession: When another tab is let go', () => {
    it('CdpSession: Then this session stays attached', () => {
      chromeMock.debugger.onDetach._trigger({ tabId: 99 }, 'target_closed');

      expect(session.isAttached).toBe(true);
    });
  });

  describe('CdpSession: When it is detached', () => {
    it('CdpSession: Then Chrome lets go of the tab and no listener is left', async () => {
      const detach = vi.spyOn(chromeMock.debugger, 'detach');

      await session.detach();

      expect(detach).toHaveBeenCalledWith({ tabId: TAB });
      expect(chromeMock.debugger.onDetach.hasListener(session.onDetach)).toBe(
        false
      );
      expect(chromeMock.debugger.onEvent.hasListener(session.onEvent)).toBe(
        false
      );
    });
  });

  describe('CdpSession: When it waits for an event the tab sends', () => {
    it('CdpSession: Then it resolves true once the event arrives', async () => {
      const waiting = session.waitFor('Page.loadEventFired', 1000);
      chromeMock.debugger.onEvent._trigger(
        { tabId: TAB },
        'Page.loadEventFired'
      );

      await expect(waiting).resolves.toBe(true);
    });
  });

  describe('CdpSession: When it waits for an event that never comes', () => {
    it('CdpSession: Then it resolves false at the timeout', async () => {
      vi.useFakeTimers();
      const waiting = session.waitFor('Page.loadEventFired', 1000);
      vi.advanceTimersByTime(1000);
      vi.useRealTimers();

      await expect(waiting).resolves.toBe(false);
    });
  });

  describe('CdpSession: When the run is stopped while it waits', () => {
    it('CdpSession: Then the wait ends with the stop', async () => {
      const controller = new AbortController();
      const waiting = session.waitFor(
        'Page.loadEventFired',
        60000,
        controller.signal
      );
      controller.abort(new Error('Stopped'));

      await expect(waiting).rejects.toThrow('Stopped');
    });
  });

  describe('CdpSession: When it attaches', () => {
    it('CdpSession: Then it tells the service worker which tab it holds', () => {
      expect(ports[0].sent).toEqual([{ tabId: TAB }]);
    });
  });

  describe('CdpSession: When it lets go of the tab', () => {
    it('CdpSession: Then it tells the worker so before hanging up', async () => {
      await session.detach();

      expect(ports[0].sent.at(-1)).toEqual({ released: true });
      expect(ports[0].connected).toBe(false);
    });
  });

  describe('CdpSession: When the worker is stopped while the tab is held', () => {
    it('CdpSession: Then it holds the tab again on a new port', () => {
      ports[0]._disconnect();

      expect(ports).toHaveLength(2);
      expect(ports[1].sent).toEqual([{ tabId: TAB }]);
    });
  });
});

describe('CdpSession: Given the service worker watching pages that drive tabs', () => {
  let remove;

  beforeEach(() => {
    installChromeMock();
    remove = vi.spyOn(chromeMock.tabs, 'remove').mockResolvedValue();
    releaseTabsOfClosedPages();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  // The worker's end of a port a page opened.
  const pagePort = (
    sender = { url: chromeMock.runtime.getURL('sidepanel/sidepanel.html') }
  ) => {
    const port = createMockPort('browser-tab-hold');
    port.sender = sender;
    chromeMock.runtime.onConnect._trigger(port);
    return port;
  };

  describe('CdpSession: When an extension page open in a tab closes while it holds one', () => {
    it('CdpSession: Then the worker closes the tab it held', () => {
      const port = pagePort({
        url: chromeMock.runtime.getURL('sidepanel/sidepanel.html'),
        tab: { id: 3 },
      });
      port.onMessage._trigger({ tabId: TAB });

      port._disconnect();

      expect(remove).toHaveBeenCalledWith(TAB);
    });
  });

  describe('CdpSession: When a page closes while it holds a tab', () => {
    it('CdpSession: Then the worker closes that tab, ending the session', () => {
      const port = pagePort();
      port.onMessage._trigger({ tabId: TAB });

      port._disconnect();

      expect(remove).toHaveBeenCalledWith(TAB);
    });
  });

  describe('CdpSession: When a page let go of its tab before closing', () => {
    it('CdpSession: Then the tab is left open', () => {
      const port = pagePort();
      port.onMessage._trigger({ tabId: TAB });
      port.onMessage._trigger({ released: true });

      port._disconnect();

      expect(remove).not.toHaveBeenCalled();
    });
  });

  describe('CdpSession: When a content script opens the same port', () => {
    it('CdpSession: Then it cannot have a tab closed', () => {
      const port = pagePort({ url: 'https://evil.test/', tab: { id: 3 } });
      port.onMessage._trigger({ tabId: TAB });

      port._disconnect();

      expect(remove).not.toHaveBeenCalled();
    });
  });
});
