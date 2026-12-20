/**
 * Outlines a control of the showcase's tab with Chrome's own highlight, the
 * one DevTools draws: it is painted over the page by the browser, so no
 * script runs in the page, and the page can neither see nor change it. It
 * follows the control as the page scrolls or moves.
 */

const HIGHLIGHT = {
  showInfo: false,
  contentColor: { r: 37, g: 99, b: 235, a: 0.15 },
  borderColor: { r: 37, g: 99, b: 235, a: 0.9 },
};

// Sessions whose overlay is on; it stays on for as long as the session.
const overlaysOn = new WeakSet();

/** Scrolls `node` into view and highlights it, in place of any other. */
export async function highlightNode(session, node) {
  if (!overlaysOn.has(session)) {
    // The overlay needs the DOM domain on first.
    await session.send('DOM.enable');
    await session.send('Overlay.enable');
    overlaysOn.add(session);
  }
  await session.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: node });
  await session.send('Overlay.highlightNode', {
    highlightConfig: HIGHLIGHT,
    backendNodeId: node,
  });
}

/** Takes the highlight away, if one was drawn. */
export async function hideHighlight(session) {
  if (overlaysOn.has(session) && session.isAttached) {
    await session.send('Overlay.hideHighlight');
  }
}
