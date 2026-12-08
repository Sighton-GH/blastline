// Pure spatial helpers for bounded target acquisition and swept projectile hits.
// Buckets are column-major and contain enemies at their CURRENT position.
// Gameplay lanes are intentionally independent: narrow projectile queries need
// spatial columns, not the entire third of the road occupied by a lane.
import { vehicleBodyScreenHitTime } from './vehicle-hit-geometry.mjs';

const GRID_MIN_X = -1.1;
const GRID_WIDTH = 2.2;

export function createEnemyBuckets(depthCount, columns = 12) {
  const buckets = Array.from({ length: depthCount * columns }, () => []);
  buckets.records = []; buckets.usedRecords = 0; buckets.querySerial = 0;
  return buckets;
}

export function clearEnemyBuckets(buckets) {
  for (const bucket of buckets) bucket.length = 0;
  buckets.usedRecords = 0;
}

export function depthCell(y, count) {
  return Math.max(0, Math.min(count - 1, Math.floor(y * count)));
}

function columnFor(x, columns) {
  return Math.max(0, Math.min(columns - 1, Math.floor((x - GRID_MIN_X) * columns / GRID_WIDTH)));
}

export function indexEnemy(buckets, depthCount, enemy) {
  const columns = buckets.length / depthCount;
  const index = buckets.usedRecords++;
  const record = buckets.records[index] || (buckets.records[index] = { enemy: null, seen: 0 });
  record.enemy = enemy; record.seen = 0;
  const bounds = enemy.hitGeometry?.bounds;
  const firstColumn = columnFor(bounds?.minX ?? enemy.x, columns);
  const lastColumn = columnFor(bounds?.maxX ?? enemy.x, columns);
  const firstCell = depthCell(bounds?.minY ?? enemy.y, depthCount);
  const lastCell = depthCell(bounds?.maxY ?? enemy.y, depthCount);
  for (let column = firstColumn; column <= lastColumn; column++) {
    for (let cell = firstCell; cell <= lastCell; cell++) buckets[column * depthCount + cell].push(record);
  }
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
  const columns = buckets.length / count;
  const firstColumn = columnFor(bullet.x - range, columns);
  const lastColumn = columnFor(bullet.x + range, columns);
  const lastCell = depthCell(engagementY, count);
  const query = ++buckets.querySerial;
  let best = null, bestY = -Infinity;
  for (let cell = depthCell(bullet.y, count); cell >= lastCell; cell--) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      for (const record of buckets[column*count + cell]) {
        if (record.seen === query) continue;
        record.seen = query;
        const enemy = record.enemy, aim = enemy.hitGeometry?.aim || enemy;
        if (enemy.dead || enemy.charmed || enemy.damageEligible === false || enemy.y < engagementY || aim.y >= bullet.y ||
            Math.abs(aim.x - bullet.x) > range) continue;
        if (!best || aim.y > bestY || (aim.y === bestY && enemy.id < best.id)) { best = enemy; bestY = aim.y; }
      }
    }
    // A tall hull can enter a cell before its aim centre does. Keep descending
    // until no still-unvisited centre can be closer than the chosen target.
    if (best && bestY >= cell / count) return best;
  }
  return best;
}

function boxSegmentTime(x0, y0, x1, y1, radiusX, radiusY) {
  let enter = 0, leave = 1;
  const dx = x1 - x0, dy = y1 - y0;
  if (dx === 0) { if (Math.abs(x0) > radiusX) return Infinity; }
  else { const a = (-radiusX-x0)/dx, b = (radiusX-x0)/dx; enter = Math.max(enter,Math.min(a,b)); leave = Math.min(leave,Math.max(a,b)); }
  if (dy === 0) { if (Math.abs(y0) > radiusY) return Infinity; }
  else { const a = (-radiusY-y0)/dy, b = (radiusY-y0)/dy; enter = Math.max(enter,Math.min(a,b)); leave = Math.min(leave,Math.max(a,b)); }
  return enter <= leave ? enter : Infinity;
}

export function projectedEnemyHitTime(sweep, geometry) {
  const { start, end, radius } = sweep;
  const { current, previous } = geometry;
  const radiusX = Math.max(current.radiusX, previous.radiusX) + radius;
  const radiusY = Math.max(current.radiusY, previous.radiusY) + radius;
  const x0 = start.x - previous.x, y0 = start.y - previous.y;
  const x1 = end.x - current.x, y1 = end.y - current.y;
  // Grid cells are conservative, so nearby cells often produce actors the
  // relative sweep cannot reach. Leave subpixel boundary cases to the solver.
  const outsideX = radiusX + 1, outsideY = radiusY + 1;
  if ((x0 > outsideX && x1 > outsideX) || (x0 < -outsideX && x1 < -outsideX)
    || (y0 > outsideY && y1 > outsideY) || (y0 < -outsideY && y1 < -outsideY)) return Infinity;
  // Spatial cells can contain a nearby vehicle without its conservative body
  // envelope crossing this sweep. Reject those before the finer contour work.
  if (geometry.kind === 'vehicle' && boxSegmentTime(x0,y0,x1,y1,radiusX,radiusY) === Infinity) return Infinity;
  const screenTime = geometry.kind === 'vehicle'
    ? vehicleBodyScreenHitTime(geometry.body, x0, y0, x1, y1, geometry.previousHeight, geometry.currentHeight, radius)
    : geometry.kind === 'box' ? boxSegmentTime(x0,y0,x1,y1,radiusX,radiusY)
      : segmentCircleTime(x0/radiusX,y0/radiusY,x1/radiusX,y1/radiusY,1);
  if (screenTime === Infinity) return Infinity;
  return screenTime * end.scale / ((1-screenTime)*start.scale + screenTime*end.scale);
}

export function collectProjectileHits(buckets, count, bullet, engagementY, padding, hits, sweep = null) {
  hits.length = 0;
  const radius = Math.max(0, bullet.radius || 0);
  if (!sweep) padding += radius;
  const columns = buckets.length / count;
  const firstColumn = columnFor((sweep?.bounds.minX ?? Math.min(bullet.previousX, bullet.x)) - padding, columns);
  const lastColumn = columnFor((sweep?.bounds.maxX ?? Math.max(bullet.previousX, bullet.x)) + padding, columns);
  const firstCell = depthCell((sweep?.bounds.minY ?? Math.min(bullet.previousY, bullet.y)) - padding, count);
  const lastCell = depthCell((sweep?.bounds.maxY ?? Math.max(bullet.previousY, bullet.y)) + padding, count);
  const query = ++buckets.querySerial;
  for (let column = firstColumn; column <= lastColumn; column++) {
    for (let cell = firstCell; cell <= lastCell; cell++) {
      for (const record of buckets[column*count + cell]) {
        if (record.seen === query) continue;
        record.seen = query;
        const enemy = record.enemy;
        if (enemy.dead || enemy.charmed || enemy.damageEligible === false || enemy.y < engagementY ||
            enemy.id === bullet.lastHitId || bullet.hitIds?.includes(enemy.id)) continue;
        const t = sweep && enemy.hitGeometry ? projectedEnemyHitTime(sweep,enemy.hitGeometry) : segmentCircleTime(
          bullet.previousX - (enemy.previousX ?? enemy.x),
          bullet.previousY - (enemy.previousY ?? enemy.y),
          bullet.x - enemy.x, bullet.y - enemy.y, .038 * enemy.scale + radius
        );
        if (t !== Infinity) {
          // The caller already reuses this scratch result for every projectile.
          // Keep contact records alongside it so dense pierce builds do not
          // allocate a fresh object for every contact on every simulation step.
          const records = hits.records || (hits.records = []);
          const record = records[hits.length] || (records[hits.length] = { enemy: null, t: 0 });
          record.enemy = enemy; record.t = t;
          hits.push(record);
        }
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
