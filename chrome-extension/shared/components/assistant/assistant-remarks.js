import storage from '../../storage/storage.js';

/**
 * The toolbox's tips, as against the notifications it gives for the page. Left
 * alone, it says one tip, picked at random from those not yet seen, and then
 * nothing more until the user touches it (clicks, drags or moves it); the next
 * tip may come a while after that. They are extras: said only while it is
 * shown, never over a notification or while something works, closed by a
 * click, and all off with "Tips" in Settings. Once every tip has been seen,
 * they start over.
 */

// Long enough to read: a base, plus time per character, within limits.
const readingTime = (text) => Math.min(12_000, 4_000 + text.length * 60);
// From start, or from being touched, to its tip.
const TIP_AFTER_MS = 12_000;
// When the moment was not right: how soon to try again.
const RETRY_AFTER_MS = 10_000;

export class Remarks {
  /**
   * `bubbles` is where it speaks; `figure` talks as it does; `hints()` gives
   * the tips for what is on screen now, as [{ id, text }]; `away()` says it
   * is off in a scene, and the tip waits.
   */
  constructor({
    bubbles,
    figure,
    hints = () => [],
    away = () => false,
    random = Math.random,
  }) {
    this.bubbles = bubbles;
    this.random = random;
    this.away = away;
    this.figure = figure;
    this.hints = hints;
    this.chatty = true;
    this.busy = false;
    // Whether a tip may be said: once, until it is touched again.
    this.armed = true;
    this.element = null;
    this.timers = {};
  }

  async start() {
    this.chatty = (await storage.getAssistant()).chatty;
    this.schedule(TIP_AFTER_MS);
  }

  stop() {
    clearTimeout(this.timers.tip);
    this.dismiss();
  }

  schedule(delay) {
    clearTimeout(this.timers.tip);
    this.timers.tip = setTimeout(() => void this.offerTip(), delay);
  }

  /** Touched: one more tip may come, a while from now. */
  touched() {
    this.armed = true;
    this.schedule(TIP_AFTER_MS);
  }

  setChatty(chatty) {
    this.chatty = chatty;
    if (!chatty) {
      this.dismiss();
    }
  }

  setBusy(busy) {
    this.busy = busy;
  }

  // A notification is up: it has the floor.
  notificationShown() {
    return Boolean(this.bubbles.querySelector('.toast'));
  }

  say(text) {
    this.dismiss();
    const element = document.createElement('div');
    element.className = 'assistant-remark is-tip';
    element.setAttribute('role', 'status');
    element.innerHTML =
      '<span class="assistant-remark-label">Tip</span><p></p>';
    element.addEventListener('click', () => this.dismiss());
    this.bubbles.append(element);
    // Set once it is in place, so the status is announced.
    element.querySelector('p').textContent = text;
    this.element = element;
    this.figure.react('talk');
    this.timers.hide = setTimeout(() => this.dismiss(), readingTime(text));
  }

  dismiss() {
    clearTimeout(this.timers.hide);
    this.element?.remove();
    this.element = null;
  }

  // The tip, if one may be said and the moment is right; else later.
  async offerTip() {
    if (!this.chatty || !this.armed) {
      return false;
    }
    if (
      this.busy ||
      this.away() ||
      this.element ||
      this.notificationShown() ||
      document.visibilityState === 'hidden'
    ) {
      this.schedule(RETRY_AFTER_MS);
      return false;
    }
    const hints = this.hints();
    if (hints.length === 0) {
      return false;
    }
    const { hintsSeen } = await storage.getAssistant();
    const fresh = hints.filter(({ id }) => !hintsSeen.includes(id));
    // All seen: they start over.
    const pool = fresh.length > 0 ? fresh : hints;
    const hint = pool[Math.floor(this.random() * pool.length)];
    this.armed = false;
    this.say(hint.text);
    await storage.setAssistant({
      hintsSeen: fresh.length > 0 ? [...hintsSeen, hint.id] : [hint.id],
    });
    return true;
  }
}
