import { roadHalfWidthAtRow } from './projection.mjs';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// A newborn killed before the next display frame still has a real death event.
// Separate its existing corpse from its sibling without moving either collider,
// extending corpse lifetime, delaying damage, or inventing an alive interval.
export function splitDeathPose(enemy, projection, screen, height, aspect, result = {}, deathLife = enemy.deathLife) {
  result.active = enemy.dead === true && enemy.instantSplitDeath === true && Math.abs(enemy.splitSide) === 1;
  if (!result.active) return result;
  const age = clamp(.24 - deathLife, 0, .24);
  const progress = age / .24;
  const collapse = clamp((age - .052) / .188, 0, 1);
  const ease = progress * (2 - progress);
  const angle = enemy.splitSide * (.14 + .68 * collapse);
  const sine = Math.sin(angle), cosine = Math.cos(angle), halfWidth = height * aspect / 2;
  // The complete rotated image rectangle is constrained to the road at its
  // highest row. This conservative bound also contains both motion-streak ends.
  const minX = -halfWidth * cosine + Math.min(0, height * sine);
  const maxX = halfWidth * cosine + Math.max(0, height * sine);
  const minY = -height * cosine - Math.abs(halfWidth * sine);
  const maxY = Math.abs(halfWidth * sine);
  const y = screen.y + height * .10 * collapse;
  const roadHalf = Math.max(0, roadHalfWidthAtRow(projection, y + minY) - 1.5);
  const left = projection.centerX - roadHalf, right = projection.centerX + roadHalf;
  const separation = enemy.splitSource === 'transport' ? (enemy.splitOuter ? .60 : .17) : .31;
  const desiredX = screen.x + enemy.splitSide * height * (separation + .16 * ease);
  const x = clamp(desiredX, left - minX, right - maxX);
  result.x = x; result.y = y; result.rotation = angle;
  result.progress = progress;
  result.stage = age < .035 ? 'emergence' : age < .096 ? 'impact' : 'collapse';
  result.opacity = 1 - collapse ** 1.3;
  result.traceAlpha = .62 * Math.max(0, 1 - age / .11) ** 2;
  result.impactAlpha = .76 * Math.max(0, 1 - Math.abs(age - .055) / .037);
  result.traceFromX = clamp(screen.x, left, right);
  result.traceFromY = screen.y - height * .44;
  result.traceToX = x + height * .44 * sine;
  result.traceToY = y - height * .44 * cosine;
  result.left = x + minX; result.right = x + maxX;
  result.top = y + minY; result.bottom = y + maxY;
  result.roadLeft = left; result.roadRight = right;
  return result;
}
