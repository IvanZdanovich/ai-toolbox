/**
 * The toolbox character itself: its drawing and what it is doing. It knows
 * nothing about where it stands or what it says; toolbox-assistant.js moves it
 * and tells it. The drawing, poses cut from the model sheet, is in
 * toolbox-drawing.js. Everything it does is a class on its root, which
 * styles/toolbox.css turns into a pose and a move, so prefers-reduced-motion
 * stops all of it in one place.
 *
 * States last until changed (walking, carried, thinking, sleeping, leaving);
 * reactions play once (talk, success, error, warning, info, land, dizzy,
 * giggle, enter, and the idle FIDGETS). Props for the idle scenes
 * (assistant-scenes.js) are states too: holds-coffee, holds-book, holds-tool,
 * holds-cloth, is-sitting, is-reading, is-inspecting, is-juggling,
 * is-polishing; throw, sip, take, stow, bow and shine are their one-off moves.
 *
 * Only what the user or the page does keeps it awake. Idle moves, its own
 * fidgets and scenes, do not, or it would never nod off; woken, it yawns.
 */

import { FIGURE_HTML } from './toolbox-drawing.js';

// How long each one-off reaction plays, in milliseconds.
const REACTIONS = {
  talk: 1600,
  success: 1100,
  error: 2400,
  warning: 1500,
  info: 1100,
  land: 450,
  dizzy: 2200,
  giggle: 900,
  wave: 1300,
  glance: 1800,
  stretch: 1400,
  tools: 1300,
  tap: 1300,
  yawn: 1500,
  hum: 2400,
  enter: 700,
  throw: 800,
  sip: 1400,
  take: 900,
  stow: 1000,
  bow: 900,
  shine: 1100,
};

/** The idle fidgets, played now and then while nothing is happening. */
export const FIDGETS = [
  'wave',
  'glance',
  'stretch',
  'tools',
  'tap',
  'yawn',
  'hum',
];

// Moves of its own: they do not count as something happening.
const IDLE = new Set([...FIDGETS, 'sip', 'take', 'stow', 'bow', 'shine']);

// It does not nod off in the middle of any of these.
const RESTLESS = [
  'is-thinking',
  'is-walking',
  'is-carried',
  'is-inspecting',
  'is-juggling',
  'is-polishing',
];

/** How long it takes to leave, once turned off, in milliseconds. */
// One step of the walk (toolbox.css): stopped, it finishes the step, so its
// feet come together instead of freezing mid-stride.
export const STEP_MS = 250;

export const LEAVE_MS = 450;

// With nothing happening this long, it nods off.
const SLEEP_AFTER_MS = 90_000;

// How far the pupils travel when following the pointer, in drawing units.
const LOOK_REACH = 1.2;

export class ToolboxFigure {
  constructor(container) {
    container.insertAdjacentHTML('afterbegin', FIGURE_HTML);
    this.element = container.querySelector('.toolbox');
    this.pupils = this.element.querySelector('.tb-pupils');
    this.timers = new Map();
    this.awake();
  }

  set(state, on) {
    this.element.classList.toggle(state, on);
  }

  is(state) {
    return this.element.classList.contains(state);
  }

  // A reaction plays once, from the start even if it is already playing.
  // Unless it is one of its own idle moves, it also wakes it.
  react(name) {
    const className = `do-${name}`;
    clearTimeout(this.timers.get(name));
    this.element.classList.remove(className);
    // Reading layout restarts the animation.
    void this.element.getBoundingClientRect();
    this.element.classList.add(className);
    this.timers.set(
      name,
      setTimeout(
        () => this.element.classList.remove(className),
        REACTIONS[name] ?? REACTIONS.info
      )
    );
    if (!IDLE.has(name)) {
      this.awake();
    }
  }

  /** An idle fidget: a sip with a coffee in hand, else one at random. */
  fidget(random = Math.random) {
    if (this.is('holds-coffee')) {
      this.react('sip');
      return;
    }
    this.react(FIDGETS[Math.floor(random() * FIDGETS.length)]);
  }

  /** A notification of `mood` is being said: it talks, and shows how it feels. */
  say(mood) {
    this.react('talk');
    if (mood in REACTIONS) {
      this.react(mood);
    }
  }

  thinking(on) {
    this.set('is-thinking', on);
    this.awake();
  }

  /** Walking towards the left or the right; null stops. A walk is no
   * activity of itself (scenes walk too), but it is not done asleep. */
  walking(direction) {
    clearTimeout(this.timers.get('walk'));
    if (!direction) {
      const into = (Date.now() - this.walkFrom) % STEP_MS;
      this.timers.set(
        'walk',
        setTimeout(
          () => this.set('is-walking', false),
          into ? STEP_MS - into : 0
        )
      );
      return;
    }
    if (!this.is('is-walking')) {
      this.walkFrom = Date.now();
    }
    this.set('is-walking', true);
    this.set('faces-left', direction === 'left');
    if (this.is('is-sleeping')) {
      this.awake();
    }
  }

  /** Picked up, or put down; put down after a shaking, it is dizzy. */
  carried(on, { shaken = false } = {}) {
    this.set('is-carried', on);
    if (!on) {
      this.react(shaken ? 'dizzy' : 'land');
    }
    this.awake();
  }

  // Anything happening wakes it, with a yawn, and starts the count to its
  // next nap.
  awake() {
    const wasAsleep = this.is('is-sleeping');
    this.set('is-sleeping', false);
    this.dozeLater();
    if (wasAsleep) {
      this.react('yawn');
    }
  }

  dozeLater() {
    clearTimeout(this.timers.get('sleep'));
    this.timers.set(
      'sleep',
      setTimeout(() => {
        if (RESTLESS.some((state) => this.is(state))) {
          this.dozeLater();
        } else {
          this.set('is-sleeping', true);
        }
      }, SLEEP_AFTER_MS)
    );
  }

  /** Turned off: it sinks out of sight, and takes no more clicks. */
  leave() {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.set('is-leaving', true);
  }

  /** Eyes towards a point on the page, from where the figure is. */
  lookAt(x, y) {
    const box = this.element.getBoundingClientRect();
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy) || 1;
    const reach = Math.min(1, distance / 120) * LOOK_REACH;
    const flip = this.is('faces-left') ? -1 : 1;
    this.pupils.style.transform = `translate(${((dx / distance) * reach * flip).toFixed(2)}px, ${((dy / distance) * reach).toFixed(2)}px)`;
  }

  lookAhead() {
    this.pupils.style.transform = '';
  }

  destroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.element.remove();
  }
}
