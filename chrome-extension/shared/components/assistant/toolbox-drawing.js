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
 * "cheering" is the juggler without the balls. The asleep pose's "zZ" is a
 * part of its own, so it can be turned back the right way round when the
 * figure faces left. The ground shadow is drawn here, so it can shrink under
 * a hop.
 */

const src = (name) => new URL(`./poses/${name}.webp`, import.meta.url).href;

const img = (name) =>
  `<img class="tb-image" src="${src(name)}" alt="" draggable="false" />`;

// A part: a layer the size of the stage, so its pivot is in figure units.
const part = (name, className) =>
  `<div class="tb-part ${className}">${img(name)}</div>`;

const POSES = [
  'thinking',
  'reading',
  'coffee',
  'polishing',
  'juggling',
  'cheering',
  'success',
  'dizzy',
];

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
          ${POSES.map((name) => part(name, `tb-pose tb-pose-${name}`)).join('\n          ')}
        </div>
      </div>
    </div>
  </div>
</div>`;
