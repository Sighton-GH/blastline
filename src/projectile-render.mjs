import { projectGround, roadHalfWidth } from './projection.mjs';
import { RIFLE_RADIUS } from './projectiles.mjs';

export const PLAYER_PROJECTILE_TINTS = Object.freeze([
  '#ffd366', '#ffb83e', '#b5eaff', '#ffe477', '#e4ffc8', '#9bffa9',
]);

// Hot centre of each tracer, in the same order as the tints around it.
export const PLAYER_TRACER_CORES = Object.freeze([
  '#fff3bd', '#ffe6a8', '#f1fbff', '#fffbd6', '#f8fff0', '#e6ffe9',
]);

// Wider light around it, added to the road rather than painted over it.
export const PLAYER_TRACER_GLOWS = Object.freeze([
  '#ff9d1f', '#ff7a1a', '#3fa9ff', '#ffc02e', '#8fe04a', '#2fe04a',
]);

export function playerProjectileTintIndex(bullet) {
  if (bullet.taming) return 5;
  if (bullet.shock) return bullet.frost ? 4 : 3;
  if (bullet.frost) return 2;
  return Number(bullet.kind === 'ordnance');
}

const BARREL_SETTLE = .11, settleBarrel = {}, settleStart = {};

// The light trail represents a fixed amount of travel time, not a fraction of
// the current render interpolation. At exactly 60Hz alpha is often zero; using
// previous→interpolated for both ends made live bullets disappear every frame.
export function projectileRenderGeometry(projection, bullet, alpha = 1, result = {}) {
  const x = bullet.previousX + (bullet.x - bullet.previousX) * alpha;
  const y = bullet.previousY + (bullet.y - bullet.previousY) * alpha;
  const duration = bullet.kind === 'ordnance' ? .032 : .026;
  const age = Math.max(0, (bullet.age ?? duration + 1 / 60) - (1 - alpha) / 60);
  const trailTime = Math.min(duration, age);
  result.head = projectGround(projection, x, y, result.head || {});
  result.tail = projectGround(projection, x - bullet.vx * trailTime, y - bullet.vy * trailTime, result.tail || {});
  // A squad round leaves the raised barrel and settles onto its path at once.
  if (age < BARREL_SETTLE && bullet.lastHitId === -1 && bullet.originY !== undefined) {
    const barrel = projectGround(projection, bullet.originX, bullet.originY, settleBarrel);
    const start = projectGround(projection, x - bullet.vx * age, y - bullet.vy * age, settleStart);
    const lift = 1 - age / BARREL_SETTLE, back = 1 - (age - trailTime) / BARREL_SETTLE;
    const dx = barrel.x - start.x, dy = barrel.y - start.y;
    result.head.x += dx * lift; result.head.y += dy * lift;
    result.tail.x += dx * back; result.tail.y += dy * back;
  }
  result.radius = Math.max(.45, (bullet.radius ?? RIFLE_RADIUS) * roadHalfWidth(projection, y));
  result.y = y;
  return result;
}

// The illustration rotates within the circular damage marker, never outside it.
export function drawHostileShotCore(target, geometry, sprite) {
  const { head, tail, radius } = geometry;
  if (!sprite || radius < 2) return false;
  const scale = 1.92 * radius / Math.hypot(sprite.width, sprite.height);
  const width = sprite.width * scale;
  const height = sprite.height * scale;
  const dx = head.x - tail.x, dy = head.y - tail.y;
  const length = Math.hypot(dx, dy);
  const ux = length > 0 ? dx / length : 0;
  const uy = length > 0 ? dy / length : 1;
  target.save();
  target.transform(-uy, ux, -ux, -uy, head.x, head.y);
  target.drawImage(sprite, -width * .5, -height * .5, width, height);
  target.restore();
  return true;
}
