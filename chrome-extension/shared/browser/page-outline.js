/**
 * Turns Chrome's accessibility tree (Accessibility.getFullAXTree) into the
 * outline the model reads: headings, text, and numbered controls, in page
 * order. Numbers stay stable within one outline, so a later action can name
 * a control by its number; `refs` maps each number to the page's node.
 */

// Controls the model may later act on, numbered in the outline.
const CONTROLS = new Set([
  'link',
  'button',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'option',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'spinbutton',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'tab',
]);

// Text inside these is already said by their own line.
const SAYS_ITS_TEXT = new Set([...CONTROLS, 'heading', 'image']);

// States worth telling the model, as AX property names.
const STATES = ['checked', 'selected', 'expanded', 'disabled', 'required'];

// Password fields read as bullets in the tree; their value is never shown.
const MASKED = /^[•●*]+$/;

const text = (field) => String(field?.value ?? '').trim();

function property(node, name) {
  return node.properties?.find((entry) => entry.name === name)?.value?.value;
}

function controlLine(node, number) {
  const role = node.role.value;
  const parts = [`[${number}] ${role}`];
  const name = text(node.name);
  if (name) {
    parts.push(JSON.stringify(name));
  }
  const value = text(node.value);
  if (value && !MASKED.test(value) && value !== name) {
    parts.push(`value=${JSON.stringify(value)}`);
  }
  for (const state of STATES) {
    const on = property(node, state);
    if (on === true || on === 'true' || on === 'mixed') {
      parts.push(on === 'mixed' ? `${state}=mixed` : state);
    }
  }
  const url = property(node, 'url');
  if (role === 'link' && url) {
    parts.push(`→ ${url}`);
  }
  return parts.join(' ');
}

function plainLine(node) {
  const role = node.role?.value;
  const name = text(node.name);
  if (!name) {
    return null;
  }
  if (role === 'heading') {
    const level = Number(property(node, 'level')) || 2;
    return `${'#'.repeat(Math.min(level, 6))} ${name}`;
  }
  if (role === 'image') {
    return `image ${JSON.stringify(name)}`;
  }
  return role === 'StaticText' ? name : null;
}

/**
 * @param {Array} nodes what Accessibility.getFullAXTree returned
 * @param {number} maxItems lines kept before the outline is cut
 * @returns {{ text: string, refs: Map<number, number> }}
 */
export function outlinePage(nodes, maxItems) {
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const root = nodes.find((node) => !node.parentId) ?? nodes[0];
  const lines = [];
  const refs = new Map();
  let cut = false;

  // Depth-first in child order, which is page order; a stack, since a deep
  // page would overflow recursion.
  const stack = root ? [{ node: root, quiet: false }] : [];
  while (stack.length > 0) {
    const { node, quiet } = stack.pop();
    const role = node.role?.value;
    let line = null;
    if (!node.ignored) {
      if (CONTROLS.has(role)) {
        const number = refs.size + 1;
        refs.set(number, node.backendDOMNodeId);
        line = controlLine(node, number);
        // A field's label is read as text just before the field, which
        // already says it as its name.
        if (lines.at(-1) === text(node.name)) {
          lines.pop();
        }
      } else if (!quiet) {
        line = plainLine(node);
      }
    }
    if (line) {
      if (lines.length === maxItems) {
        cut = true;
        break;
      }
      lines.push(line);
    }
    const hushed = quiet || (!node.ignored && SAYS_ITS_TEXT.has(role));
    const children = (node.childIds ?? [])
      .map((id) => byId.get(id))
      .filter(Boolean);
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ node: children[i], quiet: hushed });
    }
  }

  if (cut) {
    lines.push(`[outline cut at ${maxItems} lines]`);
  }
  return { text: lines.join('\n'), refs };
}
