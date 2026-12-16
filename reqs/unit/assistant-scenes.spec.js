/**
 * The toolbox's idle scenes: coffee, a book on the bottom bar, a tool.
 * Origin: extension.adr-5.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Scenes } from '../../chrome-extension/shared/components/assistant/assistant-scenes.js';

// A doubled figure: its states, and the one-off moves it was asked for.
function doubledFigure() {
  const states = new Set();
  return {
    states,
    set: vi.fn((state, on) => (on ? states.add(state) : states.delete(state))),
    is: (state) => states.has(state),
    react: vi.fn(),
    walking: vi.fn(),
    awake: vi.fn(),
  };
}

const HOME = { x: 250, y: 600 };
const WIDTH = 360;
const SEAT_Y = 640;
// Every walk takes this long, in seconds.
const WALK_S = 1;

describe('AssistantScenes: Given a doubled stage standing at its spot', () => {
  let figure;
  let stage;
  let scenes;
  const moves = [];

  beforeEach(() => {
    vi.useFakeTimers();
    moves.length = 0;
    figure = doubledFigure();
    let at = HOME;
    stage = {
      figure,
      at: () => at,
      width: () => WIDTH,
      walk: vi.fn((point) => {
        at = point;
        moves.push(point);
        return WALK_S;
      }),
      jump: vi.fn((point) => {
        at = point;
      }),
      offstage: (side) => (side === 'left' ? -96 : WIDTH + 20),
      seat: () => SEAT_Y,
    };
    scenes = new Scenes(stage);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('AssistantScenes: When it fetches a coffee', () => {
    it('AssistantScenes: Then it goes out of sight on the nearer side and comes back holding it', async () => {
      const played = scenes.play('coffee');
      await vi.runAllTimersAsync();

      expect(await played).toBe(true);
      expect(moves).toEqual([{ x: WIDTH + 20, y: HOME.y }, HOME]);
      expect(figure.is('holds-coffee')).toBe(true);
    });

    it('AssistantScenes: Then it keeps the cup through a notification', async () => {
      scenes.play('coffee');
      await vi.runAllTimersAsync();

      expect(scenes.activity()).toBe(false);

      expect(figure.is('holds-coffee')).toBe(true);
    });

    it('AssistantScenes: Then touched, it throws the cup away', async () => {
      scenes.play('coffee');
      await vi.runAllTimersAsync();

      expect(scenes.activity({ touched: true })).toBe(true);

      expect(figure.is('holds-coffee')).toBe(false);
      expect(figure.react).toHaveBeenCalledWith('throw');
    });
  });

  describe('AssistantScenes: When it reads a book', () => {
    it('AssistantScenes: Then it sits on the bar to read for ten seconds', async () => {
      scenes.play('book');
      await vi.advanceTimersByTimeAsync(2 * WALK_S * 1000 + 1_800);

      expect(moves.at(-1)).toEqual({ x: HOME.x, y: SEAT_Y });
      expect(figure.is('is-reading')).toBe(true);
      expect(figure.is('holds-book')).toBe(true);

      await vi.advanceTimersByTimeAsync(9_000);
      expect(figure.is('is-reading')).toBe(true);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(figure.is('is-reading')).toBe(false);
    });

    it('AssistantScenes: Then it puts the book away and returns to where it stood', async () => {
      const played = scenes.play('book');
      await vi.runAllTimersAsync();

      expect(await played).toBe(true);
      expect(moves.at(-1)).toEqual(HOME);
      expect(figure.states.size).toBe(0);
    });
  });

  describe('AssistantScenes: When it tinkers with a tool', () => {
    it('AssistantScenes: Then it takes it out, wonders at it, and puts it back', async () => {
      const played = scenes.play('tinker');
      await vi.advanceTimersByTimeAsync(1_000);

      expect(figure.react).toHaveBeenCalledWith('take');
      expect(figure.is('is-inspecting')).toBe(true);

      await vi.runAllTimersAsync();
      expect(await played).toBe(true);
      expect(figure.react).toHaveBeenCalledWith('stow');
      expect(figure.is('holds-tool')).toBe(false);
    });
  });

  describe('AssistantScenes: When something happens mid-scene', () => {
    it('AssistantScenes: Then it drops what it holds and is back at its spot at once', async () => {
      const played = scenes.play('book');
      await vi.advanceTimersByTimeAsync(2 * WALK_S * 1000 + 3_000);

      scenes.activity();

      expect(await played).toBe(false);
      expect(stage.jump).toHaveBeenCalledWith(HOME);
      expect(figure.states.size).toBe(0);
      expect(scenes.playing).toBeNull();
    });
  });

  describe('AssistantScenes: When nothing has happened for a while', () => {
    it('AssistantScenes: Then it is bored after thirty seconds, and not before', () => {
      vi.advanceTimersByTime(29_000);
      expect(scenes.bored()).toBe(false);

      vi.advanceTimersByTime(1_000);
      expect(scenes.bored()).toBe(true);

      scenes.activity();
      expect(scenes.bored()).toBe(false);
    });

    it('AssistantScenes: Then it plays one scene at a time', async () => {
      scenes.play('tinker');

      expect(await scenes.play('coffee')).toBe(false);
    });
  });
});
