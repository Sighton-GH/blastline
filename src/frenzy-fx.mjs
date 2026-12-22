// Frenzy, told in three beats: it hits, it runs, it lets go. Timing is pure and
// tested; painting stays off the lanes, where enemies and warnings must read.

import { BEAT_SECONDS } from './music.mjs';

export const FRENZY_ATTACK = .55;
export const FRENZY_RELEASE = .6;
export const FRENZY_WARNING = 1.2;
// Pulses follow the music's beat (2.2 a second), under the three-a-second
// limit for flashing light.
export const FRENZY_BEAT = BEAT_SECONDS;

const clamp01 = value => Math.max(0, Math.min(1, value));

/** Everything the renderer needs for one instant. `left` seconds remain, `fade` counts down after it ends; `beatPhase` is where the music is in its beat, when it plays. */
export function frenzyLook(age, left, fade, reducedMotion = false, result = {}, beatPhase = null) {
  const active = left > 0;
  const beat = active ? 1 - (beatPhase ?? (age % FRENZY_BEAT) / FRENZY_BEAT) : 0;
  const pulse = beat * beat;
  const attack = active && age < FRENZY_ATTACK ? 1 - age / FRENZY_ATTACK : 0;
  const ending = active ? clamp01(left / FRENZY_WARNING) : 0;
  result.power = active ? clamp01(age / .08) * (.55 + .45 * ending) : clamp01(fade / FRENZY_RELEASE) * .55;
  result.edge = active ? result.power * (reducedMotion ? .62 : .58 + .3 * pulse + .35 * attack) : result.power;
  result.pulse = reducedMotion ? 0 : pulse;
  result.shock = attack > 0 && !reducedMotion ? 1 - attack : -1;
  result.flash = reducedMotion || !active ? 0 : Math.max(0, 1 - age / .16) * .2;
  result.title = active && age < .8 ? Math.min(1, (.8 - age) / .3) : 0;
  result.titleScale = reducedMotion ? 1 : 1 + .62 * Math.pow(Math.max(0, 1 - age / .17), 2) + .05 * pulse;
  result.streaks = reducedMotion ? 0 : result.power;
  return result;
}

/** Edge light, painted once per size and only stamped afterwards. */
export function paintFrenzyEdge(target, width, height) {
  const reach = Math.min(width, height) * .2;
  const strip = (x0, y0, x1, y1, rx, ry, rw, rh, color) => {
    const fill = target.createLinearGradient(x0, y0, x1, y1);
    fill.addColorStop(0, `rgba(${color},.95)`); fill.addColorStop(.16, `rgba(${color},.46)`);
    fill.addColorStop(.5, `rgba(${color},.12)`); fill.addColorStop(1, `rgba(${color},0)`);
    target.fillStyle = fill; target.fillRect(rx, ry, rw, rh);
  };
  target.globalCompositeOperation = 'lighter';
  strip(0, 0, reach, 0, 0, 0, reach, height, '40,190,255');
  strip(width, 0, width - reach, 0, width - reach, 0, reach, height, '40,190,255');
  strip(0, height, 0, height - reach * .8, 0, height - reach * .8, width, reach * .8, '120,120,255');
  strip(0, 0, 0, reach * .45, 0, 0, width, reach * .45, '40,190,255');
}

/** Rushing light on both sides of the deck. One path, one stroke per frame. */
export function traceFrenzyStreaks(target, width, height, centerX, vanishY, edgeSlope, clock, count = 11) {
  target.beginPath();
  for (const side of [-1, 1]) {
    for (let index = 0; index < count; index += 1) {
      const seed = index * .61803 + (side > 0 ? .37 : 0);
      const run = (seed * 7.13 + clock * (1.15 + (index % 3) * .22)) % 1;
      const near = run * run, far = Math.max(0, near - .07 - near * .16);
      const slope = edgeSlope * (1.12 + (seed % 1) * 1.5);
      const span = height - vanishY;
      target.moveTo(centerX + side * slope * span * (.2 + far), vanishY + span * (.2 + far) * .98);
      target.lineTo(centerX + side * slope * span * (.2 + near), vanishY + span * (.2 + near) * .98);
    }
  }
}
