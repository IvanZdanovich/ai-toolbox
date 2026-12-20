import {
  MAX_SHOWCASE_NOTE_CHARS,
  MAX_SHOWCASE_STOPS,
} from '../../constraints/agent.constraints.js';

/**
 * The places an agent step marks with the browser tool's "show", in the
 * order a person would go through them, each with what to do there. The
 * showcase (showcase.js) plays them back in a tab the user watches.
 *
 * A stop names its control by role, name and which of the controls with that
 * role and name it is, not by its number: numbers hold for one outline only,
 * and the showcase reads the page again.
 */

/** How `ref` of an outline's `refs` is found again on a fresh outline. */
export function describeControl(refs, ref) {
  const control = refs.get(Number(ref));
  let nth = 0;
  for (const [number, other] of refs) {
    if (number === Number(ref)) {
      break;
    }
    if (other.role === control.role && other.name === control.name) {
      nth++;
    }
  }
  return { role: control.role, name: control.name, nth };
}

/** The number in `refs` of the control `target` describes, or null. */
export function findControl(refs, { role, name, nth }) {
  const matches = [...refs].filter(
    ([, control]) => control.role === role && control.name === name
  );
  // The page may have changed since: the first of its kind beats nothing.
  const [number] = matches[nth] ?? matches[0] ?? [];
  return number ?? null;
}

export class ShowcasePath {
  constructor() {
    this.stops = [];
    // The control just shown, which a click right after goes on through.
    this.lastShown = null;
  }

  /** Adds a stop at `ref` of the outline `refs`, on page `url`. */
  show({ url, refs, ref, note }) {
    const text = String(note ?? '').trim();
    if (!text) {
      throw new Error(
        'Write in "note" what this control is for and what to do with it'
      );
    }
    if (this.stops.length >= MAX_SHOWCASE_STOPS) {
      throw new Error(
        `The showcase holds at most ${MAX_SHOWCASE_STOPS} places; answer now`
      );
    }
    this.stops.push({
      url,
      target: describeControl(refs, ref),
      note: text.slice(0, MAX_SHOWCASE_NOTE_CHARS),
      click: false,
    });
    this.lastShown = Number(ref);
    return this.stops.length;
  }

  /** Called when the user had to allow a click on `ref`: if it was just
   * shown, the showcase leaves that click to them. */
  asked(ref) {
    if (Number(ref) === this.lastShown) {
      this.stops.at(-1).asked = true;
    }
  }

  /**
   * Called after every other action: a click on the control just shown means
   * the showcase clicks it too, to go on as the agent did.
   */
  acted(action, ref) {
    if (action === 'click' && Number(ref) === this.lastShown) {
      this.stops.at(-1).click = true;
    }
    this.lastShown = null;
  }
}
