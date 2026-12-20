/**
 * Browser tab — unit.
 *
 * The tab one agent step opens for itself: made in the background, loaded
 * through the debugger session, screened so no page in it reaches anything
 * but the public web, read as an outline, and let go at the end.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  chromeMock,
  installChromeMock,
  uninstallChromeMock,
} from '../support/chrome-api.mock.js';
import {
  BROWSER_LOAD_TIMEOUT_MS,
  BROWSER_SETTLE_MS,
} from '../../../chrome-extension/constraints/agent.constraints.js';
import {
  contactForm,
  signInPage,
} from '../unit-examples/page-outline.examples.js';

// The settle wait is checked by its call, not sat through.
vi.mock('../../../chrome-extension/shared/helpers.js', async (original) => ({
  ...(await original()),
  sleep: vi.fn(),
}));

const { sleep } = await import('../../../chrome-extension/shared/helpers.js');
const { BrowserTab } =
  await import('../../../chrome-extension/shared/browser/browser-tab.js');

const TAB = 11;
const MAIN = 'main-frame';

const pageEvent = (method, params) =>
  chromeMock.debugger.onEvent._trigger({ tabId: TAB }, method, params);

// The tab pauses a page load for the session to screen, as Chrome does with
// the Fetch domain on.
const pausedLoad = (url, frameId = MAIN) =>
  pageEvent('Fetch.requestPaused', {
    requestId: `r-${url}`,
    request: { url },
    frameId,
  });

describe('BrowserTab: Given a signed-in tab that loads pages', () => {
  let tab;
  let create;
  let sendCommand;
  let navigate;

  beforeEach(() => {
    installChromeMock();
    create = vi
      .spyOn(chromeMock.tabs, 'create')
      .mockResolvedValue({ id: TAB, url: 'about:blank' });
    // By default a page answers and loads; a case replaces `navigate`.
    navigate = async () => {
      setTimeout(() => pageEvent('Page.loadEventFired'));
      return { frameId: MAIN };
    };
    sendCommand = vi
      .spyOn(chromeMock.debugger, 'sendCommand')
      .mockImplementation(async (target, method, params) => {
        if (method === 'Page.getFrameTree') {
          return { frameTree: { frame: { id: MAIN } } };
        }
        if (method === 'Page.navigate') {
          return navigate(params);
        }
        if (method === 'Accessibility.getFullAXTree') {
          return { nodes: signInPage };
        }
        return {};
      });
    tab = new BrowserTab({ signedIn: true });
  });

  afterEach(async () => {
    await tab.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  const sent = (method) =>
    sendCommand.mock.calls.filter(([, name]) => name === method);

  describe('BrowserTab: When the first page is opened', () => {
    it('BrowserTab: Then a new background tab is made and none of the user’s is used', async () => {
      await tab.open('https://a.test/');

      expect(create).toHaveBeenCalledWith({
        url: 'about:blank',
        active: false,
      });
      expect(sent('Page.navigate')[0][2]).toEqual({ url: 'https://a.test/' });
    });

    it('BrowserTab: Then a tab made for the showcase is brought to the front, signed in', async () => {
      await tab.close();
      tab = new BrowserTab({ visible: true });

      await tab.open('https://a.test/');

      expect(tab.signedIn).toBe(true);
      expect(create).toHaveBeenCalledWith({
        url: 'about:blank',
        active: true,
      });
    });

    it('BrowserTab: Then every page load, in any frame, is paused before it is sent and when it is answered', async () => {
      await tab.open('https://a.test/');

      expect(sent('Fetch.enable')[0][2]).toEqual({
        patterns: [
          {
            urlPattern: '*',
            resourceType: 'Document',
            requestStage: 'Request',
          },
          {
            urlPattern: '*',
            resourceType: 'Document',
            requestStage: 'Response',
          },
        ],
      });
    });
  });

  describe('BrowserTab: When a page has loaded', () => {
    it('BrowserTab: Then its scripts get BROWSER_SETTLE_MS before it is read', async () => {
      const stop = new AbortController().signal;

      await tab.open('https://a.test/', stop);

      expect(sleep).toHaveBeenCalledWith(BROWSER_SETTLE_MS, stop);
    });
  });

  describe('BrowserTab: When a load to a public address is screened', () => {
    it('BrowserTab: Then it goes on', async () => {
      await tab.open('https://a.test/');

      pausedLoad('https://a.test/next');

      await vi.waitFor(() =>
        expect(sent('Fetch.continueRequest')[0][2]).toEqual({
          requestId: 'r-https://a.test/next',
        })
      );
    });
  });

  describe('BrowserTab: When a load to an address that is not public is screened', () => {
    it.each([
      'http://192.168.1.1/admin',
      'http://localhost:8080/',
      'http://intranet/',
      'file:///etc/passwd',
    ])('BrowserTab: Then the load to %s is failed', async (url) => {
      await tab.open('https://a.test/');

      pausedLoad(url);

      await vi.waitFor(() =>
        expect(sent('Fetch.failRequest')[0][2]).toEqual({
          requestId: `r-${url}`,
          errorReason: 'BlockedByClient',
        })
      );
    });
  });

  describe('BrowserTab: When a public page redirects to the user’s network', () => {
    it('BrowserTab: Then opening fails and names where it tried to go', async () => {
      navigate = async () => {
        pausedLoad('http://192.168.1.1/admin');
        return { frameId: MAIN, errorText: 'net::ERR_BLOCKED_BY_CLIENT' };
      };

      await expect(tab.open('https://a.test/redirect')).rejects.toThrow(
        'The page tried to go to http://192.168.1.1/admin'
      );
    });
  });

  describe('BrowserTab: When a frame inside the page points at the user’s network', () => {
    it('BrowserTab: Then the frame is failed and the page still opens', async () => {
      navigate = async () => {
        pausedLoad('http://192.168.1.1/', 'child-frame');
        setTimeout(() => pageEvent('Page.loadEventFired'));
        return { frameId: MAIN };
      };

      await tab.open('https://a.test/');

      expect(sent('Fetch.failRequest')).toHaveLength(1);
    });
  });

  describe('BrowserTab: When the tab cannot be set up to screen pages', () => {
    it('BrowserTab: Then it is let go rather than used unscreened', async () => {
      const detach = vi.spyOn(chromeMock.debugger, 'detach');
      sendCommand.mockImplementation(async (target, method) => {
        if (method === 'Fetch.enable') {
          throw new Error('Not allowed');
        }
        return { frameTree: { frame: { id: MAIN } } };
      });

      await expect(tab.open('https://a.test/')).rejects.toThrow('Not allowed');
      expect(detach).toHaveBeenCalledWith({ tabId: TAB });
      expect(sent('Page.navigate')).toHaveLength(0);
    });
  });

  // A load paused once its answer came, as Chrome reports it.
  const answeredLoad = (headers, status = 200) =>
    pageEvent('Fetch.requestPaused', {
      requestId: 'answer',
      request: { url: 'https://a.test/file' },
      frameId: MAIN,
      responseStatusCode: status,
      responseHeaders: Object.entries(headers).map(([name, value]) => ({
        name,
        value,
      })),
    });

  describe('BrowserTab: When a page answers with a file to download', () => {
    it.each([
      [{ 'Content-Disposition': 'attachment; filename=x.exe' }],
      [{ 'content-type': 'application/octet-stream' }],
      [{ 'content-type': 'application/zip' }],
    ])('BrowserTab: Then %o is refused and not saved', async (headers) => {
      navigate = async () => {
        answeredLoad(headers);
        return { frameId: MAIN, errorText: 'net::ERR_BLOCKED_BY_CLIENT' };
      };

      await expect(tab.open('https://a.test/file')).rejects.toThrow(
        'a file to download'
      );
      expect(sent('Fetch.failRequest')).toHaveLength(1);
    });
  });

  describe('BrowserTab: When a page answers with something a browser shows', () => {
    it.each([
      [{ 'content-type': 'text/html; charset=utf-8' }],
      [{ 'content-type': 'application/pdf' }],
      [{ 'content-type': 'image/png' }],
      [{}],
    ])('BrowserTab: Then %o goes on', async (headers) => {
      await tab.open('https://a.test/');

      answeredLoad(headers);

      await vi.waitFor(() =>
        expect(sent('Fetch.continueRequest')).toHaveLength(1)
      );
    });

    it('BrowserTab: Then a redirect goes on, to be screened where it leads', async () => {
      await tab.open('https://a.test/');

      answeredLoad({ location: 'https://b.test/' }, 302);

      await vi.waitFor(() =>
        expect(sent('Fetch.continueRequest')).toHaveLength(1)
      );
    });
  });

  describe('BrowserTab: When a page leaves by script for the user’s network after it loaded', () => {
    it('BrowserTab: Then opening fails rather than reading Chrome’s error page', async () => {
      navigate = async () => {
        setTimeout(() => pageEvent('Page.loadEventFired'));
        return { frameId: MAIN };
      };
      sleep.mockImplementationOnce(async () =>
        pausedLoad('http://localhost:8080/')
      );

      await expect(tab.open('https://a.test/')).rejects.toThrow(
        'http://localhost:8080/'
      );
    });
  });

  describe('BrowserTab: When the address never answers', () => {
    it('BrowserTab: Then opening gives up after BROWSER_LOAD_TIMEOUT_MS', async () => {
      vi.useFakeTimers();
      navigate = () => new Promise(() => {});

      const opening = tab.open('https://slow.test/');
      opening.catch(() => {});
      await vi.advanceTimersByTimeAsync(BROWSER_LOAD_TIMEOUT_MS);

      await expect(opening).rejects.toThrow('did not answer');
    });

    it('BrowserTab: Then Stop ends the wait at once', async () => {
      navigate = () => new Promise(() => {});
      const controller = new AbortController();

      const opening = tab.open('https://slow.test/', controller.signal);
      await vi.waitFor(() => expect(sent('Page.navigate')).toHaveLength(1));
      controller.abort(new Error('Stopped'));

      await expect(opening).rejects.toThrow('Stopped');
    });
  });

  describe('BrowserTab: When the address does not exist', () => {
    it('BrowserTab: Then Chrome’s reason is given', async () => {
      navigate = async () => ({ errorText: 'net::ERR_NAME_NOT_RESOLVED' });

      await expect(tab.open('https://nowhere.test/')).rejects.toThrow(
        'net::ERR_NAME_NOT_RESOLVED'
      );
    });
  });

  describe('BrowserTab: When a second page is opened', () => {
    it('BrowserTab: Then it loads in the same tab', async () => {
      await tab.open('https://a.test/');
      await tab.open('https://a.test/two');

      expect(create).toHaveBeenCalledTimes(1);
    });
  });

  describe('BrowserTab: When the open page is outlined', () => {
    it('BrowserTab: Then the title and address come with the outline', async () => {
      await tab.open('https://a.test/');

      const page = await tab.outline();

      expect(page.title).toBe('Mock page');
      expect(page.text).toContain('[4] button "Sign in"');
    });
  });

  describe('BrowserTab: When nothing has been opened yet', () => {
    it('BrowserTab: Then outlining says to open a page first', async () => {
      await expect(tab.outline()).rejects.toThrow('open one with a url first');
    });
  });

  describe('BrowserTab: When the user closed the tab between pages', () => {
    it('BrowserTab: Then the next page opens in a fresh tab', async () => {
      await tab.open('https://a.test/');
      chromeMock.debugger.onDetach._trigger({ tabId: TAB }, 'target_closed');

      await tab.open('https://a.test/two');

      expect(create).toHaveBeenCalledTimes(2);
    });
  });

  describe('BrowserTab: When the user pressed Cancel on Chrome’s bar', () => {
    it('BrowserTab: Then it does not take the tab back', async () => {
      await tab.open('https://a.test/');
      chromeMock.debugger.onDetach._trigger({ tabId: TAB }, 'canceled_by_user');

      await expect(tab.open('https://a.test/two')).rejects.toThrow(
        'The user stopped'
      );
      expect(create).toHaveBeenCalledTimes(1);
    });
  });

  describe('BrowserTab: When the step ends', () => {
    it('BrowserTab: Then the tab is let go and left open', async () => {
      const detach = vi.spyOn(chromeMock.debugger, 'detach');
      const remove = vi.spyOn(chromeMock.tabs, 'remove');
      await tab.open('https://a.test/');

      await tab.close();

      expect(detach).toHaveBeenCalledWith({ tabId: TAB });
      expect(remove).not.toHaveBeenCalled();
    });
  });
});

describe('BrowserTab: Given a step that browses signed out', () => {
  let tab;
  let createWindow;
  let removeWindow;
  let createTab;

  beforeEach(() => {
    installChromeMock();
    createWindow = vi.spyOn(chromeMock.windows, 'create');
    removeWindow = vi.spyOn(chromeMock.windows, 'remove');
    createTab = vi.spyOn(chromeMock.tabs, 'create');
    vi.spyOn(chromeMock.debugger, 'sendCommand').mockImplementation(
      async (target, method) => {
        if (method === 'Page.getFrameTree') {
          return { frameTree: { frame: { id: MAIN } } };
        }
        if (method === 'Page.navigate') {
          setTimeout(() =>
            chromeMock.debugger.onEvent._trigger(target, 'Page.loadEventFired')
          );
        }
        return {};
      }
    );
    tab = new BrowserTab();
  });

  afterEach(async () => {
    await tab.close();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  describe('BrowserTab: When Chrome lets the extension into incognito windows', () => {
    beforeEach(() => {
      vi.spyOn(
        chromeMock.extension,
        'isAllowedIncognitoAccess'
      ).mockResolvedValue(true);
    });

    it('BrowserTab: Then the page opens in a minimised incognito window, not in the user’s profile', async () => {
      await tab.open('https://a.test/');

      expect(createWindow).toHaveBeenCalledWith({
        incognito: true,
        url: 'about:blank',
        focused: false,
        state: 'minimized',
      });
      expect(createTab).not.toHaveBeenCalled();
      expect(tab.tabId).toBe(21);
    });

    it('BrowserTab: Then the window is closed when the step ends, so its session ends with it', async () => {
      await tab.open('https://a.test/');

      await tab.close();

      expect(removeWindow).toHaveBeenCalledWith(2);
    });
  });

  describe('BrowserTab: When Chrome keeps the extension out of incognito windows', () => {
    it('BrowserTab: Then nothing opens, and the user is told where to allow it or to browse signed in', async () => {
      await expect(tab.open('https://a.test/')).rejects.toThrow(
        /Allow in Incognito[^]*Browse signed in/
      );
      expect(createWindow).not.toHaveBeenCalled();
      expect(createTab).not.toHaveBeenCalled();
    });
  });
});

describe('BrowserTab: Given a page whose controls the agent acts on', () => {
  let tab;
  let sendCommand;
  let tree;
  // What Chrome reports as the drop-down's value once a key is typed in it.
  let chosen;

  const pageEvent = (method, params) =>
    chromeMock.debugger.onEvent._trigger({ tabId: TAB }, method, params);

  beforeEach(async () => {
    installChromeMock();
    vi.spyOn(chromeMock.tabs, 'create').mockResolvedValue({ id: TAB });
    tree = signInPage;
    chosen = null;
    sendCommand = vi
      .spyOn(chromeMock.debugger, 'sendCommand')
      .mockImplementation(async (target, method) => {
        switch (method) {
          case 'Page.getFrameTree':
            return { frameTree: { frame: { id: MAIN } } };
          case 'Page.navigate':
            setTimeout(() => pageEvent('Page.loadEventFired'));
            return { frameId: MAIN };
          case 'Accessibility.getFullAXTree':
            return {
              nodes: tree.map((node) =>
                chosen && node.backendDOMNodeId === 40
                  ? { ...node, value: { type: 'string', value: chosen } }
                  : node
              ),
            };
          case 'DOM.getBoxModel':
            return { model: { content: [10, 20, 30, 20, 30, 40, 10, 40] } };
          default:
            return {};
        }
      });
    tab = new BrowserTab({ signedIn: true });
    await tab.open('https://a.test/');
  });

  afterEach(async () => {
    await tab.close();
    vi.restoreAllMocks();
    uninstallChromeMock();
  });

  // The commands sent since the page was read, as [method, params].
  const actions = () =>
    sendCommand.mock.calls
      .map(([, method, params]) => [method, params])
      .filter(([method]) => /^(DOM|Input)\./.test(method));

  describe('BrowserTab: When a control is clicked', () => {
    it('BrowserTab: Then it is scrolled to and clicked in its middle, as a mouse would', async () => {
      await tab.outline();

      await tab.click(4);

      expect(actions()).toEqual([
        ['DOM.scrollIntoViewIfNeeded', { backendNodeId: 70 }],
        ['DOM.getBoxModel', { backendNodeId: 70 }],
        ['Input.dispatchMouseEvent', { type: 'mouseMoved', x: 20, y: 30 }],
        [
          'Input.dispatchMouseEvent',
          { type: 'mousePressed', x: 20, y: 30, button: 'left', clickCount: 1 },
        ],
        [
          'Input.dispatchMouseEvent',
          {
            type: 'mouseReleased',
            x: 20,
            y: 30,
            button: 'left',
            clickCount: 1,
          },
        ],
      ]);
    });

    it('BrowserTab: Then the old numbers no longer hold until the page is read again', async () => {
      await tab.outline();
      await tab.click(4);

      expect(() => tab.control(4)).toThrow('read the page again');
    });
  });

  describe('BrowserTab: When a click starts loading another page', () => {
    it('BrowserTab: Then it waits for that page, and forgets what was typed on the last one', async () => {
      await tab.outline();
      await tab.type(2, 'ada@a.test');
      await tab.outline();
      sleep.mockClear();
      sleep.mockImplementationOnce(async () => {
        pageEvent('Page.frameStartedLoading', { frameId: MAIN });
        setTimeout(() => pageEvent('Page.loadEventFired'));
      });

      await tab.click(4);

      // Once after the click, and once more after the new page loaded.
      expect(sleep).toHaveBeenCalledTimes(2);
      expect(tab.typedOnPage()).toEqual([]);
    });
  });

  describe('BrowserTab: When a field is typed into', () => {
    it('BrowserTab: Then what it held is selected and replaced by the text', async () => {
      await tab.outline();

      await tab.type(2, 'grace@a.test');

      expect(actions()).toEqual([
        ['DOM.focus', { backendNodeId: 50 }],
        [
          'Input.dispatchKeyEvent',
          {
            type: 'rawKeyDown',
            key: 'a',
            code: 'KeyA',
            windowsVirtualKeyCode: 65,
            commands: ['selectAll'],
          },
        ],
        [
          'Input.dispatchKeyEvent',
          { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 },
        ],
        ['Input.insertText', { text: 'grace@a.test' }],
      ]);
      expect(tab.typedOnPage()).toEqual([['Email', 'grace@a.test']]);
    });

    it('BrowserTab: Then typing nothing empties it', async () => {
      await tab.outline();

      await tab.type(2, '');

      expect(actions().at(-2)[1]).toMatchObject({
        type: 'rawKeyDown',
        key: 'Backspace',
      });
    });

    it('BrowserTab: Then a password field is refused', async () => {
      await tab.outline();

      await expect(tab.type(3, 'hunter2')).rejects.toThrow('password fields');
      expect(actions()).toEqual([]);
    });

    it('BrowserTab: Then a control that is not a field is refused', async () => {
      await tab.outline();

      await expect(tab.type(4, 'x')).rejects.toThrow(
        '[4] is a button, not a field to type in'
      );
    });
  });

  describe('BrowserTab: When an option of a drop-down is chosen', () => {
    beforeEach(async () => {
      tree = contactForm;
      await tab.outline();
    });

    it('BrowserTab: Then its label is typed into the drop-down, as a person picks by keyboard', async () => {
      chosen = 'Greece';

      await tab.choose(2, 'greece');

      expect(actions()).toEqual([
        ['DOM.focus', { backendNodeId: 40 }],
        ...[...'Greece'].map((text) => [
          'Input.dispatchKeyEvent',
          { type: 'char', text },
        ]),
      ]);
      expect(tab.typedOnPage()).toEqual([['Country', 'Greece']]);
    });

    it('BrowserTab: Then an option it does not have is refused, and its options are named', async () => {
      await expect(tab.choose(2, 'France')).rejects.toThrow(
        '"France" is not an option of [2]; its options are "Austria", "Germany", "Greece"'
      );
      expect(actions()).toEqual([]);
    });

    it('BrowserTab: Then it fails if the drop-down did not take the option', async () => {
      await expect(tab.choose(2, 'Germany')).rejects.toThrow(
        '"Germany" could not be chosen in [2]'
      );
    });

    it('BrowserTab: Then typing into it is refused in favour of choosing', async () => {
      await expect(tab.type(2, 'Germany')).rejects.toThrow(
        'is a drop-down; choose one of its options with "select"'
      );
    });

    it('BrowserTab: Then a control without listed options is refused', async () => {
      await expect(tab.choose(1, 'x')).rejects.toThrow(
        'does not list its options'
      );
    });
  });
});
