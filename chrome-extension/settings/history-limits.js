import { historyManager, storage, LIMITS } from '../shared/index.js';
import { Toast } from '../shared/components/index.js';

// The History section of Settings: how many entries History keeps, and for
// how long. Saved as soon as one is changed, apart from the form's Save, and
// applied at once.

const AGE_LABELS = {
  0: 'Never',
  1: '1 day',
  7: '1 week',
  30: '30 days',
  90: '90 days',
  365: '1 year',
};

const options = (values, label, selected) =>
  values
    .map(
      (value) =>
        `<option value="${value}"${value === selected ? ' selected' : ''}>${label(value)}</option>`
    )
    .join('');

export async function bindHistoryLimits(entriesSelect, ageSelect) {
  const { maxEntries, maxAgeDays } = await storage.getHistoryLimits();
  entriesSelect.innerHTML = options(
    LIMITS.HISTORY_ENTRY_CHOICES,
    (count) => `${count} entries`,
    maxEntries
  );
  ageSelect.innerHTML = options(
    LIMITS.HISTORY_AGE_CHOICES_DAYS,
    (days) => AGE_LABELS[days] ?? `${days} days`,
    maxAgeDays
  );

  const change = async () => {
    try {
      await storage.setHistoryLimits({
        maxEntries: Number(entriesSelect.value),
        maxAgeDays: Number(ageSelect.value),
      });
      const removed = await historyManager.applyLimits();
      Toast.show(
        removed > 0
          ? `History limit saved: ${removed} older ${removed === 1 ? 'entry' : 'entries'} deleted`
          : 'History limit saved',
        'success'
      );
    } catch (error) {
      console.error('Failed to save the history limits:', error);
      Toast.show(`Could not save the history limit: ${error.message}`, 'error');
    }
  };
  entriesSelect.addEventListener('change', change);
  ageSelect.addEventListener('change', change);
}
