/**
 * The toolbox character itself: its drawing and what it is doing. It knows
 * nothing about where it stands or what it says; toolbox-assistant.js moves it
 * and tells it. Everything it does is a class on the <svg>, animated in
 * components.css, so prefers-reduced-motion stops all of it in one place.
 *
 * States last until changed (walking, carried, thinking, sleeping); reactions
 * play once (talk, success, error, warning, info, land, giggle, enter, and the
 * idle FIDGETS). Props for the idle scenes (assistant-scenes.js) are states
 * too: holds-coffee, holds-book, holds-tool, is-sitting, is-reading,
 * is-inspecting; throw, take and stow are their one-off moves.
 */

const FIGURE_SVG = `
<svg class="toolbox" viewBox="0 0 64 72" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="tb-box-shade" x1="0" y1="0" x2="0" y2="1">
      <stop class="tb-shade-top" offset="0" />
      <stop class="tb-shade-bottom" offset="1" />
    </linearGradient>
  </defs>
  <g class="tb-effects">
    <text class="tb-question" x="50" y="20">?</text>
    <g class="tb-hearts">
      <path d="M12 14c-2-2.6-5.5-1-4.4 1.6.6 1.4 2.6 2.8 4.4 4 1.8-1.2 3.8-2.6 4.4-4 1.1-2.6-2.4-4.2-4.4-1.6z" />
      <path d="M52 6c-1.4-1.8-3.8-.7-3 1.1.4 1 1.8 1.9 3 2.7 1.2-.8 2.6-1.7 3-2.7.8-1.8-1.6-2.9-3-1.1z" />
    </g>
    <g class="tb-thought">
      <circle cx="40" cy="25" r="1.6" />
      <circle cx="44" cy="20" r="2.4" />
      <ellipse cx="51" cy="10" rx="11" ry="8" />
      <g class="tb-thought-dots">
        <circle cx="46" cy="10" r="1.5" />
        <circle cx="51" cy="10" r="1.5" />
        <circle cx="56" cy="10" r="1.5" />
      </g>
    </g>
    <g class="tb-zzz">
      <text x="44" y="18">z</text>
      <text x="50" y="11">z</text>
      <text x="56" y="5">Z</text>
    </g>
    <g class="tb-alert">
      <circle cx="51" cy="11" r="8" />
      <path d="M51 6.5v5.5" />
      <circle class="tb-alert-dot" cx="51" cy="15.2" r="1.2" />
    </g>
    <g class="tb-sparkles">
      <path d="M10 10l1.3 3.7 3.7 1.3-3.7 1.3-1.3 3.7-1.3-3.7-3.7-1.3 3.7-1.3z" />
      <path d="M55 4l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" />
      <path d="M58 22l0.8 2 2 0.8-2 0.8-0.8 2-0.8-2-2-0.8 2-0.8z" />
    </g>
  </g>
  <g class="tb-walker">
    <g class="tb-shadow"><ellipse cx="32" cy="69.5" rx="17" ry="2.2" /></g>
    <g class="tb-leg tb-leg-left">
      <path d="M25 58v6" />
      <ellipse class="tb-foot" cx="23.5" cy="66" rx="4.2" ry="2.3" />
    </g>
    <g class="tb-leg tb-leg-right">
      <path d="M39 58v6" />
      <ellipse class="tb-foot" cx="40.5" cy="66" rx="4.2" ry="2.3" />
    </g>
    <g class="tb-body">
      <path class="tb-handle" d="M24 29v-3.5a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4V29" />
      <g class="tb-tools">
        <path class="tb-wrench" d="M20 30l4-12m-3.2 0.6l5.6 2" />
        <path class="tb-screwdriver" d="M43 30l3-11" />
        <rect class="tb-screwdriver-grip" x="44.6" y="14.5" width="3.6" height="6" rx="1.4" transform="rotate(15 46.4 17.5)" />
      </g>
      <rect class="tb-box" x="10" y="33" width="44" height="26" rx="6" />
      <rect class="tb-stripe" x="10" y="51" width="44" height="3.2" />
      <path class="tb-shine" d="M14 38v8" />
      <g class="tb-bolts">
        <circle cx="13.5" cy="56.5" r="1" />
        <circle cx="50.5" cy="56.5" r="1" />
      </g>
      <g class="tb-lid">
        <rect x="9" y="27.5" width="46" height="8.5" rx="3.5" />
        <path class="tb-lid-shine" d="M13 30h14" />
        <rect class="tb-hinge" x="8" y="31" width="3.4" height="4" rx="1" />
      </g>
      <rect class="tb-latch" x="28.5" y="32" width="7" height="5.5" rx="1.6" />
      <g class="tb-face">
        <path class="tb-brow tb-brow-left" d="M19.5 38.8q3.5-1.6 7 0" />
        <path class="tb-brow tb-brow-right" d="M37.5 38.8q3.5-1.6 7 0" />
        <ellipse class="tb-eye" cx="23" cy="44" rx="3.6" ry="4.2" />
        <ellipse class="tb-eye" cx="41" cy="44" rx="3.6" ry="4.2" />
        <g class="tb-pupils">
          <circle cx="23.5" cy="44.5" r="1.9" />
          <circle cx="41.5" cy="44.5" r="1.9" />
          <circle class="tb-glint" cx="24.2" cy="43.6" r="0.6" />
          <circle class="tb-glint" cx="42.2" cy="43.6" r="0.6" />
        </g>
        <circle class="tb-cheek" cx="16" cy="49.5" r="2.4" />
        <circle class="tb-cheek" cx="48" cy="49.5" r="2.4" />
        <path class="tb-mouth tb-mouth-smile" d="M28 49.5q4 3.4 8 0" />
        <ellipse class="tb-mouth tb-mouth-open" cx="32" cy="50.6" rx="2.8" ry="2.2" />
        <path class="tb-mouth tb-mouth-frown" d="M28 52.2q4-3 8 0" />
        <path class="tb-sweat" d="M51 36.5q2.2 3.2 0 5.2-2.2-2 0-5.2z" />
      </g>
      <!-- In front of the box, so what they hold shows. -->
      <g class="tb-arm tb-arm-left">
        <path d="M11 44q-5 2-6.5 8" />
        <circle class="tb-hand" cx="4.5" cy="52.5" r="2.4" />
      </g>
      <g class="tb-arm tb-arm-right">
        <path d="M53 44q5 2 6.5 8" />
        <g class="tb-cup">
          <g class="tb-steam">
            <path d="M59 41q-1.2-2 0-4" />
            <path class="tb-steam-late" d="M62 41q-1.2-2 0-4" />
          </g>
          <path class="tb-cup-handle" d="M64 45.5q2.6 0 2.6 2.2t-2.6 2.2" />
          <rect class="tb-cup-body" x="56.5" y="43" width="7.5" height="8.5" rx="1.4" />
          <rect class="tb-cup-band" x="56.5" y="46" width="7.5" height="2" />
        </g>
        <g class="tb-handtool">
          <path d="M59.5 52.5 64.5 43" />
          <path d="M62.6 42.2l3.8 1.9" />
        </g>
        <circle class="tb-hand" cx="59.5" cy="52.5" r="2.4" />
      </g>
      <g class="tb-book">
        <path class="tb-book-cover" d="M16.5 49.5 32 51.6 47.5 49.5v11.5L32 63.2 16.5 61z" />
        <path class="tb-book-page" d="M18 50.2 32 52.2v9.6l-14-2z" />
        <path class="tb-book-page" d="M32 52.2l14-2v9.6l-14 2z" />
        <path class="tb-book-page tb-book-flip" d="M32 52.2l14-2v9.6l-14 2z" />
        <path class="tb-book-lines" d="M20.5 53.5l9 1.2m-9 1.8l9 1.2m5-2.9l9-1.2m-9 3.9l9-1.2" />
      </g>
    </g>
  </g>
</svg>`;

// How long each one-off reaction plays, in milliseconds.
const REACTIONS = {
  talk: 1600,
  success: 1100,
  error: 2400,
  warning: 1500,
  info: 1100,
  land: 450,
  giggle: 900,
  wave: 1300,
  glance: 1800,
  stretch: 1400,
  tools: 1300,
  tap: 1300,
  enter: 700,
  throw: 800,
  take: 900,
  stow: 1000,
};

/** The idle fidgets, played now and then while nothing is happening. */
export const FIDGETS = ['wave', 'glance', 'stretch', 'tools', 'tap'];

// With nothing happening this long, it nods off.
const SLEEP_AFTER_MS = 90_000;

// How far the pupils travel when following the pointer, in drawing units.
const LOOK_REACH = 1.6;

export class ToolboxFigure {
  constructor(container) {
    container.insertAdjacentHTML('afterbegin', FIGURE_SVG);
    this.svg = container.querySelector('svg.toolbox');
    this.pupils = this.svg.querySelector('.tb-pupils');
    this.timers = new Map();
    this.awake();
  }

  set(state, on) {
    this.svg.classList.toggle(state, on);
  }

  is(state) {
    return this.svg.classList.contains(state);
  }

  // A reaction plays once, from the start even if it is already playing.
  react(name) {
    const className = `do-${name}`;
    clearTimeout(this.timers.get(name));
    this.svg.classList.remove(className);
    // Reading layout restarts the animation.
    void this.svg.getBoundingClientRect();
    this.svg.classList.add(className);
    this.timers.set(
      name,
      setTimeout(
        () => this.svg.classList.remove(className),
        REACTIONS[name] ?? REACTIONS.info
      )
    );
    this.awake();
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

  /** Walking towards the left or the right; null stops. */
  walking(direction) {
    this.set('is-walking', Boolean(direction));
    if (direction) {
      this.set('faces-left', direction === 'left');
    }
    this.awake();
  }

  carried(on) {
    this.set('is-carried', on);
    if (!on) {
      this.react('land');
    }
    this.awake();
  }

  // Anything happening wakes it, and starts the count to its next nap.
  awake() {
    this.set('is-sleeping', false);
    clearTimeout(this.timers.get('sleep'));
    this.timers.set(
      'sleep',
      setTimeout(() => {
        if (!this.is('is-thinking')) {
          this.set('is-sleeping', true);
        }
      }, SLEEP_AFTER_MS)
    );
  }

  /** Eyes towards a point on the page, from where the figure is. */
  lookAt(x, y) {
    const box = this.svg.getBoundingClientRect();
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
    this.svg.remove();
  }
}
