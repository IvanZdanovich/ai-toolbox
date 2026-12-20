/**
 * Turns Chrome's accessibility tree (Accessibility.getFullAXTree) into the
 * outline the model reads: headings, text, and numbered controls, in page
 * order. Numbers stay stable within one outline, so a later action can name
 * a control by its number; `refs` maps each number to what an action needs to
 * know of that control.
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

// How many options of a drop-down the outline lists.
const MAX_OPTIONS = 30;

const text = (field) => String(field?.value ?? '').trim();

function property(node, name) {
  return node.properties?.find((entry) => entry.name === name)?.value?.value;
}

// A native drop-down's options: under it, in a MenuListPopup, at any depth,
// as Chrome may wrap them in an ignored node.
function nativeOptions(node, byId) {
  const popup = (node.childIds ?? [])
    .map((id) => byId.get(id))
    .find((child) => child?.role?.value === 'MenuListPopup');
  if (!popup) {
    return null;
  }
  const options = [];
  const stack = [...(popup.childIds ?? [])].reverse();
  while (stack.length > 0) {
    const child = byId.get(stack.pop());
    if (child?.role?.value === 'option') {
      options.push(text(child.name));
    } else {
      stack.push(...[...(child?.childIds ?? [])].reverse());
    }
  }
  return options.filter(Boolean);
}

function controlLine(node, number, options) {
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
  if (options) {
    const listed = options.slice(0, MAX_OPTIONS).map((o) => JSON.stringify(o));
    if (options.length > MAX_OPTIONS) {
      listed.push(`and ${options.length - MAX_OPTIONS} more`);
    }
    parts.push(`options: ${listed.join(', ')}`);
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
 * @returns {{ text: string, refs: Map<number, {
 *   node: number, role: string, name: string, url?: string,
 *   inForm: boolean, masked: boolean, options: string[] | null }> }}
 */
export function outlinePage(nodes, maxItems) {
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const root = nodes.find((node) => !node.parentId) ?? nodes[0];
  const lines = [];
  const refs = new Map();
  let cut = false;

  // Depth-first in child order, which is page order; a stack, since a deep
  // page would overflow recursion.
  const stack = root ? [{ node: root, quiet: false, inForm: false }] : [];
  while (stack.length > 0) {
    const { node, quiet, inForm } = stack.pop();
    const role = node.role?.value;
    // A drop-down's options are listed on its own line.
    if (role === 'MenuListPopup') {
      continue;
    }
    let line = null;
    if (!node.ignored) {
      if (CONTROLS.has(role)) {
        const number = refs.size + 1;
        const options = nativeOptions(node, byId);
        refs.set(number, {
          node: node.backendDOMNodeId,
          role,
          name: text(node.name),
          url: property(node, 'url'),
          inForm,
          masked: MASKED.test(text(node.value)),
          options,
        });
        line = controlLine(node, number, options);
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
      stack.push({
        node: children[i],
        quiet: hushed,
        inForm: inForm || role === 'form',
      });
    }
  }

  if (cut) {
    lines.push(`[outline cut at ${maxItems} lines]`);
  }
  return { text: lines.join('\n'), refs };
}
