// Beside the panel when a run, editor or chat is on screen, so a run that
// failed over a wrong key can be carried on once it is fixed. From a list, in
// the panel's place: its open tabs are remembered and reopened on the way
// back, so only what is unsaved in an editor is lost, and not without asking.
export async function openSettings(editorTabs, section, fullScreen) {
  const url = chrome.runtime.getURL('settings/settings.html');
  const shown = editorTabs.get(section);
  if (shown && !shown.isBlank()) {
    chrome.tabs.create({ url: `${url}?view=tab` });
  } else if (await editorTabs.confirmDiscard(editorTabs.hasUnsavedChanges())) {
    editorTabs.remember();
    window.location.href = `${url}${fullScreen ? '?view=fullscreen' : ''}`;
  }
}
