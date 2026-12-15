// Boundaries owned by the run-history domain.

// How many entries History keeps, unless Settings says otherwise.
export const MAX_HISTORY_ENTRIES = 100;

// What Settings offers for "Keep at most", in entries.
export const HISTORY_ENTRY_CHOICES = [25, 50, MAX_HISTORY_ENTRIES, 250, 500];

// What Settings offers for "Delete entries older than", in days; 0 keeps them.
export const HISTORY_AGE_CHOICES_DAYS = [0, 1, 7, 30, 90, 365];

// How old an entry may get, in days, unless Settings says otherwise.
export const DEFAULT_HISTORY_AGE_DAYS = 30;
