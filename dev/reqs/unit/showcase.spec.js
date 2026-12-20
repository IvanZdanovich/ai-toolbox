/**
 * Showcase — unit.
 *
 * Playing a step's places back in a tab the user watches: in order, slowly
 * enough to read, held while paused, moved on, back or replayed on request,
 * and never clicking what the user has to allow or a link off the places'
 * sites. The tab is doubled, so every case is about the pacing and the rules.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  SHOWCASE_PHASE,
  SHOWCASE_STATE,
  Showcase,
  stopDuration,
} from '../../../chrome-extension/shared/browser/showcase.js';
import {
  SHOWCASE_CLICK_NOTICE_MS,
  SHOWCASE_MAX_STOP_MS,
  SHOWCASE_MIN_STOP_MS,
  SHOWCASE_MS_PER_WORD,
} from '../../../chrome-extension/constraints/agent.constraints.js';

const HOME = 'https://a.test/';
const SETTINGS = 'https://a.test/settings';

// Pages by address, each its outline's controls by number.
const PAGES = {
  [HOME]: new Map([
    [1, { node: 101, role: 'link', name: 'Settings', url: SETTINGS }],
    [2, { node: 102, role: 'link', name: 'Elsewhere', url: 'https://b.test/' }],
  ]),
  [SETTINGS]: new Map([
    [1, { node: 201, role: 'tab', name: 'Privacy' }],
    [2, { node: 202, role: 'button', name: 'Delete account' }],
  ]),
};

function fakeTab() {
  const tab = {
    url: '',
    refs: new Map(),
    session: { isAttached: true, send: vi.fn().mockResolvedValue({}) },
    currentUrl: vi.fn(async () => tab.url),
    open: vi.fn(async (url) => {
      tab.url = url;
    }),
    outline: vi.fn(async () => {
      tab.refs = PAGES[tab.url] ?? new Map();
      return {};
    }),
    control: (ref) => tab.refs.get(ref),
    click: vi.fn(async (ref) => {
      const { url } = tab.refs.get(ref);
      if (url) {
        tab.url = url;
      }
    }),
    close: vi.fn().mockResolvedValue(undefined),
  };
  return tab;
}

const place = (
  url,
  role,
  name,
  { click = false, note = 'Look here.' } = {}
) => ({ url, target: { role, name, nth: 0 }, note, click });

const STAY = stopDuration('Look here.');

describe('Showcase: Given a step’s places to play back', () => {
  let tab;
  let views;
  let showcase;
  let playing;

  const highlighted = () =>
    tab.session.send.mock.calls
      .filter(([method]) => method === 'Overlay.highlightNode')
      .map(([, params]) => params.backendNodeId);
  const last = () => views.at(-1);

  function play(stops) {
    showcase = new Showcase(stops, {
      tab,
      onChange: (view) => views.push(view),
    });
    playing = showcase.play();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    tab = fakeTab();
    views = [];
  });

  afterEach(async () => {
    showcase?.stop();
    await playing;
    vi.useRealTimers();
  });

  describe('Showcase: When it plays', () => {
    beforeEach(async () => {
      play([
        place(HOME, 'link', 'Settings', { click: true }),
        place(SETTINGS, 'tab', 'Privacy'),
      ]);
      await vi.advanceTimersByTimeAsync(0);
    });

    it('Showcase: Then it opens the first place’s page and outlines its control', () => {
      expect(tab.open).toHaveBeenCalledWith(HOME, expect.any(AbortSignal));
      expect(highlighted()).toEqual([101]);
      expect(last()).toMatchObject({
        state: SHOWCASE_STATE.PLAYING,
        phase: SHOWCASE_PHASE.SHOWING,
        index: 0,
        total: 2,
        note: 'Look here.',
      });
    });

    it('Showcase: Then it stays long enough to read the note, says it clicks, and clicks through as the agent did', async () => {
      await vi.advanceTimersByTimeAsync(STAY - 1);
      expect(last().phase).toBe(SHOWCASE_PHASE.SHOWING);

      await vi.advanceTimersByTimeAsync(1);
      expect(last().phase).toBe(SHOWCASE_PHASE.CLICKING);
      expect(tab.click).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(SHOWCASE_CLICK_NOTICE_MS);
      expect(tab.click).toHaveBeenCalledWith(1, expect.any(AbortSignal));
      // The click led to the next place's page, so it is not opened again.
      expect(tab.open).toHaveBeenCalledTimes(1);
      expect(highlighted()).toEqual([101, 201]);
      expect(last()).toMatchObject({ index: 1, note: 'Look here.' });
    });

    it('Showcase: Then at the end the last place stays outlined until the user goes on', async () => {
      await vi.advanceTimersByTimeAsync(
        STAY * 2 + SHOWCASE_CLICK_NOTICE_MS + 60 * 1000
      );

      expect(last()).toMatchObject({ state: SHOWCASE_STATE.DONE, index: 1 });
      expect(tab.close).not.toHaveBeenCalled();
    });
  });

  describe('Showcase: When it is paused on a place', () => {
    beforeEach(async () => {
      play([place(HOME, 'link', 'Settings'), place(HOME, 'link', 'Elsewhere')]);
      await vi.advanceTimersByTimeAsync(STAY / 2);
      showcase.pause();
    });

    it('Showcase: Then it stays there however long it is left', async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);

      expect(last()).toMatchObject({ state: SHOWCASE_STATE.PAUSED, index: 0 });
    });

    it('Showcase: Then going on waits only the time that was left', async () => {
      showcase.resume();

      await vi.advanceTimersByTimeAsync(STAY / 2 - 1);
      expect(last().index).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(last()).toMatchObject({ state: SHOWCASE_STATE.PLAYING, index: 1 });
    });

    it('Showcase: Then Next shows the next place and stays paused', async () => {
      showcase.next();
      await vi.advanceTimersByTimeAsync(60 * 1000);

      expect(last()).toMatchObject({ state: SHOWCASE_STATE.PAUSED, index: 1 });
      expect(highlighted()).toEqual([101, 102]);
    });
  });

  describe('Showcase: When the user goes back a place', () => {
    it('Showcase: Then the place before is shown again, its page opened, and nothing clicked', async () => {
      play([
        place(HOME, 'link', 'Settings', { click: true }),
        place(SETTINGS, 'tab', 'Privacy'),
      ]);
      await vi.advanceTimersByTimeAsync(STAY + SHOWCASE_CLICK_NOTICE_MS);
      expect(last().index).toBe(1);

      showcase.back();
      await vi.advanceTimersByTimeAsync(0);

      expect(last()).toMatchObject({ index: 0, phase: SHOWCASE_PHASE.SHOWING });
      expect(tab.open).toHaveBeenLastCalledWith(HOME, expect.any(AbortSignal));
      expect(tab.click).toHaveBeenCalledTimes(1);
    });
  });

  describe('Showcase: When it has come to the end and is replayed', () => {
    it('Showcase: Then it starts again from the first place', async () => {
      play([place(HOME, 'link', 'Settings')]);
      await vi.advanceTimersByTimeAsync(STAY);
      expect(last().state).toBe(SHOWCASE_STATE.DONE);

      showcase.replay();
      await vi.advanceTimersByTimeAsync(0);

      expect(last()).toMatchObject({
        state: SHOWCASE_STATE.PLAYING,
        phase: SHOWCASE_PHASE.SHOWING,
        index: 0,
      });
      expect(highlighted()).toEqual([101, 101]);
    });
  });

  describe('Showcase: When the user had to allow the click during the run', () => {
    it('Showcase: Then it is left to the user, though its name does not say so', async () => {
      play([
        {
          ...place(SETTINGS, 'tab', 'Privacy', { click: true }),
          asked: true,
        },
      ]);
      await vi.advanceTimersByTimeAsync(STAY + SHOWCASE_CLICK_NOTICE_MS);

      expect(highlighted()).toEqual([201]);
      expect(tab.click).not.toHaveBeenCalled();
    });
  });

  describe('Showcase: When the agent clicked something the user has to allow', () => {
    it('Showcase: Then it is only shown, and left to the user', async () => {
      play([place(SETTINGS, 'button', 'Delete account', { click: true })]);
      await vi.advanceTimersByTimeAsync(0);
      expect(last().leftToUser).toBe(true);

      await vi.advanceTimersByTimeAsync(STAY + SHOWCASE_CLICK_NOTICE_MS);

      expect(tab.click).not.toHaveBeenCalled();
      expect(last().state).toBe(SHOWCASE_STATE.DONE);
    });
  });

  describe('Showcase: When the agent clicked a link to a site none of the places are on', () => {
    it('Showcase: Then it is only shown, not followed', async () => {
      play([place(HOME, 'link', 'Elsewhere', { click: true })]);

      await vi.advanceTimersByTimeAsync(STAY + SHOWCASE_CLICK_NOTICE_MS);

      expect(tab.click).not.toHaveBeenCalled();
    });
  });

  describe('Showcase: When a place’s control is no longer on its page', () => {
    it('Showcase: Then it says so, takes the last outline away, and goes on', async () => {
      play([
        place(HOME, 'link', 'Settings'),
        place(HOME, 'button', 'Gone'),
        place(HOME, 'link', 'Elsewhere'),
      ]);
      await vi.advanceTimersByTimeAsync(STAY);

      expect(last()).toMatchObject({ index: 1, phase: SHOWCASE_PHASE.MISSING });
      expect(tab.session.send).toHaveBeenLastCalledWith(
        'Overlay.hideHighlight'
      );

      await vi.advanceTimersByTimeAsync(STAY);
      expect(last()).toMatchObject({ index: 2, phase: SHOWCASE_PHASE.SHOWING });
    });
  });

  describe('Showcase: When it is stopped', () => {
    it('Showcase: Then the outline is taken away and the tab let go, left open', async () => {
      play([place(HOME, 'link', 'Settings')]);
      await vi.advanceTimersByTimeAsync(0);

      showcase.stop();
      await playing;

      expect(tab.close).toHaveBeenCalledTimes(1);
      expect(last()).toMatchObject({
        state: SHOWCASE_STATE.ENDED,
        error: null,
      });
    });
  });

  describe('Showcase: When a page cannot be opened', () => {
    it('Showcase: Then it ends and says why', async () => {
      tab.open.mockRejectedValue(new Error('The page did not answer'));
      play([place(HOME, 'link', 'Settings')]);

      await playing;

      expect(last()).toMatchObject({
        state: SHOWCASE_STATE.ENDED,
        error: 'The page did not answer',
      });
    });
  });
});

describe('Showcase: Given notes of different lengths', () => {
  describe('Showcase: When the time on a place is worked out', () => {
    it.each([
      ['a short note', 'Here.', SHOWCASE_MIN_STOP_MS],
      [
        'a note of 20 words',
        Array(20).fill('word').join(' '),
        Math.max(20 * SHOWCASE_MS_PER_WORD, SHOWCASE_MIN_STOP_MS),
      ],
      [
        'a very long note',
        Array(200).fill('w').join(' '),
        SHOWCASE_MAX_STOP_MS,
      ],
    ])(
      'Showcase: Then %s gets its reading time, within the bounds',
      (_, note, ms) => {
        expect(stopDuration(note)).toBe(ms);
      }
    );
  });
});
