// Picks how sharply to draw, from the frame times this device really delivers.
// Nothing here changes the rules: only canvas resolution and how many sparks fly.

export const QUALITY_STEPS = Object.freeze([
  Object.freeze({ scale: 1, sparks: 1 }),
  Object.freeze({ scale: .82, sparks: .75 }),
  Object.freeze({ scale: .68, sparks: .5 }),
  Object.freeze({ scale: .56, sparks: .35 }),
]);
const WINDOW = 48, SLOW_MS = 25, STUCK_MS = 45;

export function createQualityGovernor() {
  return { level: 0, window: [], rest: 0, recoverAfter: 0, sinceRaise: Infinity, before: 0, capped: false, crowded: false };
}

const sorted = values => values.slice().sort((a, b) => a - b);

/** Feed one frame gap in milliseconds. Returns true when the level changed. */
export function observeFrame(governor, elapsedMs) {
  const ms = Number(elapsedMs) || 0;
  if (!(ms > 0) || ms > 400) return false; // a hidden tab or a breakpoint, not a slow frame
  governor.sinceRaise += ms;
  governor.recoverAfter = Math.max(0, governor.recoverAfter - ms);
  if (governor.rest > 0) { governor.rest -= ms; return false; }
  governor.window.push(ms);
  if (governor.window.length < WINDOW) return false;
  const order = sorted(governor.window), median = order[WINDOW >> 1];
  const slow = order.filter(value => value > SLOW_MS).length / WINDOW;
  const stuck = order.filter(value => value > STUCK_MS).length / WINDOW;
  const even = order[Math.floor(WINDOW * .9)] - order[Math.floor(WINDOW * .1)] < 3;
  governor.window = governor.window.slice(WINDOW >> 1);

  // A phone saving battery shows 30 even frames a second whatever is drawn.
  // Blurring the picture gains nothing there. A weak phone looks the same at
  // first, so only the last step settles it, and then full sharpness comes back.
  if (governor.capped) {
    if (median <= SLOW_MS) governor.capped = false;
    // It was a weak phone after all: go back down and do not test this again.
    else if (median > 37 || stuck > .25) { governor.capped = false; governor.capTried = true; return moveTo(governor, QUALITY_STEPS.length - 1, 900); }
    return false;
  }
  if (!governor.capTried && governor.level === QUALITY_STEPS.length - 1 && even && median > 30 && median < 37 && governor.before > 30 && governor.before < 37) {
    governor.capped = true; governor.before = 0;
    return moveTo(governor, 0, 2000);
  }
  if (slow > (governor.crowded ? .2 : .4) && governor.level < QUALITY_STEPS.length - 1) {
    // Dropping again soon after coming back means the device sits on the edge:
    // wait longer each time instead of flickering between two sharpnesses.
    governor.backoff = governor.sinceRaise < 15_000 ? Math.min(120_000, (governor.backoff || 12_000) * 2) : 12_000;
    governor.recoverAfter = governor.backoff;
    governor.before = median;
    return moveTo(governor, Math.min(QUALITY_STEPS.length - 1, governor.level + (stuck > .4 ? 2 : 1)), 900);
  }
  if (governor.level > 0 && slow < .08 && governor.recoverAfter <= 0) {
    governor.sinceRaise = 0;
    return moveTo(governor, governor.level - 1, 1500);
  }
  return false;
}

function moveTo(governor, level, rest) {
  const changed = level !== governor.level;
  governor.level = level; governor.window = []; governor.rest = rest;
  return changed;
}

/** Milliseconds between drawn frames. 0 draws on every callback. */
export function drawInterval({ active, home, settling, refreshMs = 16.7, touch = false }) {
  // Behind a menu almost nothing moves, so a still scene need not cost a full
  // battery: the Armory alone is a good part of every run.
  if (!active && !settling) return home ? 33 : 66;
  // A 120 Hz phone would draw everything twice for one step of the game.
  return touch && refreshMs < 9.5 ? 16 : 0;
}

export function frameDue(pacer, timestamp, interval, force = false) {
  if (!force && interval > 0 && timestamp - pacer.last < interval - 2) return false;
  pacer.last = timestamp;
  return true;
}
