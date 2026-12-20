import { storage } from '../shared/index.js';

const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

// Templates and workflows are kept on this computer with no limit; their
// synced copy is the part that has to fit.
async function showLibrarySync({ quota }) {
  const { shared, bytes = 0 } = await storage.getLibrarySync();
  const status = document.getElementById('librarySyncStatus');
  status.classList.toggle('warning', !shared && bytes > 0);
  status.textContent = shared
    ? `Templates and workflows (${kb(bytes)}) are kept on this computer and synced to your other devices.`
    : bytes > 0
      ? `Templates and workflows (${kb(bytes)}) are kept on this computer only: they no longer fit in the ${kb(quota)} Chrome syncs. To move them, use Export Data and Import Data above; syncing starts again once they fit.`
      : 'Templates and workflows are kept on this computer, and synced to your other devices once you change them.';
}

/** Shows how much of the synced storage is in use, and whether templates and
 * workflows are synced. */
export async function showStorageUsage() {
  try {
    const storageInfo = await storage.getStorageInfo();
    const storageInfoEl = document.getElementById('storageInfo');

    if (storageInfo) {
      const percentUsed = Math.round(storageInfo.percentUsed);
      let barClass = '';

      if (percentUsed > 90) {
        barClass = 'error';
      } else if (percentUsed > 75) {
        barClass = 'warning';
      }

      const usedKb = Math.round(storageInfo.bytesInUse / 1024);
      const quotaKb = Math.round(storageInfo.quota / 1024);
      const text = `${usedKb} KB of ${quotaKb} KB used (${percentUsed}%)`;

      // The bar carries the value for assistive tech; the text below it
      // repeats the same thing visually, so it is hidden to avoid the meter
      // being announced twice.
      storageInfoEl.innerHTML = `
          <div class="storage-bar" role="progressbar"
               aria-label="Chrome storage usage"
               aria-valuenow="${percentUsed}" aria-valuemin="0" aria-valuemax="100"
               aria-valuetext="${text}">
            <div class="storage-bar-fill ${barClass}" style="width: ${percentUsed}%"></div>
          </div>
          <div class="storage-text" aria-hidden="true">${text}</div>
          <p class="storage-library" id="librarySyncStatus"></p>
        `;
      await showLibrarySync(storageInfo);
    }
  } catch (error) {
    console.error('Failed to get storage info:', error);
  }
}
