/**
 * Acts on a control of the agent's tab the way a person would, through
 * Chrome's own input events: sites accept them as real clicks and typing,
 * and no script is run in the page.
 */

const KEY_A = { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 };
const BACKSPACE = {
  key: 'Backspace',
  code: 'Backspace',
  windowsVirtualKeyCode: 8,
};

async function pressKey(session, key, extra = {}) {
  await session.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    ...key,
    ...extra,
  });
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

/** Clicks the middle of `node`, scrolled into view first. */
export async function clickNode(session, node) {
  await session.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: node });
  const { model } = await session.send('DOM.getBoxModel', {
    backendNodeId: node,
  });
  // content holds the four corners, clockwise from the top left.
  const [left, top, , , right, bottom] = model.content;
  const at = { x: (left + right) / 2, y: (top + bottom) / 2 };
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
  for (const type of ['mousePressed', 'mouseReleased']) {
    await session.send('Input.dispatchMouseEvent', {
      type,
      ...at,
      button: 'left',
      clickCount: 1,
    });
  }
}

/** Replaces what the field `node` holds with `text`. */
export async function typeInto(session, node, text) {
  await session.send('DOM.focus', { backendNodeId: node });
  // Select everything in the field, so what is typed replaces it.
  await pressKey(session, KEY_A, { commands: ['selectAll'] });
  if (text === '') {
    await pressKey(session, BACKSPACE);
  } else {
    await session.send('Input.insertText', { text });
  }
}

/**
 * Chooses `option` in the native drop-down `node` by typing its label, as a
 * person does on a drop-down that has focus: the page sees the same events.
 */
export async function chooseOption(session, node, option) {
  await session.send('DOM.focus', { backendNodeId: node });
  for (const character of option) {
    await session.send('Input.dispatchKeyEvent', {
      type: 'char',
      text: character,
    });
  }
}
