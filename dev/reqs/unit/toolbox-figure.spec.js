/**
 * The toolbox figure: its reactions, its fidgets, its naps and how it wakes,
 * a shaken drop, and leaving.
 * Origin: extension.adr-5.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ToolboxFigure,
  FIDGETS,
  LEAVE_MS,
  STEP_MS,
} from '../../../chrome-extension/shared/components/assistant/toolbox-figure.js';

const SLEEP_AFTER_MS = 90_000;

describe('ToolboxFigure: Given a figure drawn on the page', () => {
  let container;
  let figure;
  const has = (state) => figure.element.classList.contains(state);

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.append(container);
    figure = new ToolboxFigure(container);
  });

  afterEach(() => {
    figure.destroy();
    container.remove();
    vi.useRealTimers();
  });

  describe('ToolboxFigure: When it reacts', () => {
    it('ToolboxFigure: Then the reaction plays once and is gone', () => {
      figure.react('success');
      expect(has('do-success')).toBe(true);

      vi.advanceTimersByTime(1_100);
      expect(has('do-success')).toBe(false);
    });

    it('ToolboxFigure: Then a mood it says is talked and shown', () => {
      figure.say('error');

      expect(has('do-talk')).toBe(true);
      expect(has('do-error')).toBe(true);
    });
  });

  describe('ToolboxFigure: When nothing happens', () => {
    it('ToolboxFigure: Then it nods off after ninety seconds', () => {
      vi.advanceTimersByTime(SLEEP_AFTER_MS - 1);
      expect(has('is-sleeping')).toBe(false);

      vi.advanceTimersByTime(1);
      expect(has('is-sleeping')).toBe(true);
    });

    it('ToolboxFigure: Then its own fidgets do not keep it awake', () => {
      for (let i = 0; i < 4; i += 1) {
        vi.advanceTimersByTime(24_000);
        figure.fidget(() => 0);
      }

      expect(has('is-sleeping')).toBe(true);
    });

    it('ToolboxFigure: Then mid-juggle it waits to nod off until it is done', () => {
      figure.set('is-juggling', true);
      vi.advanceTimersByTime(SLEEP_AFTER_MS);
      expect(has('is-sleeping')).toBe(false);

      figure.set('is-juggling', false);
      vi.advanceTimersByTime(SLEEP_AFTER_MS);
      expect(has('is-sleeping')).toBe(true);
    });
  });

  describe('ToolboxFigure: When it is woken', () => {
    beforeEach(() => vi.advanceTimersByTime(SLEEP_AFTER_MS));

    it('ToolboxFigure: Then something happening wakes it with a yawn', () => {
      figure.say('info');

      expect(has('is-sleeping')).toBe(false);
      expect(has('do-yawn')).toBe(true);
    });

    it('ToolboxFigure: Then stopped mid-step, it finishes the step first', () => {
      figure.walking('right');
      vi.advanceTimersByTime(STEP_MS + 100);
      figure.walking(null);

      expect(has('is-walking')).toBe(true);
      vi.advanceTimersByTime(STEP_MS - 100);
      expect(has('is-walking')).toBe(false);
    });

    it('ToolboxFigure: Then sent on before the step ends, it walks on', () => {
      figure.walking('right');
      vi.advanceTimersByTime(100);
      figure.walking(null);
      figure.walking('left');
      vi.advanceTimersByTime(STEP_MS);

      expect(has('is-walking')).toBe(true);
      expect(has('faces-left')).toBe(true);
    });

    it('ToolboxFigure: Then sent walking, it wakes first', () => {
      figure.walking('left');

      expect(has('is-sleeping')).toBe(false);
      expect(has('faces-left')).toBe(true);
    });
  });

  describe('ToolboxFigure: When it fidgets', () => {
    it('ToolboxFigure: Then it picks one by the randomness it is given', () => {
      figure.fidget(() => 0.99);

      expect(has(`do-${FIDGETS.at(-1)}`)).toBe(true);
    });

    it('ToolboxFigure: Then with a coffee in hand it sips instead', () => {
      figure.set('holds-coffee', true);

      figure.fidget(() => 0);

      expect(has('do-sip')).toBe(true);
      expect(has(`do-${FIDGETS[0]}`)).toBe(false);
    });
  });

  describe('ToolboxFigure: When it is put down', () => {
    it('ToolboxFigure: Then it lands', () => {
      figure.carried(true);
      figure.carried(false);

      expect(has('is-carried')).toBe(false);
      expect(has('do-land')).toBe(true);
    });

    it('ToolboxFigure: Then after a shaking it is dizzy instead', () => {
      figure.carried(true);
      figure.carried(false, { shaken: true });

      expect(has('do-dizzy')).toBe(true);
      expect(has('do-land')).toBe(false);
    });
  });

  describe('ToolboxFigure: When it leaves', () => {
    it('ToolboxFigure: Then it sinks out of sight and no longer nods off', () => {
      figure.leave();
      vi.advanceTimersByTime(SLEEP_AFTER_MS);

      expect(has('is-leaving')).toBe(true);
      expect(has('is-sleeping')).toBe(false);
      expect(LEAVE_MS).toBeGreaterThan(0);
    });
  });
});
