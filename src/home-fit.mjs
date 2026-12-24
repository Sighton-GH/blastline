// The home screen is one page at every size. CSS lays it out for each kind of
// screen; this finds the last few percent, so it never needs a scrollbar.
import { clamp } from './core.mjs';

export const FIT_MIN = .55; // smaller than this nobody can read or tap it
export const FIT_MAX = 1.35;

/** Growing must not break lines on a phone, nor push the hero off a small laptop. */
export const homeFitMax = (width, height) => width < height ? clamp(width / 390, 1, 1.2)
  : height <= 500 ? 1 : clamp(width / 1370, 1, FIT_MAX);

/**
 * The scale at which the page fills the room it has. `measure(scale)` applies a
 * scale and answers the height that gives. Text can wrap differently at another
 * size, so the answer is checked and never trusted from arithmetic alone.
 */
export function fitScale(room, measure, { min = FIT_MIN, max = FIT_MAX } = {}) {
  const natural = measure(1);
  if (!(room > 0) || !(natural > 0)) return { scale: 1, fits: true };
  let scale = clamp(room / natural, min, max);
  let height = measure(scale);
  for (let pass = 0; pass < 6 && height > room && scale > min; pass += 1) {
    scale = Math.max(min, Math.min(scale - .005, scale * room / height));
    height = measure(scale);
  }
  return { scale, fits: height <= room + .5 };
}

const LOGO_ASPECT = 900 / 407;
const HERO_ASPECT = 219 / 378;

/** Wide screens leave the scene open on the left, for the game's name and the hero under it. */
export const hasScene = (width, height) => width >= height && height > 500;

/** Where the name goes on a wide screen: as big as the open side allows, and always clear of the hero's face. */
export function titleSpace(width, height, page) {
  if (!hasScene(width, height)) return null;
  const wide = Math.min(page.left * .9, height * .36 * LOGO_ASPECT, Math.max(900, width * .36));
  return { left: (page.left - wide) / 2, top: height * .035, width: wide, height: wide / LOGO_ASPECT };
}

/** Where the hero may stand next to or below the page, or null when it would only peek out from behind. */
export function heroSpace(width, height, page) {
  if (width < height) {
    const free = height - page.bottom - 14, tall = Math.min(height * .34, 300, free);
    return tall >= 140 ? { x: width * .23, y: height * 1.01, height: tall } : null;
  }
  const title = titleSpace(width, height, page);
  if (!title) return null;
  // The line under the name needs a little air too.
  const tall = Math.min(height - title.top - title.height - height * .045, page.left * .96 / HERO_ASPECT, Math.max(585, height * .45));
  return { x: page.left / 2, y: height * 1.005, height: tall };
}
