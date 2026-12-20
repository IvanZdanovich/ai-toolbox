import {
  entryKey,
  getLastUsed,
  getQuickAccess,
  onRunRequested,
  resolveEntry,
  selectionPrefill,
  startEntry,
  templateManager,
  workflowManager,
} from '../shared/index.js';

// What the panel opens besides its lists: a run asked for from a page, and
// the template or workflow Settings says to start on.

async function loadLibrary() {
  const [templates, workflows] = await Promise.all([
    templateManager.getAllTemplates(),
    workflowManager.getAllWorkflows(),
  ]);
  return { templates, workflows };
}

/**
 * A right-click or a shortcut on a page can ask for a template or workflow
 * that needs the panel: its run form opens with the selection filled in.
 */
export async function answerRunRequests(editorTabs) {
  await onRunRequested(async ({ type = 'template', id, selectedText }) => {
    const library = await loadLibrary();
    const entry = resolveEntry(entryKey(type, id), library);
    editorTabs.add(
      type,
      'run',
      id,
      entry && selectionPrefill(entry, library, selectedText)
    );
  });
}

/** Opens the run form of the template or workflow chosen to start on, if any. */
export async function openStartEntry(editorTabs) {
  const [choices, lastUsed, library] = await Promise.all([
    getQuickAccess(),
    getLastUsed(),
    loadLibrary(),
  ]);
  const entry = startEntry(choices, lastUsed, library);
  if (entry) {
    editorTabs.add(entry.type, 'run', entry.item.id);
  }
}
