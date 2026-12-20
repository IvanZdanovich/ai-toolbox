import {
  copyToClipboard,
  historyManager,
  templateManager,
  workflowManager,
} from '../shared/index.js';
import { Modal, Toast } from '../shared/components/index.js';

export async function copyResult({ result, kind }) {
  try {
    await copyToClipboard(result);
    Toast.show(
      kind === 'chat'
        ? 'Chat copied to clipboard'
        : 'Result copied to clipboard',
      'success'
    );
  } catch {
    Toast.show(
      'Could not copy the result. Select it and copy it yourself.',
      'error'
    );
  }
}

export async function deleteEntry(list, { id, name }) {
  const [noun, message, remove] = {
    templates: [
      'Template',
      `Are you sure you want to delete “${name}”? This action cannot be undone.`,
      () => templateManager.deleteTemplate(id),
    ],
    workflows: [
      'Workflow',
      `Are you sure you want to delete “${name}”? This action cannot be undone.`,
      () => workflowManager.deleteWorkflow(id),
    ],
    history: [
      'History Entry',
      'Are you sure you want to delete this history entry?',
      () => historyManager.deleteHistoryEntry(id),
    ],
  }[list];

  const confirmed = await Modal.confirm(`Delete ${noun}`, message, {
    confirmText: 'Delete',
    confirmClass: 'btn-danger',
  });
  if (!confirmed) {
    return;
  }

  try {
    await remove();
  } catch (error) {
    console.error(`Failed to delete ${noun}:`, error);
    Toast.show(
      `Failed to delete ${noun.toLowerCase()}: ${error.message}`,
      'error'
    );
  }
}

export async function clearHistory() {
  const confirmed = await Modal.confirm(
    'Clear All History',
    'Are you sure you want to clear all history? This cannot be undone.',
    {
      confirmText: 'Clear All',
      confirmClass: 'btn-danger',
    }
  );
  if (!confirmed) {
    return;
  }

  try {
    const clearedCount = await historyManager.clearHistory();
    Toast.show(`Cleared ${clearedCount} history entries`, 'success');
  } catch (error) {
    console.error('Failed to clear history:', error);
    Toast.show('History could not be cleared. Try again.', 'error');
  }
}

// A long history result opens to its full length and folds back.
export function toggleFold(button) {
  const result = button.previousElementSibling;
  const open = result.classList.toggle('folded') === false;
  button.textContent = open ? 'Show less' : 'Show more';
  button.setAttribute('aria-expanded', String(open));
}
