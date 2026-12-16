import {
  templateManager,
  workflowManager,
  downloadAsJson,
  parseJsonFile,
  EXTENSION_VERSION,
} from '../shared/index.js';
import { Toast } from '../shared/components/index.js';
import { showStorageUsage } from './storage-usage.js';

/** Downloads every template and workflow as one file. */
async function exportBackup() {
  const { templates } = await templateManager.exportTemplates();
  const { workflows } = await workflowManager.exportWorkflows();

  const exportedAt = new Date().toISOString();
  downloadAsJson(
    { templates, workflows, exportedAt, version: EXTENSION_VERSION },
    `ai-toolbox-backup-${exportedAt.split('T')[0]}.json`
  );
}

/**
 * Adds what a backup file holds to what is already here.
 * @returns {Promise<{added: string[], errors: string[]}>} `added` reads like
 *   ["2 templates", "1 workflow"].
 */
async function importBackup(file) {
  const data = await parseJsonFile(file);
  const has = (list) => Array.isArray(data?.[list]) && data[list].length > 0;
  if (!has('templates') && !has('workflows')) {
    throw new Error('this file has no templates or workflows in it');
  }

  const added = [];
  const errors = [];
  const note = (result, noun) => {
    const count = result.imported.length;
    if (count > 0) {
      added.push(`${count} ${noun}${count === 1 ? '' : 's'}`);
    }
    errors.push(...result.errors);
  };

  // Templates first: a workflow in the file refers to them by ids that change
  // on the way in.
  let templateIds;
  if (has('templates')) {
    const result = await templateManager.importTemplates(data);
    templateIds = result.ids;
    note(result, 'template');
  }
  if (has('workflows')) {
    note(
      await workflowManager.importWorkflows(data, { templateIds }),
      'workflow'
    );
  }

  return { added, errors };
}

/** Wires the Backup & Restore buttons; `fileInput` is the hidden file picker. */
export function bindBackup(exportButton, importButton, fileInput) {
  exportButton.addEventListener('click', async () => {
    try {
      await exportBackup();
      Toast.show('Backup saved to your downloads', 'success');
    } catch (error) {
      console.error('Export failed:', error);
      Toast.show('Could not export a backup. Try again.', 'error');
    }
  });
  importButton.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    if (!file) {
      return;
    }
    try {
      const { added, errors } = await importBackup(file);
      if (added.length > 0) {
        Toast.show(`Imported ${added.join(' and ')}`, 'success');
        void showStorageUsage();
      }
      if (errors.length > 0) {
        console.warn('Import errors:', errors);
        Toast.show(
          errors.length === 1
            ? errors[0]
            : `${errors.length} items failed to import. First: ${errors[0]}`,
          'warning'
        );
      }
    } catch (error) {
      console.error('Import failed:', error);
      Toast.show(`Failed to import data: ${error.message}`, 'error');
    } finally {
      fileInput.value = '';
    }
  });
}
