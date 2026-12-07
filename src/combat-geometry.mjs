// Pure spatial helpers for bounded target acquisition and swept projectile hits.
// Buckets are lane-major and contain enemies at their CURRENT depth.
export function depthCell(y, count) {
  return Math.max(0, Math.min(count - 1, Math.floor(y * count)));
}

function laneFor(x) {
  return x <= -.29 ? 0 : x <= .29 ? 1 : 2;
}

// First intersection of a segment with a circle at the origin, or Infinity.
// Relative endpoints also handle moving targets, reverse ricochets, and fast shots.
export function segmentCircleTime(x0, y0, x1, y1, radius) {
  const c = x0*x0 + y0*y0 - radius*radius;
  if (c <= 0) return 0;
  const dx = x1-x0, dy = y1-y0;
  const a = dx*dx + dy*dy;
  if (a === 0) return Infinity;
  const b = x0*dx + y0*dy;
  const discriminant = b*b - a*c;
  if (discriminant < 0) return Infinity;
  const t = (-b - Math.sqrt(discriminant)) / a;
  return t >= 0 && t <= 1 ? t : Infinity;
}

export function findAimTarget(buckets, count, bullet, engagementY, range = .10) {
  const firstLane = laneFor(bullet.x - range);
  const lastLane = laneFor(bullet.x + range);
  const lastCell = depthCell(engagementY, count);
  for (let cell = depthCell(bullet.y, count); cell >= lastCell; cell--) {
    let best = null;
    for (let lane = firstLane; lane <= lastLane; lane++) {
      for (const enemy of buckets[lane*count + cell]) {
        if (enemy.dead || enemy.charmed || enemy.y < engagementY || enemy.y >= bullet.y ||
            Math.abs(enemy.x - bullet.x) > range) continue;
        if (!best || enemy.y > best.y || (enemy.y === best.y && enemy.id < best.id)) best = enemy;
      }
    }
    if (best) return best;
  }
  return null;
}

export function collectProjectileHits(buckets, count, bullet, engagementY, padding, hits) {
  hits.length = 0;
  const firstLane = laneFor(Math.min(bullet.previousX, bullet.x) - padding);
  const lastLane = laneFor(Math.max(bullet.previousX, bullet.x) + padding);
  const firstCell = depthCell(Math.min(bullet.previousY, bullet.y) - padding, count);
  const lastCell = depthCell(Math.max(bullet.previousY, bullet.y) + padding, count);
  for (let lane = firstLane; lane <= lastLane; lane++) {
    for (let cell = firstCell; cell <= lastCell; cell++) {
      for (const enemy of buckets[lane*count + cell]) {
        if (enemy.dead || enemy.charmed || enemy.y < engagementY ||
            enemy.id === bullet.lastHitId || bullet.hitIds?.includes(enemy.id)) continue;
        const t = segmentCircleTime(
          bullet.previousX - (enemy.previousX ?? enemy.x),
          bullet.previousY - (enemy.previousY ?? enemy.y),
          bullet.x - enemy.x, bullet.y - enemy.y, .038 * enemy.scale
        );
        if (t !== Infinity) hits.push({ enemy, t });
      }
    }
  }
  if (hits.length > 1) hits.sort((a,b) => a.t-b.t || a.enemy.id-b.enemy.id);
  return hits;
}

export function bossCrossingTime(bullet, boss) {
  if (!boss) return Infinity;
  const y0 = bullet.previousY - (boss.previousY ?? boss.y);
  const y1 = bullet.y - boss.y;
  if (y0 < 0 || y1 > 0 || y0 === y1) return Infinity;
  const t = y0 / (y0 - y1);
  const x0 = bullet.previousX - (boss.previousX ?? boss.x);
  const x1 = bullet.x - boss.x;
  return Math.abs(x0 + (x1-x0)*t) < .13 ? t : Infinity;
}

export function fullVolleySize(soldiers, veterans, projectiles, frenzy) {
  return (soldiers + veterans) * (projectiles + (frenzy ? 2 : 0));
}
