import { projectGround, roadHalfWidth } from './projection.mjs';
import { RIFLE_RADIUS } from './projectiles.mjs';

export const PLAYER_PROJECTILE_TINTS = Object.freeze([
  '#ffd366', '#ffb83e', '#b5eaff', '#ffe477', '#e4ffc8', '#9bffa9',
]);

export function playerProjectileTintIndex(bullet) {
  if (bullet.taming) return 5;
  if (bullet.shock) return bullet.frost ? 4 : 3;
  if (bullet.frost) return 2;
  return Number(bullet.kind === 'ordnance');
}

// The light trail represents a fixed amount of travel time, not a fraction of
// the current render interpolation. At exactly 60Hz alpha is often zero; using
// previous→interpolated for both ends made live bullets disappear every frame.
export function projectileRenderGeometry(projection, bullet, alpha = 1, result = {}) {
  const x = bullet.previousX + (bullet.x - bullet.previousX) * alpha;
  const y = bullet.previousY + (bullet.y - bullet.previousY) * alpha;
  const duration = bullet.kind === 'ordnance' ? .024 : .018;
  const age = Math.max(0, (bullet.age ?? duration + 1 / 60) - (1 - alpha) / 60);
  const trailTime = Math.min(duration, age);
  result.head = projectGround(projection, x, y, result.head || {});
  result.tail = projectGround(projection, x - bullet.vx * trailTime, y - bullet.vy * trailTime, result.tail || {});
  result.radius = Math.max(.45, (bullet.radius ?? RIFLE_RADIUS) * roadHalfWidth(projection, y));
  result.y = y;
  return result;
}
