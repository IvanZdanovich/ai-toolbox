import storage from '../../storage/storage.js';
import { STORAGE_KEYS } from '../../constants.js';
import { ASSISTANT_EVENTS } from './assistant-signals.js';
import { ToolboxFigure, FIDGETS } from './toolbox-figure.js';
import { Remarks } from './assistant-remarks.js';
import { Scenes } from './assistant-scenes.js';
import { enableDragging, moveByKey } from './assistant-handling.js';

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
const WIDTH = 76;
const HEIGHT = 85;
const MARGIN = 6;
const WALK_PX_PER_SECOND = 150;
// A long way is walked faster, so it is never kept waiting for.
const LONGEST_WALK_S = 1.6;
// Between idle fidgets, in milliseconds.
const FIDGET_EVERY_MS = 24_000;
const SAVE_AFTER_MS = 400;
// Once bored, how likely an idle moment is a scene rather than a fidget.
const SCENE_CHANCE = 0.5;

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
let remarks = null;
let scenes = null;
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

/** Returns how long the walk takes, in seconds. `free` lets a scene take it
 * past the edges. */
function moveTo(target, { walk = false, free = false } = {}) {
  const next = free ? target : clamp(target);
  const distance = Math.hypot(next.x - position.x, next.y - position.y);
  // Already there, as when its own saved move comes back from storage.
  if (distance < 1 && button.style.transform) {
    return 0;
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
  return seconds;
}

// What the idle scenes may do with it; see assistant-scenes.js.
const stage = {
  get figure() {
    return figure;
  },
  at: () => position,
  width: () => viewport().width,
  walk: (point) => moveTo(point, { walk: true, free: true }),
  jump: (point) => moveTo(point),
  offstage: (side) => (side === 'left' ? -WIDTH - 20 : viewport().width + 20),
  seat: () => viewport().height - HEIGHT - (options.seat?.() ?? MARGIN),
};

/** The user did something to it: a held coffee goes, a scene stops, and one
 * more tip may come. Returns whether a coffee was thrown. */
function touched() {
  remarks.touched();
  return scenes.activity({ touched: true });
}

// Escape closes what it is saying.
function hush() {
  remarks.dismiss();
  bubbles.querySelectorAll('.toast').forEach((toast) => toast.click());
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
  figure.react('enter');
  remarks = new Remarks({
    bubbles,
    figure,
    hints: options.hints,
    away: () => Boolean(scenes?.playing),
  });
  scenes = new Scenes(stage);
  remarks.setBusy(busy > 0);
  void remarks.start();

  // Its voice: the page's own live regions and hints, moved in while it is on.
  document.querySelectorAll('[data-assistant-says]').forEach((element) => {
    const marker = document.createComment('assistant-says');
    element.before(marker);
    element.assistantHome = marker;
    bubbles.append(element);
  });

  button.addEventListener('click', () => {
    // A coffee in hand is thrown away; that is all this click does.
    if (touched()) {
      return;
    }
    figure.react('giggle');
    options.onActivate?.();
  });
  const handling = {
    at: () => position,
    touched,
    moveTo,
    save,
    goHome,
    hush,
    pickedUp: () => {
      figure.carried(true);
      remarks.dismiss();
    },
    dropped: () => figure.carried(false),
  };
  button.addEventListener('keydown', (event) => moveByKey(event, handling));
  enableDragging(button, handling);
  timers.fidget = setInterval(() => {
    // Nobody is watching a page in a background tab.
    if (
      document.hidden ||
      ['is-thinking', 'is-sleeping', 'holds-coffee'].some((state) =>
        figure.is(state)
      ) ||
      scenes.playing
    ) {
      return;
    }
    if (scenes.bored() && !reducedMotion() && Math.random() < SCENE_CHANCE) {
      void scenes.play();
    } else {
      figure.react(FIDGETS[Math.floor(Math.random() * FIDGETS.length)]);
    }
  }, FIDGET_EVERY_MS);
}

function tearDown() {
  clearInterval(timers.fidget);
  remarks.stop();
  scenes.stop();
  clearTimeout(timers.walk);
  [...bubbles.children].forEach((element) => {
    element.assistantHome?.replaceWith(element);
  });
  figure.destroy();
  layer.remove();
  layer = button = bubbles = figure = remarks = scenes = null;
}

function show(wanted, place) {
  const shown = wanted && options.allowed;
  // A page that replaced its body took the layer with it.
  if (layer && !layer.isConnected) {
    clearInterval(timers.fidget);
    remarks.stop();
    scenes.stop();
    figure.destroy();
    layer = button = bubbles = figure = remarks = scenes = null;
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
 * keeps it off on this page whatever the setting; `hints()` gives the tips
 * for what is on screen now, as [{ id, text }]; `seat()` how far above the
 * bottom it sits to read, on the page's bottom bar.
 */
export async function startAssistant({
  shown: allowed = true,
  home = () => ({ right: 12, bottom: 12 }),
  onActivate = null,
  label = 'Toolbox assistant',
  hints = () => [],
  seat = null,
} = {}) {
  if (options) {
    return;
  }
  options = { allowed, home, onActivate, label, hints, seat };

  document.addEventListener(ASSISTANT_EVENTS.MOOD, (event) => {
    scenes?.activity();
    figure?.say(event.detail.mood);
  });
  document.addEventListener(ASSISTANT_EVENTS.BUSY, (event) => {
    scenes?.activity();
    busy = Math.max(0, busy + (event.detail.busy ? 1 : -1));
    figure?.thinking(busy > 0);
    remarks?.setBusy(busy > 0);
  });
  document.addEventListener('pointermove', followPointer, { passive: true });
  window.addEventListener('resize', async () => {
    if (layer) {
      scenes.activity();
      moveTo(fromPlace((await storage.getAssistant()).place));
    }
  });
  // Turned on or off, or sent somewhere, on another page.
  storage.onChanged(async (keys) => {
    if (!keys.has(STORAGE_KEYS.ASSISTANT)) {
      return;
    }
    const { shown, place, chatty } = await storage.getAssistant();
    show(shown, place);
    if (layer) {
      moveTo(fromPlace(place), { walk: true });
      remarks.setChatty(chatty);
    }
  });

  const { shown, place } = await storage.getAssistant();
  show(shown, place);
}

/**
 * Walks it to its home, unless the user put it somewhere, since what is on
 * screen can move the home: a chat box takes the bottom of the side panel.
 */
export async function rehomeAssistant() {
  if (layer && !(await storage.getAssistant()).place) {
    moveTo(fromPlace(null), { walk: true });
  }
}

/**
 * The Settings controls: a checkbox that turns it on and off everywhere, a
 * button that sends it back to its corner, and a checkbox for its tips and
 * comments.
 */
export async function bindAssistantControls(checkbox, homeButton, chattyBox) {
  const state = await storage.getAssistant();
  checkbox.checked = state.shown;
  if (chattyBox) {
    chattyBox.checked = state.chatty;
    chattyBox.addEventListener('change', () => {
      remarks?.setChatty(chattyBox.checked);
      void storage.setAssistant({ chatty: chattyBox.checked });
    });
  }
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
