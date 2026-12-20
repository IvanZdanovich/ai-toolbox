import {
  SHOWCASE_CLICK_NOTICE_MS,
  SHOWCASE_MAX_STOP_MS,
  SHOWCASE_MIN_STOP_MS,
  SHOWCASE_MS_PER_WORD,
} from '../../constraints/agent.constraints.js';
import { assertPublicUrl } from '../agent/url-policy.js';
import { clickNeedsAllowing } from '../agent/browser-tool.js';
import { BrowserTab } from './browser-tab.js';
import { findControl } from './showcase-path.js';
import { hideHighlight, highlightNode } from './page-highlight.js';

export const SHOWCASE_STATE = {
  PLAYING: 'playing',
  PAUSED: 'paused',
  DONE: 'done',
  ENDED: 'ended',
};

// What the showcase is doing at the place it is on.
export const SHOWCASE_PHASE = {
  OPENING: 'opening',
  SHOWING: 'showing',
  MISSING: 'missing',
  CLICKING: 'clicking',
};

/** How long the showcase stays on a place with this note. */
export function stopDuration(note) {
  const words = String(note).split(/\s+/).filter(Boolean).length;
  return Math.min(
    Math.max(words * SHOWCASE_MS_PER_WORD, SHOWCASE_MIN_STOP_MS),
    SHOWCASE_MAX_STOP_MS
  );
}

// The same page, whatever part of it the address points at.
function samePage(a, b) {
  try {
    const [x, y] = [new URL(a), new URL(b)];
    x.hash = '';
    y.hash = '';
    return x.href === y.href;
  } catch {
    return false;
  }
}

/**
 * Plays an agent step's showcase (showcase-path.js) in a tab the user
 * watches: it goes through the places in order, opening each one's page when
 * the tab is not on it, outlines the control, waits long enough for its note
 * to be read, and clicks where the agent clicked to go on. It can be paused,
 * moved on or back, and stopped.
 *
 * It does nothing the agent was not allowed to: it opens only the pages the
 * agent was on, every load still screened by BrowserTab, and it never clicks
 * a control that would ask the user first, or a link to a site none of the
 * places are on. Those it only shows, for the user to do.
 */
export class Showcase {
  constructor(stops, { onChange = () => {}, tab } = {}) {
    this.stops = stops;
    this.onChange = onChange;
    this.tab = tab ?? new BrowserTab({ visible: true });
    this.hosts = new Set(stops.map(({ url }) => new URL(url).host));
    this.controller = new AbortController();
    this.state = SHOWCASE_STATE.PLAYING;
    this.phase = null;
    this.index = 0;
    this.error = null;
    this.leftToUser = false;
    // A place to go to instead of the next one, and a wait cut short.
    this.jump = null;
    this.hurry = false;
    this.waiting = null;
  }

  /** What the player shows. */
  view() {
    return {
      state: this.state,
      phase: this.phase,
      index: Math.min(this.index, this.stops.length - 1),
      total: this.stops.length,
      note: this.stops[Math.min(this.index, this.stops.length - 1)]?.note,
      leftToUser: this.leftToUser,
      error: this.error,
    };
  }

  /** Plays until stopped; resolves once the tab is let go. */
  async play() {
    try {
      while (!this.controller.signal.aborted) {
        if (this.index >= this.stops.length) {
          await this.rest();
        } else {
          await this.present(this.index);
        }
      }
    } catch (error) {
      if (!this.controller.signal.aborted) {
        this.error = error.message;
      }
    } finally {
      this.waiting = null;
      if (this.tab.session) {
        await hideHighlight(this.tab.session).catch(() => {});
      }
      await this.tab.close();
      this.state = SHOWCASE_STATE.ENDED;
      this.update();
    }
  }

  pause() {
    if (this.state === SHOWCASE_STATE.PLAYING) {
      this.state = SHOWCASE_STATE.PAUSED;
      this.waiting?.hold();
      this.update();
    }
  }

  resume() {
    if (this.state === SHOWCASE_STATE.PAUSED) {
      this.state = SHOWCASE_STATE.PLAYING;
      this.waiting?.go();
      this.update();
    }
  }

  /** Goes on from this place now, clicking through it if it clicks. Paused,
   * the showcase stays paused on the next place. */
  next() {
    this.hurry = true;
    this.waiting?.end();
  }

  /** Goes back to the place before, without clicking anything. */
  back() {
    if (this.state === SHOWCASE_STATE.DONE) {
      this.state = SHOWCASE_STATE.PAUSED;
    }
    this.moveTo(Math.max(0, Math.min(this.index, this.stops.length) - 1));
  }

  /** Starts again from the first place. */
  replay() {
    this.state = SHOWCASE_STATE.PLAYING;
    this.moveTo(0);
  }

  stop() {
    this.controller.abort(new Error('Showcase stopped'));
  }

  moveTo(index) {
    this.jump = index;
    this.waiting?.end();
  }

  update() {
    this.onChange(this.view());
  }

  async present(index) {
    const stop = this.stops[index];
    this.jump = null;
    this.hurry = false;
    this.leftToUser = false;
    this.set(SHOWCASE_PHASE.OPENING);
    const ref = await this.reach(stop);
    const clicks = stop.click && ref !== null;
    this.leftToUser = clicks && (stop.asked || !this.mayClick(ref));
    this.set(ref === null ? SHOWCASE_PHASE.MISSING : SHOWCASE_PHASE.SHOWING);
    await this.wait(stopDuration(stop.note));
    if (clicks && !this.leftToUser && this.jump === null) {
      this.set(SHOWCASE_PHASE.CLICKING);
      await this.wait(SHOWCASE_CLICK_NOTICE_MS);
      if (this.jump === null) {
        await this.tab.click(ref, this.controller.signal);
      }
    }
    this.index = this.jump ?? index + 1;
  }

  // At the end: the last place stays outlined until the user goes back,
  // replays or stops.
  async rest() {
    this.jump = null;
    this.state = SHOWCASE_STATE.DONE;
    this.phase = null;
    this.update();
    await this.wait(null);
    this.index = this.jump ?? this.index;
  }

  set(phase) {
    this.phase = phase;
    this.update();
  }

  // Opens the place's page unless the tab is on it, and outlines its
  // control; gives the control's number, or null when the page has none.
  async reach(stop) {
    if (!samePage(await this.tab.currentUrl(), stop.url)) {
      assertPublicUrl(stop.url);
      await this.tab.open(stop.url, this.controller.signal);
    }
    await this.tab.outline();
    const ref = findControl(this.tab.refs, stop.target);
    if (ref === null) {
      await hideHighlight(this.tab.session);
    } else {
      await highlightNode(this.tab.session, this.tab.control(ref).node);
    }
    return ref;
  }

  mayClick(ref) {
    const control = this.tab.control(ref);
    if (clickNeedsAllowing(control)) {
      return false;
    }
    if (control.role !== 'link' || !control.url) {
      return true;
    }
    try {
      assertPublicUrl(control.url);
      return this.hosts.has(new URL(control.url).host);
    } catch {
      return false;
    }
  }

  // Resolves after `ms` of playing, not counting time paused, or at once
  // when moved on, back or to the start; with `ms` null, only then.
  wait(ms) {
    const { signal } = this.controller;
    if (this.hurry || this.jump !== null) {
      this.hurry = false;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      let left = ms;
      let since = 0;
      let timer = null;
      const finish = (settle) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', aborted);
        this.waiting = null;
        this.hurry = false;
        settle();
      };
      const aborted = () => finish(() => reject(signal.reason));
      this.waiting = {
        go: () => {
          if (left !== null && timer === null) {
            since = Date.now();
            timer = setTimeout(() => finish(resolve), left);
          }
        },
        hold: () => {
          if (timer !== null) {
            clearTimeout(timer);
            timer = null;
            left -= Date.now() - since;
          }
        },
        end: () => finish(resolve),
      };
      signal.addEventListener('abort', aborted, { once: true });
      if (this.state === SHOWCASE_STATE.PLAYING) {
        this.waiting.go();
      }
    });
  }
}
