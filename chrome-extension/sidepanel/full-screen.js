import { Toast } from '../shared/components/index.js';

// The panel as a full browser tab, which carries the editor that was in
// front over in its address.

/** Opens the full-screen page on whatever `section` shows. */
export function openFullScreen(editorTabs, section) {
  const tab = editorTabs.get(section);
  const params = new URLSearchParams({ view: 'fullscreen' });
  if (tab?.id) {
    params.set('type', tab.type);
    params.set('mode', tab.mode);
    params.set('id', tab.id);
    if (tab.hasUnsavedChanges()) {
      Toast.show(
        'Full screen shows the saved version. Your unsaved changes are still here.',
        'warning'
      );
    }
  }
  chrome.tabs.create({
    url: chrome.runtime.getURL(`sidepanel/sidepanel.html?${params}`),
  });
}

/** The other end of openFullScreen(): reopens the editor its address names. */
export function openFromAddress(editorTabs, pageParams) {
  const { view, type, mode, id } = Object.fromEntries(pageParams);
  if (view !== 'fullscreen' || !id) {
    return;
  }
  if (
    ['template', 'workflow'].includes(type) &&
    ['edit', 'run'].includes(mode)
  ) {
    editorTabs.add(type, mode, id);
  } else if (type === 'chat') {
    editorTabs.add('chat', null, id);
  }
}
