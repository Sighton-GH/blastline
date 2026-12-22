// Small, purely visual beats for the squad: soldiers go down instead of
// vanishing, recruits step in instead of popping up, and the head count moves
// when it changes. Nothing here touches combat, odds or timing.
const clamp01 = value => Math.max(0, Math.min(1, value));

export const FALL_SECONDS = .72;
export const JOIN_SECONDS = .26;
export const LABEL_SECONDS = .42;
export const FALLEN_CAP = 10;

/** A soldier going down: knees first, over to one side, then gone. */
export function fallPose(age, side = 1, reduced = false, out = {}) {
  const t = clamp01(age / FALL_SECONDS);
  const drop = clamp01(t / .45);
  const eased = drop * drop * (3 - 2 * drop);
  out.rotation = reduced ? 0 : side * eased * 1.35;
  out.squash = 1 - eased * .18;
  out.alpha = t < .5 ? 1 : 1 - (t - .5) / .5;
  return out;
}

/** Height factor of a recruit, `age` seconds after joining. Ends at exactly 1. */
export function joinScale(age, reduced = false) {
  if (reduced || !(age < JOIN_SECONDS)) return 1;
  const t = clamp01(age / JOIN_SECONDS) - 1;
  return Math.max(.8, 1 + 2.4 * t * t * t + 1.4 * t * t);
}

/**
 * How much bigger or smaller than its true size the squad is drawn right after
 * a big gain or loss, so a tripled squad settles into place instead of jumping.
 */
export function settleSize(track, height, now, reduced = false) {
  const age = now - track.sizeAt;
  track.size = reduced || !(track.size > 0) || !(age >= 0 && age < .25) ? height : height + (track.size - height) * Math.exp(-age * 13);
  track.sizeAt = now;
  return Math.min(1.45, Math.max(.7, track.size / height));
}

/** Size and colour of the head count under the squad after a change. */
export function countStyle(age, delta, reduced = false, out = {}) {
  const left = delta && age < LABEL_SECONDS ? 1 - clamp01(age / LABEL_SECONDS) : 0;
  out.scale = reduced ? 1 : 1 + .34 * left * left;
  const mix = Math.sqrt(left);
  const [r, g, b] = delta > 0 ? [142, 255, 160] : [255, 120, 104];
  const part = channel => Math.round(255 + (channel - 255) * mix);
  out.color = left ? `rgb(${part(r)},${part(g)},${part(b)})` : '#fff';
  return out;
}

/**
 * Remember what the squad looked like last frame. `now` is simulation time, so
 * the beats hold still while the game is paused.
 */
export function trackSquad(track, troops, visible, now) {
  if (track.troops === undefined || now < track.now) Object.assign(track, { troops, visible, joinedFrom: visible, joinedAt: -9, countAt: -9, delta: 0 });
  if (troops !== track.troops) {
    // Several gains in a row read as one: keep the direction of the newest.
    track.delta = troops - track.troops; track.countAt = now; track.troops = troops;
  }
  if (visible > track.visible) {
    if (now - track.joinedAt >= JOIN_SECONDS) track.joinedFrom = track.visible;
    track.joinedAt = now;
  }
  track.joinedFrom = Math.min(track.joinedFrom, visible);
  track.visible = visible; track.now = now;
  return track;
}
