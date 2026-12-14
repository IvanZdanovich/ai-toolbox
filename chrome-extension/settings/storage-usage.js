import { storage } from '../shared/index.js';

/** Shows how much of the synced storage is in use. */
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
        `;
    }
  } catch (error) {
    console.error('Failed to get storage info:', error);
  }
}
