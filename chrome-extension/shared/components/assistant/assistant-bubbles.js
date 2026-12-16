/**
 * Where the toolbox assistant's speech bubbles go, given where it stands.
 *
 * They open towards the roomier side: above it in the lower half of the page,
 * below it in the upper; lined up with its left or right edge, but never past
 * the page's, since in a narrow side panel a bubble is nearly as wide as the
 * page. The tail then points at the figure wherever that leaves the bubble,
 * through `--tail-left` and `--tail-right` (see components.css).
 */

// How close a bubble's tail may come to its rounded corner.
const TAIL_INSET = 22;

/** `at` is the figure's top-left corner, `figure` its { width, height },
 * `page` the viewport's, `margin` the gap kept to the page's edges. */
export function placeBubbles(bubbles, { at, figure, page, margin }) {
  const above = at.y + figure.height / 2 > page.height / 2;
  const fromRight = at.x + figure.width / 2 > page.width / 2;
  const wide = bubbles.offsetWidth;
  const ideal = fromRight ? at.x + figure.width - wide : at.x;
  const left = Math.max(margin, Math.min(ideal, page.width - wide - margin));
  const tail = Math.min(
    Math.max(at.x + figure.width / 2 - left, TAIL_INSET),
    wide - TAIL_INSET
  );
  bubbles.classList.toggle('above', above);
  bubbles.classList.toggle('below', !above);
  bubbles.classList.toggle('from-right', fromRight);
  Object.assign(bubbles.style, {
    top: above ? 'auto' : `${at.y + figure.height + 4}px`,
    bottom: above ? `${page.height - at.y + 2}px` : 'auto',
    left: `${left}px`,
  });
  bubbles.style.setProperty('--tail-left', `${tail}px`);
  bubbles.style.setProperty('--tail-right', `${wide - tail}px`);
}
