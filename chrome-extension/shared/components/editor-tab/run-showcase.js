import {
  SHOWCASE_PHASE,
  SHOWCASE_STATE,
  Showcase,
} from '../../browser/showcase.js';
import { BROWSER_PERMISSION, askForSiteAccess } from '../../site-access.js';

// The showcase player in a finished agent step's row: "Show me" plays the
// places the agent marked in a tab brought to the front, and the row says
// what each place is for while Chrome outlines it on the page.

const STATUS = {
  [SHOWCASE_PHASE.OPENING]: 'Opening the page…',
  [SHOWCASE_PHASE.MISSING]:
    'This isn’t on the page right now, so nothing is outlined.',
  [SHOWCASE_PHASE.CLICKING]: 'Clicking it to go on…',
};

const LEFT_TO_USER =
  'Do this one yourself when you’re ready. The showcase doesn’t click it.';

function statusText({ state, phase, leftToUser, error }) {
  if (state === SHOWCASE_STATE.ENDED) {
    return error ? `The showcase stopped: ${error}` : '';
  }
  if (state === SHOWCASE_STATE.DONE) {
    return 'That’s the whole way. Go back or replay to see it again.';
  }
  if (phase === SHOWCASE_PHASE.SHOWING && leftToUser) {
    return LEFT_TO_USER;
  }
  const said = STATUS[phase] ?? '';
  return state === SHOWCASE_STATE.PAUSED
    ? ['Paused.', said].filter(Boolean).join(' ')
    : said;
}

function playerHTML(count) {
  return `
    <button type="button" class="btn btn-small btn-primary" data-showcase="start">Show me (${count} ${count === 1 ? 'place' : 'places'})</button>
    <div class="run-showcase-player hidden" role="group" aria-label="Showcase">
      <p class="run-showcase-progress"></p>
      <p class="run-showcase-note" aria-live="polite"></p>
      <p class="run-showcase-status" aria-live="polite"></p>
      <div class="run-showcase-actions">
        <button type="button" class="btn btn-small btn-secondary" data-showcase="back">Back</button>
        <button type="button" class="btn btn-small btn-primary" data-showcase="toggle">Pause</button>
        <button type="button" class="btn btn-small btn-secondary" data-showcase="next">Next</button>
        <button type="button" class="btn btn-small btn-secondary" data-showcase="stop">Stop</button>
      </div>
    </div>`;
}

export const runShowcaseMethods = {
  // Offers "Show me" on a finished step that marked places to show.
  showStepShowcase({ stepId, showcase }) {
    const element = this.root
      ? [...this.qa('.run-step')].find(
          ({ dataset }) => dataset.stepId === String(stepId)
        )
      : null;
    if (!element || !showcase?.length) {
      return;
    }

    const box = document.createElement('div');
    box.className = 'run-showcase';
    box.innerHTML = playerHTML(showcase.length);
    element.querySelector('.run-step-body').append(box);
    box.addEventListener('click', (event) => {
      const action = event.target.closest('[data-showcase]')?.dataset.showcase;
      if (action === 'start') {
        void this.startShowcase(showcase, box);
      } else if (action) {
        this.controlShowcase(action);
      }
    });
  },

  async startShowcase(stops, box) {
    // First, while Chrome still counts the click; nothing shows if the run
    // already has it.
    const asked = askForSiteAccess(undefined, [BROWSER_PERMISSION]);
    await this.stopShowcase();
    await asked;
    if (!this.root) {
      return;
    }

    const showcase = new Showcase(stops, {
      onChange: (view) => this.renderShowcase(box, view),
    });
    this.showcase = showcase;
    box.querySelector('[data-showcase="start"]').classList.add('hidden');
    box.querySelector('.run-showcase-player').classList.remove('hidden');
    box.querySelector('[data-showcase="toggle"]').focus();
    this.showcasePlaying = showcase.play();
    await this.showcasePlaying;
    if (this.showcase === showcase) {
      this.showcase = null;
    }
  },

  controlShowcase(action) {
    const showcase = this.showcase;
    if (!showcase) {
      return;
    }
    switch (action) {
      case 'toggle':
        if (showcase.state === SHOWCASE_STATE.PLAYING) {
          showcase.pause();
        } else if (showcase.state === SHOWCASE_STATE.PAUSED) {
          showcase.resume();
        } else {
          showcase.replay();
        }
        break;
      case 'next':
        showcase.next();
        break;
      case 'back':
        showcase.back();
        break;
      case 'stop':
        showcase.stop();
        break;
    }
  },

  /** Stops a showcase that plays, resolving once its tab is let go. */
  async stopShowcase() {
    this.showcase?.stop();
    await this.showcasePlaying;
  },

  renderShowcase(box, view) {
    if (!this.root) {
      return;
    }
    const ended = view.state === SHOWCASE_STATE.ENDED;
    const player = box.querySelector('.run-showcase-player');
    const start = box.querySelector('[data-showcase="start"]');
    const hadFocus = player.contains(document.activeElement);
    // Stopped, the player gives way to "Show me" again, unless it has to say
    // why it stopped.
    player.classList.toggle('hidden', ended && !view.error);
    start.classList.toggle('hidden', !ended);
    player
      .querySelector('.run-showcase-actions')
      .classList.toggle('hidden', ended);

    player.querySelector('.run-showcase-progress').textContent = ended
      ? ''
      : `Place ${view.index + 1} of ${view.total}`;
    player.querySelector('.run-showcase-note').textContent = ended
      ? ''
      : view.note;
    player.querySelector('.run-showcase-status').textContent = statusText(view);

    const toggle = player.querySelector('[data-showcase="toggle"]');
    toggle.textContent = {
      [SHOWCASE_STATE.PLAYING]: 'Pause',
      [SHOWCASE_STATE.PAUSED]: 'Continue',
      [SHOWCASE_STATE.DONE]: 'Replay',
    }[view.state];
    player.querySelector('[data-showcase="back"]').disabled =
      view.index === 0 && view.state !== SHOWCASE_STATE.DONE;
    player.querySelector('[data-showcase="next"]').disabled =
      view.state === SHOWCASE_STATE.DONE;
    if (ended && hadFocus) {
      start.focus();
    }
  },
};
