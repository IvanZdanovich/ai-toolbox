/**
 * The toolbox character's drawing: the poses of its model sheet (eight poses
 * on a 1344 by 756 picture, kept outside the repository), cut out as they are. Each picture is the
 * sheet's own pixels, lifted off its background and its ground shadow, on a
 * canvas 240 by 270 sheet pixels with the shadow's centre at (120, 258.7), so
 * every pose stands on the same spot: 0.3 figure units a sheet pixel.
 *
 * It is drawn in HTML, not SVG: each moving part is an image on a layer of
 * its own (styles/toolbox.css), which the browser scales once, well, and then
 * moves on the GPU, so a pose stays sharp and steady while it breathes, steps
 * or hops. Parts of an SVG are redrawn every frame at a quick, low quality,
 * and their fine outlines shimmer. The stage is 64 by 72 figure units, one
 * CSS pixel each, scaled to fit, so every pivot is in figure units.
 *
 * The standing pose, the one it spends most of its time in, comes apart, so
 * its arms, legs, lid and eyes move on their own: legs and arms hang behind
 * the box, each with a stub that stays hidden under it when the limb turns;
 * the lid carries the handle and the latch; the pupils sit in the eye whites,
 * clipped to them; the blink is the sleeping figure's closed eyes, at the same
 * spot. Its body is the sleeping figure, with the polishing figure's open eyes
 * and smile; its raised arms are the juggler's.
 *
 * The other poses are one picture each, with vectors over them where
 * something moves on its own: eyelids that blink, the thought bubble's dots,
 * the talking mouth, and the juggled balls, which loop over the cheering
 * picture (the juggler without its balls). The asleep pose's "zZ" is a part
 * of its own, so it can drift, and turn back the right way round when the
 * figure faces left. The ground shadow is drawn here, so it can shrink under
 * a hop.
 */

const src = (name) => new URL(`./poses/${name}.webp`, import.meta.url).href;

const img = (name) =>
  `<img class="tb-image" src="${src(name)}" alt="" draggable="false" />`;

// A part: a layer the size of the stage, so its pivot is in figure units.
const part = (name, className) =>
  `<div class="tb-part ${className}">${img(name)}</div>`;

// Vectors over the pictures, in figure units, for what moves on its own.
const vector = (className, inner) =>
  `<svg class="tb-part tb-vec ${className}" viewBox="0 0 64 72">${inner}</svg>`;

// Each pose's open eyes, as the pictures have them: centre, half-width and
// half-height to the outside of the outline, and the colour of the face
// around them.
const EYES = {
  thinking: [
    [22.55, 43.2, 4.05, 4.2, '#4888eb'],
    [41.15, 43.2, 4.05, 4.2, '#497beb'],
  ],
  cheering: [
    [22.7, 43.35, 3.9, 4.35, '#4989eb'],
    [41.45, 43.35, 4.05, 4.35, '#4a78ea'],
  ],
  polishing: [
    [22.55, 43.35, 4.05, 4.35, '#4a8dec'],
    [41.45, 43.5, 4.05, 4.2, '#4782ea'],
  ],
  reading: [
    [22.3, 45.6, 4.1, 4.1, '#498aed'],
    [41.9, 45.6, 4.1, 4.1, '#4680eb'],
  ],
};

// An eyelid for each eye, in the face's colour, that comes down to blink and
// leaves a shut eye's curve; at rest it is folded away above the eye.
const eyelids = (pose) =>
  vector(
    'tb-eyelids',
    EYES[pose]
      .map(
        ([x, y, rx, ry, face]) => `<g class="tb-eyelid">
            <ellipse cx="${x}" cy="${y}" rx="${rx + 0.6}" ry="${ry + 0.6}" fill="${face}" />
            <path class="tb-ink" d="M${x - rx + 0.7} ${y + 0.3}Q${x} ${y + 2.8} ${x + rx - 0.7} ${y + 0.3}" />
          </g>`
      )
      .join('')
  );

// Talking: an open mouth over the standing pose's smile.
const TALK = vector(
  'tb-talk',
  `<path class="tb-mouth-hole" d="M27.8 47.6Q32 48.3 36.2 47.6Q35.6 52.4 32 52.4Q28.4 52.4 27.8 47.6Z" />
          <path class="tb-tongue" d="M29.8 51.2Q32 49.6 34.2 51.2Q33.2 52.2 32 52.2Q30.8 52.2 29.8 51.2Z" />`
);

// Thinking: the bubble's dots light up in turn, over the drawn ones.
const DOTS = vector(
  'tb-dots',
  [48.42, 53.25, 58]
    .map((x) => `<circle class="tb-dot" cx="${x}" cy="5.22" r="0.95" />`)
    .join('')
);

// Juggling: five balls looping from hand to hand above its head, on a circle
// through both raised hands, hidden below them.
const BALL_COLOURS = ['#f6b93b', '#f87171', '#22d3ee', '#818cf8', '#fb923c'];
const BALLS = vector(
  'tb-juggle',
  `<defs><clipPath id="tb-above-hands"><rect x="-8" y="-8" width="80" height="45.5" /></clipPath></defs>
          <g clip-path="url(#tb-above-hands)"><g class="tb-balls">${BALL_COLOURS.map(
            (colour, i) => {
              const angle = (i * 2 * Math.PI) / BALL_COLOURS.length;
              const x = (32 + 30.5 * Math.sin(angle)).toFixed(2);
              const y = (38 - 30.5 * Math.cos(angle)).toFixed(2);
              return `<circle class="tb-ball" cx="${x}" cy="${y}" r="2.4" fill="${colour}" />`;
            }
          ).join('')}</g></g>`
);

// The other poses: one picture each, with what moves over it.
const POSES = {
  thinking: [part('thinking', 'tb-picture'), eyelids('thinking'), DOTS],
  reading: [part('reading', 'tb-picture'), eyelids('reading')],
  coffee: [part('coffee', 'tb-picture')],
  polishing: [part('polishing', 'tb-picture'), eyelids('polishing')],
  juggling: [part('cheering', 'tb-picture'), eyelids('cheering'), BALLS],
  cheering: [part('cheering', 'tb-picture'), eyelids('cheering')],
  success: [part('success', 'tb-picture')],
  dizzy: [part('dizzy', 'tb-picture')],
};

// The standing pose, back to front.
const STANDING = `
          <div class="tb-pose tb-pose-standing">
            ${part('standing-legL', 'tb-leg tb-leg-left')}
            ${part('standing-legR', 'tb-leg tb-leg-right')}
            ${part('standing-armL', 'tb-arm tb-arm-left')}
            ${part('standing-armR', 'tb-arm tb-arm-right')}
            ${part('standing-armUpL', 'tb-arm-up tb-arm-up-left')}
            ${part('standing-armUpR', 'tb-arm-up tb-arm-up-right')}
            ${part('standing-body', 'tb-box')}
            <div class="tb-part tb-eye-whites">
              ${part('standing-pupils', 'tb-pupils')}
            </div>
            ${part('standing-blink', 'tb-blink')}
            ${TALK}
            <div class="tb-inside"></div>
            ${part('standing-lid', 'tb-lid')}
          </div>`;

const ASLEEP = `
          <div class="tb-pose tb-pose-asleep">
            ${part('asleep', 'tb-sleeper')}
            ${part('asleep-zz', 'tb-zz')}
          </div>`;

export const FIGURE_HTML = `
<div class="toolbox" aria-hidden="true">
  <div class="tb-stage">
    <div class="tb-part tb-walker">
      <div class="tb-shadow"></div>
      <div class="tb-part tb-actor">
        <div class="tb-part tb-body">${STANDING}${ASLEEP}
          ${Object.entries(POSES)
            .map(
              ([name, layers]) =>
                `<div class="tb-pose tb-pose-${name}">${layers.join('')}</div>`
            )
            .join('\n          ')}
        </div>
      </div>
    </div>
  </div>
</div>`;
