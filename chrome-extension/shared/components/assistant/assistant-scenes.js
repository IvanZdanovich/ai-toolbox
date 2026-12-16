/**
 * What the toolbox does when it is bored: short scenes played now and then
 * when nothing has happened for a while. It fetches a coffee and holds it,
 * sipping, until touched, when it throws it away; fetches a book and reads it
 * sitting on the bottom bar; takes a tool out of itself, wonders at it and
 * puts it back; strolls along the bottom, looks around and hums its way back;
 * juggles three nuts from inside itself and takes a bow; or polishes itself
 * with a cloth until it shines. Anything that happens ends a scene at once and puts it back where it
 * stood, so it is never away when it has something to say. With reduced
 * motion it plays none.
 *
 * `stage` is what the toolbox lends it: `figure`, `at()` where it stands,
 * `walk(point)` (a promise, and allowed past the edges), `jump(point)`,
 * `offstage(side)` the x just out of sight, and `seat()` the y it sits at.
 * `random` picks the scene, and where a stroll goes.
 */

// How long nothing must have happened before it gets bored.
const BORED_AFTER_MS = 30_000;
const AWAY_MS = 1_800;
const READ_MS = 10_000;
const INSPECT_MS = 2_800;
const TAKE_MS = 900;
const STOW_MS = 1_000;
const LOOK_AROUND_MS = 1_800;
const JUGGLE_MS = 4_800;
const BOW_MS = 900;
const POLISH_MS = 3_600;
const SHINE_MS = 1_100;
// The figure's width and a margin: how far from the right edge a stroll stops.
const STROLL_ROOM = 90;

// Everything a scene may leave it holding or doing.
const SCENE_STATES = [
  'holds-coffee',
  'holds-book',
  'holds-tool',
  'holds-cloth',
  'is-sitting',
  'is-reading',
  'is-inspecting',
  'is-juggling',
  'is-polishing',
];

class Interrupted extends Error {}

export class Scenes {
  constructor(stage, { random = Math.random } = {}) {
    this.stage = stage;
    this.random = random;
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
      stroll: this.stroll,
      juggle: this.juggle,
      polish: this.polish,
    };
    const names = Object.keys(scenes);
    const chosen = name ?? names[Math.floor(this.random() * names.length)];
    this.playing = chosen;
    this.home = this.stage.at();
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
    SCENE_STATES.forEach((state) => this.figure.set(state, false));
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
    await this.wait(TAKE_MS);
    this.figure.set('holds-tool', true);
    this.figure.set('is-inspecting', true);
    await this.wait(INSPECT_MS);
    this.figure.set('is-inspecting', false);
    this.figure.set('holds-tool', false);
    this.figure.react('stow');
    await this.wait(STOW_MS);
  }

  // Somewhere along the line it stands on, a look around, and back humming.
  async stroll() {
    const room = Math.max(0, this.stage.width() - STROLL_ROOM);
    await this.walk({ x: Math.round(this.random() * room), y: this.home.y });
    this.figure.react('glance');
    await this.wait(LOOK_AROUND_MS);
    this.figure.react('hum');
    await this.walk(this.home);
    this.figure.set('faces-left', false);
  }

  async juggle() {
    this.figure.react('take');
    await this.wait(TAKE_MS);
    this.figure.set('is-juggling', true);
    await this.wait(JUGGLE_MS);
    this.figure.set('is-juggling', false);
    this.figure.react('bow');
    await this.wait(BOW_MS);
    this.figure.react('stow');
    await this.wait(STOW_MS);
  }

  async polish() {
    this.figure.react('take');
    await this.wait(TAKE_MS);
    this.figure.set('holds-cloth', true);
    this.figure.set('is-polishing', true);
    await this.wait(POLISH_MS);
    this.figure.set('is-polishing', false);
    this.figure.react('shine');
    await this.wait(SHINE_MS);
    // Held while it is put away, so it is the cloth that goes in.
    this.figure.react('stow');
    await this.wait(STOW_MS);
    this.figure.set('holds-cloth', false);
  }

  stop() {
    this.interrupt();
  }
}
