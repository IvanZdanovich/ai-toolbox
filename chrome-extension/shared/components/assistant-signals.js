// How the rest of the extension tells the toolbox assistant what is going on,
// without depending on it: plain DOM events that nobody has to be listening
// to. With the assistant off, they go unheard.

export const ASSISTANT_EVENTS = {
  MOOD: 'assistant:mood',
  BUSY: 'assistant:busy',
  TOGGLE: 'assistant:toggle',
};

/** `mood`: 'success', 'error', 'warning' or 'info', as a notification's type. */
export function signalMood(mood) {
  document.dispatchEvent(
    new CustomEvent(ASSISTANT_EVENTS.MOOD, { detail: { mood } })
  );
}

/** Something started (`true`) or stopped (`false`) working for the user. */
export function signalBusy(busy) {
  document.dispatchEvent(
    new CustomEvent(ASSISTANT_EVENTS.BUSY, { detail: { busy } })
  );
}

export const assistantShown = () =>
  document.body.classList.contains('assistant-on');
