// Pure spatial helpers for bounded target acquisition and swept projectile hits.
// Buckets are column-major and contain enemies at their CURRENT position.
// Gameplay lanes are intentionally independent: narrow projectile queries need
// spatial columns, not the entire third of the road occupied by a lane.
import { vehicleBodyScreenHitTime } from './vehicle-hit-geometry.mjs';
import { MAX_ACTIVE_ENEMIES } from './core.mjs';

const GRID_MIN_X = -1.1;
const GRID_WIDTH = 2.2;
const SCREEN_CELL_SIZE = 28;
const SCREEN_MAX_COLUMNS = 48;
const SCREEN_MAX_ROWS = 40;
const SCREEN_WORDS = Math.ceil(MAX_ACTIVE_ENEMIES / 32);

function createScreenIndex() {
  return { projection: 0, width: 0, height: 0, columns: 0, rows: 0, cellWidth: 1, cellHeight: 1,
    columnBits: new Uint32Array(SCREEN_MAX_COLUMNS * SCREEN_WORDS), rowBits: new Uint32Array(SCREEN_MAX_ROWS * SCREEN_WORDS),
    complete: true, indexed: 0 };
}

function validScreenBounds(bounds) {
  return !!bounds && !!bounds.projection && bounds.width > 0 && bounds.height > 0 &&
    Number.isFinite(bounds.minX) && Number.isFinite(bounds.minY) &&
    Number.isFinite(bounds.maxX) && Number.isFinite(bounds.maxY) &&
    Number.isFinite(bounds.width) && Number.isFinite(bounds.height) &&
    bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY;
}

function configureScreenIndex(screen, bounds) {
  if (screen.width !== bounds.width || screen.height !== bounds.height) {
    const columns = Math.max(1, Math.min(SCREEN_MAX_COLUMNS, Math.ceil(bounds.width / SCREEN_CELL_SIZE)));
    const rows = Math.max(1, Math.min(SCREEN_MAX_ROWS, Math.ceil(bounds.height / SCREEN_CELL_SIZE)));
    screen.columns = columns; screen.rows = rows;
    screen.cellWidth = bounds.width / columns; screen.cellHeight = bounds.height / rows;
    screen.width = bounds.width; screen.height = bounds.height;
  }
  screen.projection = bounds.projection;
}

function screenColumnFor(x, screen) {
  return Math.max(0, Math.min(screen.columns - 1, Math.floor(x / screen.cellWidth)));
}

function screenRowFor(y, screen) {
  return Math.max(0, Math.min(screen.rows - 1, Math.floor(y / screen.cellHeight)));
}

function canUseScreenIndex(screen, usedRecords, bounds) {
  return !!screen && screen.complete && screen.indexed === usedRecords && !!screen.projection &&
    validScreenBounds(bounds) && bounds.projection === screen.projection &&
    bounds.width === screen.width && bounds.height === screen.height;
}

export function createEnemyBuckets(depthCount, columns = 12) {
  const buckets = Array.from({ length: depthCount * columns }, () => []);
  buckets.records = []; buckets.usedRecords = 0; buckets.querySerial = 0;
  buckets.screen = createScreenIndex();
  return buckets;
}

export function clearEnemyBuckets(buckets) {
  for (const bucket of buckets) bucket.length = 0;
  const screen = buckets.screen;
  if (screen) {
    screen.columnBits.fill(0);
    screen.rowBits.fill(0);
    screen.projection = 0;
    screen.complete = true;
    screen.indexed = 0;
  }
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
  const screen = buckets.screen;
  if (!screen?.complete) return;
  const screenBounds = enemy.hitGeometry?.screenBounds;
  if (index >= MAX_ACTIVE_ENEMIES || !validScreenBounds(screenBounds)) {
    screen.complete = false;
    return;
  }
  if (!screen.projection) configureScreenIndex(screen, screenBounds);
  if (screen.projection !== screenBounds.projection || screen.width !== screenBounds.width || screen.height !== screenBounds.height) {
    screen.complete = false;
    return;
  }
  const firstScreenColumn = screenColumnFor(screenBounds.minX, screen);
  const lastScreenColumn = screenColumnFor(screenBounds.maxX, screen);
  const firstScreenRow = screenRowFor(screenBounds.minY, screen);
  const lastScreenRow = screenRowFor(screenBounds.maxY, screen);
  const word = index >>> 5, mask = 1 << (index & 31);
  for (let column = firstScreenColumn; column <= lastScreenColumn; column++) screen.columnBits[column * SCREEN_WORDS + word] |= mask;
  for (let row = firstScreenRow; row <= lastScreenRow; row++) screen.rowBits[row * SCREEN_WORDS + word] |= mask;
  screen.indexed += 1;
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

function appendProjectileHit(hits, enemy, t) {
  const records = hits.records || (hits.records = []);
  const record = records[hits.length] || (records[hits.length] = { enemy: null, t: 0 });
  record.enemy = enemy; record.t = t;
  hits.push(record);
}

function orderedProjectileHits(hits) {
  if (hits.length > 1) hits.sort((a,b) => a.t-b.t || a.enemy.id-b.enemy.id);
  return hits;
}

function collectScreenProjectileHits(buckets, screen, bullet, engagementY, hits, sweep, bounds) {
  const { minX, maxX, minY, maxY } = bounds;
  const { lastHitId, hitIds } = bullet;
  const firstColumn = screenColumnFor(minX, screen) * SCREEN_WORDS;
  const lastColumn = screenColumnFor(maxX, screen) * SCREEN_WORDS;
  const firstRow = screenRowFor(minY, screen) * SCREEN_WORDS;
  const lastRow = screenRowFor(maxY, screen) * SCREEN_WORDS;
  const { columnBits, rowBits } = screen;
  const { records } = buckets;
  const words = Math.ceil(buckets.usedRecords / 32);
  // Both axes use the same bounded record index. Intersect their unions so
  // each candidate is visited once, even if its body covers many cells.
  for (let word = 0; word < words; word++) {
    let columns = columnBits[firstColumn + word];
    for (let offset = firstColumn + SCREEN_WORDS; offset <= lastColumn; offset += SCREEN_WORDS) columns |= columnBits[offset + word];
    if (!columns) continue;
    let rows = rowBits[firstRow + word];
    for (let offset = firstRow + SCREEN_WORDS; offset <= lastRow; offset += SCREEN_WORDS) rows |= rowBits[offset + word];
    let candidates = columns & rows;
    while (candidates) {
      const bit = 31 - Math.clz32(candidates & -candidates);
      candidates &= candidates - 1;
      const enemy = records[(word << 5) + bit].enemy;
      const geometry = enemy.hitGeometry, body = geometry?.screenBounds;
      if (body && (maxX < body.minX || minX > body.maxX || maxY < body.minY || minY > body.maxY)) continue;
      if (enemy.dead || enemy.charmed || enemy.damageEligible === false || enemy.y < engagementY ||
          enemy.id === lastHitId || hitIds?.includes(enemy.id)) continue;
      const t = geometry ? projectedEnemyHitTime(sweep, geometry) : circleProjectileHitTime(bullet, enemy, Math.max(0, bullet.radius || 0));
      if (t !== Infinity) appendProjectileHit(hits, enemy, t);
    }
  }
  return orderedProjectileHits(hits);
}

function circleProjectileHitTime(bullet, enemy, radius) {
  return segmentCircleTime(
    bullet.previousX - (enemy.previousX ?? enemy.x),
    bullet.previousY - (enemy.previousY ?? enemy.y),
    bullet.x - enemy.x, bullet.y - enemy.y, .038 * enemy.scale + radius
  );
}

export function collectProjectileHits(buckets, count, bullet, engagementY, padding, hits, sweep = null) {
  hits.length = 0;
  const screen = buckets.screen, sweepScreen = sweep?.screenBounds;
  if (padding === 0 && sweep && canUseScreenIndex(screen, buckets.usedRecords, sweepScreen)) {
    return collectScreenProjectileHits(buckets, screen, bullet, engagementY, hits, sweep, sweepScreen);
  }
  const radius = Math.max(0, bullet.radius || 0);
  if (!sweep) padding += radius;
  const columns = buckets.length / count;
  const firstColumn = columnFor((sweep?.bounds.minX ?? Math.min(bullet.previousX, bullet.x)) - padding, columns);
  const lastColumn = columnFor((sweep?.bounds.maxX ?? Math.max(bullet.previousX, bullet.x)) + padding, columns);
  const firstCell = depthCell((sweep?.bounds.minY ?? Math.min(bullet.previousY, bullet.y)) - padding, count);
  const lastCell = depthCell((sweep?.bounds.maxY ?? Math.max(bullet.previousY, bullet.y)) + padding, count);
  const query = ++buckets.querySerial;
  for (let column = firstColumn; column <= lastColumn; column++) {
    const columnStart = column * count;
    for (let cell = firstCell; cell <= lastCell; cell++) {
      const bucket = buckets[columnStart + cell];
      for (let i = 0; i < bucket.length; i++) {
        const record = bucket[i];
        if (record.seen === query) continue;
        record.seen = query;
        const enemy = record.enemy, geometry = enemy.hitGeometry;
        if (enemy.dead || enemy.charmed || enemy.damageEligible === false || enemy.y < engagementY ||
            enemy.id === bullet.lastHitId || bullet.hitIds?.includes(enemy.id)) continue;
        const bounds = geometry?.bounds;
        if (sweep && padding === 0 && bounds &&
            (sweep.bounds.maxX < bounds.minX || sweep.bounds.minX > bounds.maxX ||
             sweep.bounds.maxY < bounds.minY || sweep.bounds.minY > bounds.maxY)) continue;
        const t = sweep && geometry ? projectedEnemyHitTime(sweep, geometry) : circleProjectileHitTime(bullet, enemy, radius);
        if (t !== Infinity) appendProjectileHit(hits, enemy, t);
      }
    }
  }
  return orderedProjectileHits(hits);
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
