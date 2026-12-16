/**
 * How the user moves the toolbox: carried with the pointer, or stepped with
 * the arrow keys (Shift for long steps); Home sends it back, Escape hushes it.
 * `hooks` is the toolbox's side: `at()` where it stands, `moveTo(point,
 * options)`, `save()`, `goHome()`, `hush()`, `touched()`, and `pickedUp()` /
 * `dropped(shaken)` for a carry: shaken when it was swung about, back and
 * forth, rather than taken somewhere.
 */

const KEY_STEP = { small: 24, large: 96 };
// A press that moves less than this is a click, not a drag.
const DRAG_THRESHOLD = 5;
// Shaken: carried this far in all, and several times further than it ended up.
const SHAKEN_PATH = 900;
const SHAKEN_RATIO = 3;

export function moveByKey(event, hooks) {
  const step = event.shiftKey ? KEY_STEP.large : KEY_STEP.small;
  const moves = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  if (event.key === 'Escape') {
    hooks.hush();
  } else if (event.key === 'Home') {
    event.preventDefault();
    hooks.touched();
    hooks.goHome();
  } else if (moves[event.key]) {
    event.preventDefault();
    hooks.touched();
    const [dx, dy] = moves[event.key];
    const { x, y } = hooks.at();
    hooks.moveTo({ x: x + dx, y: y + dy }, { walk: true });
    hooks.save();
  }
}

// Pressing and moving carries it; pressing and letting go is a click.
export function enableDragging(button, hooks) {
  let press = null;
  let carried = false;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    press = {
      x: event.clientX,
      y: event.clientY,
      from: hooks.at(),
      last: { x: event.clientX, y: event.clientY },
      path: 0,
    };
    carried = false;
    // Capture keeps a fast drag from losing the button. Chrome throws when
    // the pointer is already gone, as after a quick tap; the drag goes on
    // without it.
    try {
      button.setPointerCapture?.(event.pointerId);
    } catch {
      // Nothing to capture.
    }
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
      hooks.touched();
      hooks.pickedUp();
    }
    press.path += Math.hypot(
      event.clientX - press.last.x,
      event.clientY - press.last.y
    );
    press.last = { x: event.clientX, y: event.clientY };
    hooks.moveTo({ x: press.from.x + dx, y: press.from.y + dy });
  });
  const shaken = () => {
    const moved = Math.hypot(press.last.x - press.x, press.last.y - press.y);
    return press.path >= SHAKEN_PATH && press.path >= SHAKEN_RATIO * moved;
  };
  const release = () => {
    if (press && carried) {
      hooks.dropped(shaken());
      hooks.save();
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
