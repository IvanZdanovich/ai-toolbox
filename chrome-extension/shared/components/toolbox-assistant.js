import storage from '../storage.js';
import { STORAGE_KEYS } from '../constants.js';
import { ASSISTANT_EVENTS } from './assistant-signals.js';
import { ToolboxFigure } from './toolbox-figure.js';

/**
 * The toolbox assistant: a character standing on top of the page, by default
 * in its bottom-right corner, that the user can drag anywhere (or move with
 * the arrow keys; Home sends it back). It gives the extension's notifications
 * and hints as speech bubbles beside it, thinks while something is working,
 * walks where it is sent, and dozes when nothing happens.
 *
 * It lives in the top layer (a manual popover), above any dialog or
 * dropdown. The layer covers the page but lets clicks through; only the figure
 * and its bubbles take them. What it says are the page's own elements marked
 * `data-assistant-says` (the toast live region, hints), moved into its bubbles
 * while it is on and put back when it is turned off, so the same messages are
 * heard either way. Whether it shows, and where it stands, is synced.
 */

// The figure's size on the page, and how close it may come to an edge.
const WIDTH = 56;
const HEIGHT = 63;
const MARGIN = 6;
const WALK_PX_PER_SECOND = 150;
// A long way is walked faster, so it is never kept waiting for.
const LONGEST_WALK_S = 1.6;
const KEY_STEP = { small: 24, large: 96 };
// A press that moves less than this is a click, not a drag.
const DRAG_THRESHOLD = 5;
// Between idle fidgets, in milliseconds.
const FIDGET_EVERY_MS = 24_000;
const SAVE_AFTER_MS = 400;

const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

const viewport = () => ({
  width: document.documentElement.clientWidth || window.innerWidth,
  height: document.documentElement.clientHeight || window.innerHeight,
});

let options = null;
let layer = null;
let button = null;
let bubbles = null;
let figure = null;
let position = { x: 0, y: 0 };
let busy = 0;
const timers = {};

// Saved as distances from the bottom-right corner, so it keeps its corner
// when the panel is resized or another page is a different size.
function toPlace({ x, y }) {
  const { width, height } = viewport();
  return {
    right: Math.round(width - x - WIDTH),
    bottom: Math.round(height - y - HEIGHT),
  };
}

function fromPlace(place) {
  const { width, height } = viewport();
  const { right, bottom } = place || options.home();
  return { x: width - right - WIDTH, y: height - bottom - HEIGHT };
}

function clamp({ x, y }) {
  const { width, height } = viewport();
  return {
    x: Math.min(Math.max(x, MARGIN), Math.max(MARGIN, width - WIDTH - MARGIN)),
    y: Math.min(
      Math.max(y, MARGIN),
      Math.max(MARGIN, height - HEIGHT - MARGIN)
    ),
  };
}

// Bubbles open towards the roomier side: above it in the lower half of the
// page, below it in the upper; lined up with its left or right edge.
function placeBubbles() {
  const { width, height } = viewport();
  const above = position.y + HEIGHT / 2 > height / 2;
  const fromRight = position.x + WIDTH / 2 > width / 2;
  bubbles.classList.toggle('above', above);
  bubbles.classList.toggle('below', !above);
  bubbles.classList.toggle('from-right', fromRight);
  Object.assign(bubbles.style, {
    top: above ? 'auto' : `${position.y + HEIGHT + 4}px`,
    bottom: above ? `${height - position.y + 2}px` : 'auto',
    left: fromRight ? 'auto' : `${position.x}px`,
    right: fromRight ? `${width - position.x - WIDTH}px` : 'auto',
  });
}

function moveTo(target, { walk = false } = {}) {
  const next = clamp(target);
  const distance = Math.hypot(next.x - position.x, next.y - position.y);
  // Already there, as when its own saved move comes back from storage.
  if (distance < 1 && button.style.transform) {
    return;
  }
  const seconds =
    walk && distance > 2 && !reducedMotion()
      ? Math.min(distance / WALK_PX_PER_SECOND, LONGEST_WALK_S)
      : 0;
  const transition = seconds ? `${seconds.toFixed(2)}s linear` : '0s';
  button.style.transition = `transform ${transition}`;
  bubbles.style.transition = ['top', 'bottom', 'left', 'right']
    .map((side) => `${side} ${transition}`)
    .join(', ');

  clearTimeout(timers.walk);
  if (seconds) {
    figure.walking(next.x < position.x ? 'left' : 'right');
    timers.walk = setTimeout(() => figure.walking(null), seconds * 1000);
  }
  position = next;
  button.style.transform = `translate(${next.x}px, ${next.y}px)`;
  placeBubbles();
}

// Sync storage allows few writes a minute, so key presses in a row save once.
function save() {
  clearTimeout(timers.save);
  timers.save = setTimeout(
    () => void storage.setAssistant({ place: toPlace(position) }),
    SAVE_AFTER_MS
  );
}

function goHome() {
  moveTo(fromPlace(null), { walk: true });
  void storage.setAssistant({ place: null });
}

function onKey(event) {
  const step = event.shiftKey ? KEY_STEP.large : KEY_STEP.small;
  const moves = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  if (event.key === 'Home') {
    event.preventDefault();
    goHome();
  } else if (moves[event.key]) {
    event.preventDefault();
    const [dx, dy] = moves[event.key];
    moveTo({ x: position.x + dx, y: position.y + dy }, { walk: true });
    save();
  }
}

// Pressing and moving carries it; pressing and letting go is a click.
function enableDragging() {
  let press = null;
  let carried = false;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    press = { x: event.clientX, y: event.clientY, from: position };
    carried = false;
    button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener('pointermove', (event) => {
    if (!press) {
      return;
    }
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!carried && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
      return;
    }
    if (!carried) {
      carried = true;
      figure.carried(true);
    }
    moveTo({ x: press.from.x + dx, y: press.from.y + dy });
  });
  const release = () => {
    if (press && carried) {
      figure.carried(false);
      save();
      // The click that follows a drop is not a click on it.
      button.addEventListener('click', (e) => e.stopImmediatePropagation(), {
        capture: true,
        once: true,
      });
    }
    press = null;
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
}

// Its eyes follow the pointer, at most once a frame.
function followPointer(event) {
  if (!figure || timers.look || reducedMotion()) {
    return;
  }
  timers.look = window.requestAnimationFrame(() => {
    timers.look = null;
    figure?.lookAt(event.clientX, event.clientY);
  });
}

function build() {
  layer = document.createElement('div');
  layer.className = 'assistant-layer';
  layer.setAttribute('popover', 'manual');

  bubbles = document.createElement('div');
  bubbles.className = 'assistant-bubbles';

  button = document.createElement('button');
  button.type = 'button';
  button.className = 'assistant-figure';
  button.setAttribute('aria-label', options.label);
  button.setAttribute(
    'aria-keyshortcuts',
    'ArrowLeft ArrowRight ArrowUp ArrowDown Home'
  );
  button.title = `${options.label} — drag to move, Home to send it back`;

  layer.append(bubbles, button);
  document.body.append(layer);
  layer.showPopover?.();
  figure = new ToolboxFigure(button);
  figure.thinking(busy > 0);

  // Its voice: the page's own live regions and hints, moved in while it is on.
  document.querySelectorAll('[data-assistant-says]').forEach((element) => {
    const marker = document.createComment('assistant-says');
    element.before(marker);
    element.assistantHome = marker;
    bubbles.append(element);
  });

  button.addEventListener('click', () => {
    figure.react('giggle');
    options.onActivate?.();
  });
  button.addEventListener('keydown', onKey);
  enableDragging();
  timers.fidget = setInterval(() => {
    if (!figure.is('is-thinking') && !figure.is('is-sleeping')) {
      figure.react(Math.random() < 0.5 ? 'wave' : 'glance');
    }
  }, FIDGET_EVERY_MS);
}

function tearDown() {
  clearInterval(timers.fidget);
  clearTimeout(timers.walk);
  [...bubbles.children].forEach((element) => {
    element.assistantHome?.replaceWith(element);
  });
  figure.destroy();
  layer.remove();
  layer = button = bubbles = figure = null;
}

function show(wanted, place) {
  const shown = wanted && options.allowed;
  // A page that replaced its body took the layer with it.
  if (layer && !layer.isConnected) {
    clearInterval(timers.fidget);
    figure.destroy();
    layer = button = bubbles = figure = null;
  }
  document.body.classList.toggle('assistant-on', shown);
  if (shown && !layer) {
    build();
    position = clamp(fromPlace(place));
    moveTo(position);
  } else if (!shown && layer) {
    tearDown();
  }
  document.dispatchEvent(
    new CustomEvent(ASSISTANT_EVENTS.TOGGLE, { detail: { shown } })
  );
}

/**
 * Starts the assistant on this page, if it is turned on, and keeps it in step
 * with the setting. `home()` gives its corner as { right, bottom } distances;
 * `onActivate` is what clicking it does; `label` names it; `shown: false`
 * keeps it off on this page whatever the setting.
 */
export async function startAssistant({
  shown: allowed = true,
  home = () => ({ right: 12, bottom: 12 }),
  onActivate = null,
  label = 'Toolbox assistant',
} = {}) {
  if (options) {
    return;
  }
  options = { allowed, home, onActivate, label };

  document.addEventListener(ASSISTANT_EVENTS.MOOD, (event) =>
    figure?.say(event.detail.mood)
  );
  document.addEventListener(ASSISTANT_EVENTS.BUSY, (event) => {
    busy = Math.max(0, busy + (event.detail.busy ? 1 : -1));
    figure?.thinking(busy > 0);
  });
  document.addEventListener('pointermove', followPointer, { passive: true });
  window.addEventListener('resize', async () => {
    if (layer) {
      moveTo(fromPlace((await storage.getAssistant()).place));
    }
  });
  // Turned on or off, or sent somewhere, on another page.
  storage.onChanged(async (keys) => {
    if (!keys.has(STORAGE_KEYS.ASSISTANT)) {
      return;
    }
    const { shown, place } = await storage.getAssistant();
    show(shown, place);
    if (layer) {
      moveTo(fromPlace(place), { walk: true });
    }
  });

  const { shown, place } = await storage.getAssistant();
  show(shown, place);
}

/**
 * The Settings controls: a checkbox that turns it on and off everywhere, and
 * a button that sends it back to its corner.
 */
export async function bindAssistantControls(checkbox, homeButton) {
  checkbox.checked = (await storage.getAssistant()).shown;
  checkbox.addEventListener('change', async () => {
    if (options) {
      show(checkbox.checked, (await storage.getAssistant()).place);
    }
    void storage.setAssistant({ shown: checkbox.checked });
  });
  homeButton?.addEventListener('click', () => {
    if (layer) {
      goHome();
    } else {
      void storage.setAssistant({ place: null });
    }
  });
}
