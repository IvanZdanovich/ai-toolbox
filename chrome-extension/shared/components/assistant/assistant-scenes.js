/**
 * What the toolbox does when it is bored: short scenes played now and then
 * when nothing has happened for a while. It fetches a coffee and holds it
 * until touched, when it throws it away; fetches a book and reads it sitting
 * on the bottom bar; or takes a tool out of itself, wonders at it and puts it
 * back. Anything that happens ends a scene at once and puts it back where it
 * stood, so it is never away when it has something to say. With reduced
 * motion it plays none.
 *
 * `stage` is what the toolbox lends it: `figure`, `at()` where it stands,
 * `walk(point)` (a promise, and allowed past the edges), `jump(point)`,
 * `offstage(side)` the x just out of sight, and `seat()` the y it sits at.
 */

// How long nothing must have happened before it gets bored.
const BORED_AFTER_MS = 30_000;
const AWAY_MS = 1_800;
const READ_MS = 10_000;
const INSPECT_MS = 2_800;

class Interrupted extends Error {}

export class Scenes {
  constructor(stage) {
    this.stage = stage;
    this.playing = null;
    this.home = null;
    this.lastActivity = Date.now();
    this.timers = new Set();
  }

  get figure() {
    return this.stage.figure;
  }

  bored() {
    return Date.now() - this.lastActivity >= BORED_AFTER_MS;
  }

  /** Something happened. Returns whether a held coffee was thrown, which is
   * the toolbox's answer to being touched. */
  activity({ touched = false } = {}) {
    this.lastActivity = Date.now();
    // Held at its spot: kept through anything but a touch.
    if (this.figure.is('holds-coffee') && !this.playing) {
      if (touched) {
        this.figure.set('holds-coffee', false);
        this.figure.react('throw');
      }
      return touched;
    }
    this.interrupt();
    return false;
  }

  /** Plays `name`, or one at random; resolves when it is over. */
  async play(name = null) {
    if (this.playing) {
      return false;
    }
    const scenes = {
      coffee: this.coffee,
      book: this.book,
      tinker: this.tinker,
    };
    const names = Object.keys(scenes);
    const chosen = name ?? names[Math.floor(Math.random() * names.length)];
    this.playing = chosen;
    this.home = this.stage.at();
    this.figure.awake();
    try {
      await scenes[chosen].call(this);
      return true;
    } catch (error) {
      if (error instanceof Interrupted) {
        return false;
      }
      throw error;
    } finally {
      this.playing = null;
    }
  }

  interrupt() {
    if (!this.playing) {
      return;
    }
    this.timers.forEach(({ timer, reject }) => {
      clearTimeout(timer);
      reject(new Interrupted());
    });
    this.timers.clear();
    this.putAway();
    this.stage.jump(this.home);
  }

  putAway() {
    [
      'holds-book',
      'holds-tool',
      'is-sitting',
      'is-reading',
      'is-inspecting',
    ].forEach((state) => this.figure.set(state, false));
    this.figure.set('holds-coffee', false);
    this.figure.walking(null);
    this.figure.set('faces-left', false);
  }

  // A pause that an interruption cuts short.
  wait(ms) {
    return new Promise((resolve, reject) => {
      const entry = {
        reject,
        timer: setTimeout(() => {
          this.timers.delete(entry);
          resolve();
        }, ms),
      };
      this.timers.add(entry);
    });
  }

  async walk(point) {
    const seconds = this.stage.walk(point);
    await this.wait(seconds * 1000);
    this.figure.walking(null);
  }

  // Out of sight on the nearer side, and back with something in hand.
  async fetch(holding, to = this.home) {
    const side = this.home.x + 38 > this.stage.width() / 2 ? 'right' : 'left';
    await this.walk({ x: this.stage.offstage(side), y: this.home.y });
    await this.wait(AWAY_MS);
    this.figure.set(holding, true);
    await this.walk(to);
    this.figure.set('faces-left', false);
    return side;
  }

  // It stays holding the cup, steaming, until touched: see activity().
  async coffee() {
    await this.fetch('holds-coffee');
  }

  async book() {
    const seat = { x: this.home.x, y: this.stage.seat() };
    const side = await this.fetch('holds-book', seat);
    this.figure.set('is-sitting', true);
    this.figure.set('is-reading', true);
    await this.wait(READ_MS);
    this.figure.set('is-reading', false);
    this.figure.set('is-sitting', false);
    await this.walk({ x: this.stage.offstage(side), y: seat.y });
    this.figure.set('holds-book', false);
    await this.wait(AWAY_MS / 2);
    await this.walk(this.home);
    this.figure.set('faces-left', false);
  }

  async tinker() {
    this.figure.react('take');
    await this.wait(900);
    this.figure.set('holds-tool', true);
    this.figure.set('is-inspecting', true);
    await this.wait(INSPECT_MS);
    this.figure.set('is-inspecting', false);
    this.figure.set('holds-tool', false);
    this.figure.react('stow');
    await this.wait(1_000);
  }

  stop() {
    this.interrupt();
  }
}
