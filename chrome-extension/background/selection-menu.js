import { opensPanel } from '../shared/index.js';

// The right-click menu on selected text: what it lists comes from
// menuEntries(), in Settings' order.
//
// An item's id says what a click does, because opening the side panel has to
// happen at once, before there is time to look the template up: `template-`
// runs on the page, `form-` opens a template's form, `workflow-` a workflow's.
const ITEM_TARGETS = [
  ['template-', 'template', false],
  ['form-', 'template', true],
  ['workflow-', 'workflow', true],
];

const ROOT = 'ai-toolbox-main';
export const OPEN_PANEL_ITEM = 'open-popup';
export const SETTINGS_ITEM = 'menu-settings';
export const PAGE_BUTTON_ITEM = 'page-button-site';

function itemId({ type, item }) {
  const inPanel = opensPanel({ type, item });
  const [prefix] = ITEM_TARGETS.find(
    ([, itemType, panel]) => itemType === type && panel === inPanel
  );
  return `${prefix}${item.id}`;
}

function itemTitle({ type, item }) {
  // The ellipsis is the usual sign of more to fill in first.
  return type === 'workflow'
    ? `Run workflow “${item.name}”…`
    : `Run “${item.name}”${opensPanel({ type, item }) ? '…' : ''}`;
}

/** What a menu item runs, as `{type, id, inPanel}`, if it runs anything. */
export function menuTarget(menuItemId) {
  const id = String(menuItemId);
  const found = ITEM_TARGETS.find(([prefix]) => id.startsWith(prefix));
  if (!found) {
    return null;
  }
  const [prefix, type, inPanel] = found;
  return { type, id: id.slice(prefix.length), inPanel };
}

/**
 * Creates the menu, after the old one was removed. `chosen` says whether the
 * user picked its entries in Settings, which changes what an empty one says.
 */
export function createSelectionMenu({ entries, more }, chosen) {
  const create = (properties) =>
    chrome.contextMenus.create({
      parentId: ROOT,
      contexts: ['selection'],
      ...properties,
    });

  chrome.contextMenus.create({
    id: ROOT,
    title: 'AI Toolbox',
    contexts: ['selection'],
  });
  create({ id: 'ai-toolbox-separator', type: 'separator' });

  if (entries.length === 0) {
    create({
      id: 'no-templates',
      title: chosen ? 'Nothing chosen for this menu' : 'No templates available',
      enabled: false,
    });
  }
  for (const entry of entries) {
    create({ id: itemId(entry), title: itemTitle(entry) });
  }
  if (more > 0) {
    create({
      id: 'more-templates',
      title: `${more} more in the side panel`,
      enabled: false,
    });
  }

  create({ id: 'menu-separator-end', type: 'separator' });
  create({
    id: PAGE_BUTTON_ITEM,
    title: 'Show or hide the button on this site',
  });
  create({ id: SETTINGS_ITEM, title: 'Choose what this menu lists…' });
  create({ id: OPEN_PANEL_ITEM, title: 'Open AI Toolbox' });
}
