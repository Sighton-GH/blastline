import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { vehicleCollisionModel, vehicleBodyContains, vehicleBodyScreenHitTime } from '../src/vehicle-hit-geometry.mjs';
import { enemyHull, prepareEnemyHitGeometry, prepareProjectileSweep } from '../src/enemy-hit-geometry.mjs';
import { createEnemyBuckets, indexEnemy, collectProjectileHits, projectedEnemyHitTime } from '../src/combat-geometry.mjs';
import { createProjection } from '../src/projection.mjs';
import { unprojectGround, enemyMuzzleAnchor } from '../src/projectiles.mjs';

function distanceToBody(model, x, y, height) {
  let distance = Infinity;
  for (const polygon of model.polygons) {
    let inside = false, nearest = Infinity;
    for (let i = 0; i < polygon.vertices.length; i++) {
      const a = polygon.vertices[i], b = polygon.vertices[(i + 1) % polygon.vertices.length];
      const ax = a.x * height, ay = a.y * height, dx = (b.x - a.x) * height, dy = (b.y - a.y) * height;
      const bx = b.x * height, by = b.y * height;
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
      const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      nearest = Math.min(nearest, Math.hypot(x - ax - along * dx, y - ay - along * dy));
    }
    distance = Math.min(distance, inside ? 0 : nearest);
  }
  return distance;
}

// Independent explicit square checks isolate the circular-corner math from
// the production artwork profile and its precomputed edge construction.
const square = { polygons: [{ minY: -1, maxY: 1,
  rows: [{ y: -1, left: 1, right: 1 }, { y: 1, left: 1, right: 1 }],
  vertices: [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }],
  edges: [
    { nx: 0, ny: -1, offset: 1, tx: 1, ty: 0, along: -1, length: 2 },
    { nx: 1, ny: 0, offset: 1, tx: 0, ty: 1, along: -1, length: 2 },
    { nx: 0, ny: 1, offset: 1, tx: -1, ty: 0, along: -1, length: 2 },
    { nx: -1, ny: 0, offset: 1, tx: 0, ty: -1, along: -1, length: 2 },
  ],
}] };

test('vehicle body uses one bounded immutable concave outline inside the unchanged maximum footprint', () => {
  for (const type of ['technical', 'transport']) {
    const model = vehicleCollisionModel(type), hull = enemyHull(type);
    assert.equal(model.polygons.length, 1);
    assert.ok(Object.isFrozen(model) && Object.isFrozen(model.polygons));
    assert.equal(model.centerY, hull.y);
    for (const polygon of model.polygons) {
      assert.ok(Object.isFrozen(polygon) && Object.isFrozen(polygon.vertices) && Object.isFrozen(polygon.edges));
      assert.equal(polygon.vertices.length, type === 'technical' ? 38 : 32);
      assert.ok(Object.isFrozen(polygon.rows) && polygon.rows.every(Object.isFrozen));
      assert.ok(polygon.rows.every((row, i) => !i || row.y > polygon.rows[i - 1].y));
      let concaveJoins = 0;
      for (let i = 0; i < polygon.vertices.length; i++) {
        const a = polygon.vertices[i], b = polygon.vertices[(i + 1) % polygon.vertices.length], c = polygon.vertices[(i + 2) % polygon.vertices.length];
        if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < -1e-12) concaveJoins++;
      }
      assert.ok(concaveJoins > 0, 'real recesses are retained instead of a convex enclosing hull');
      for (const point of polygon.vertices) {
        assert.ok(Math.abs(point.x) <= hull.radiusX && Math.abs(point.y) <= hull.radiusY);
        assert.ok(distanceToBody(model, point.x, point.y, 1) < 1e-12);
      }
    }
  }
  assert.equal(vehicleCollisionModel('grunt'), null);
});

// Exact genuine stationary-core failures from surface replay 26571078c418:
// these were opaque armor/fender/tire pixels inside the unchanged maximum
// footprint, not weapon trim or the deliberately excluded outer tire fringe.
const recordedSolidEdges = [
  ["technical", 63.2161234991424, -0.1328774928774929, -0.36710324243657577],
  ["technical", 63.2161234991424, 0.1328774928774929, -0.36710324243657577],
  ["technical", 63.2161234991424, -0.22778998778998777, -0.16145950345950355],
  ["technical", 63.2161234991424, 0.22778998778998777, -0.16145950345950355],
  ["technical", 100.42234332425072, -0.1334364401031068, -0.3587483380816724],
  ["technical", 100.42234332425072, 0.1334364401031068, -0.3587483380816724],
  ["technical", 100.42234332425072, -0.1931840998507665, -0.29900067833401267],
  ["technical", 100.42234332425072, -0.21309998643331973, -0.23925301858635295],
  ["technical", 100.42234332425072, 0.21309998643331973, -0.23925301858635295],
  ["technical", 123.4259879437375, -0.13287315153981819, -0.36288867182200546],
  ["technical", 123.4259879437375, 0.13287315153981819, -0.36288867182200546],
  ["technical", 123.4259879437375, -0.18958730158730155, -0.2980725003391673],
  ["technical", 123.4259879437375, 0.18958730158730155, -0.2980725003391673],
  ["technical", 123.4259879437375, -0.24513878713878715, -0.10362398589065296],
  ["transport", 88.97084048027446, -0.27424715635241953, -0.37496973202236417],
  ["transport", 88.97084048027446, 0.27424715635241953, -0.37496973202236417],
  ["transport", 141.33514986376025, -0.22216695585116636, -0.44767225756699447],
  ["transport", 141.33514986376025, -0.27877000192789664, -0.37691844997108165],
  ["transport", 141.33514986376025, 0.27877000192789664, -0.37691844997108165],
  ["transport", 141.33514986376025, -0.2999961442066705, -0.05145093502988257],
  ["transport", 141.33514986376025, 0.2999961442066705, -0.05145093502988257],
  ["transport", 173.71064969859347, -0.21530055909003276, -0.4495498746867165],
  ["transport", 173.71064969859347, 0.21530055909003276, -0.4495498746867165],
  ["transport", 173.71064969859347, -0.2786242529400424, -0.3747127819548869],
  ["transport", 173.71064969859347, 0.2786242529400424, -0.3747127819548869],
  ["transport", 173.71064969859347, -0.30165105070368226, -0.29987568922305735],
  ["transport", 173.71064969859347, 0.30165105070368226, -0.29987568922305735],
  ["transport", 173.71064969859347, -0.30654598033545405, -0.24806539425486765],
  ["transport", 173.71064969859347, 0.30654598033545405, -0.24806539425486765],
  ["transport", 173.71064969859347, -0.30165105070368226, -0.052337613263928794],
  ["transport", 173.71064969859347, 0.30165105070368226, -0.052337613263928794],
];

test('all 31 retained opaque body-edge failures now meet the unchanged .45px core', () => {
  assert.equal(recordedSolidEdges.length, 31);
  for (const [type, height, normalizedX, baselineY] of recordedSolidEdges) {
    const model = vehicleCollisionModel(type), x = normalizedX * height, y = (baselineY - model.centerY) * height;
    assert.equal(vehicleBodyScreenHitTime(model, x, y, x, y, height, height, .45), 0, `${type} ${normalizedX},${baselineY} at ${height}`);
    assert.ok(distanceToBody(model, x, y, height) <= .45, 'independent nearest-boundary oracle');
  }
});

test('the three retained subpixel raster failures agree with the unchanged thin core', () => {
  // Exact 1365x768/depth.26 and320x568/depth.74 contacts from5f1f36e.
  // Full circular-cell readback confirmed alpha12/13 for the two technical
  // misses and206 for the transport hit; this is not a threshold relaxation.
  const technical = vehicleCollisionModel('technical'), smallHeight = 41.5909090909091;
  for (const side of [-1, 1]) {
    const x = side * 6.6, y0 = 92.5 - 98.86954545454546, y1 = 92.5 - 98.8673305569758;
    assert.equal(vehicleBodyScreenHitTime(technical, x, y0, x, y1, smallHeight, smallHeight, .45), Infinity);
    assert.notEqual(vehicleBodyScreenHitTime(technical, x, y0, x, y1, smallHeight, smallHeight, 1), Infinity, 'a genuinely larger core still reaches the visible shoulder');
  }
  const transport = vehicleCollisionModel('transport'), height = 115.96730245231609;
  const x = 33.4, y0 = 350.5 - 364.67640326975476, y1 = 350.5 - 364.6702275043778;
  assert.equal(vehicleBodyScreenHitTime(transport, x, y0, x, y1, height, height, .45), 0);
  assert.ok(distanceToBody(transport, x, y0, height) <= .45);
});

test('initial-overlap row search agrees with an independent ray-crossing body oracle', () => {
  for (const type of ['technical', 'transport']) {
    const model = vehicleCollisionModel(type);
    for (let y = -.3; y <= .31; y += .007) for (let x = -.36; x <= .36; x += .009) {
      const expected = distanceToBody(model, x, y, 1) <= 1e-12;
      assert.equal(vehicleBodyContains(model, x * 137, y * 137, 137), expected, `${type} at ${x},${y}`);
    }
  }
});

test('a swept core passes through a real concave notch instead of the enclosing convex hull', () => {
  const vertices = [{ x: 1, y: -1 }, { x: .15, y: 0 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];
  const edges = vertices.map((a, i) => {
    const b = vertices[(i + 1) % vertices.length], dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    const tx = dx / length, ty = dy / length;
    return { nx: ty, ny: -tx, offset: ty * a.x - tx * a.y, tx, ty, along: tx * a.x + ty * a.y, length,
      minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
  });
  const model = { polygons: [{ vertices, edges, minY: -1, maxY: 1,
    rows: [{ y: -1, left: 1, right: 1 }, { y: 0, left: 1, right: .15 }, { y: 1, left: 1, right: 1 }] }] };
  assert.equal(vehicleBodyScreenHitTime(model, .8, -.2, .8, .2, 1, 1, .3), Infinity);
  assert.equal(vehicleBodyScreenHitTime(model, .6, 0, .6, 0, 1, 1, .34), Infinity);
  assert.equal(vehicleBodyScreenHitTime(model, .6, 0, .6, 0, 1, 1, .35), 0);
  const contact = vehicleBodyScreenHitTime(model, .6, 0, -.5, 0, 1, 1, .2);
  assert.ok(Math.abs(contact - (.6 - .15 - .2 * Math.hypot(1, .85)) / 1.1) < 1e-12);
  for (const reverse of [false, true]) {
    const x0 = reverse ? -.5 : .6, x1 = reverse ? .6 : -.5;
    const t = vehicleBodyScreenHitTime(model, x0, .1, x1, -.1, 1, 1.4, .1);
    assert.notEqual(t, Infinity);
    assert.ok(distanceToBody(model, x0 + (x1 - x0) * t, .1 - .2 * t, 1 + .4 * t) <= .1 + 1e-12);
  }
});

test('the real technical cab alpha-gap witness misses while its visible center still hits', () => {
  const model = vehicleCollisionModel('technical'), height = 100;
  for (const side of [-1, 1]) {
    // Original browser fixture: an inside-box round travels six pixels up
    // through the narrow cab. Its entire .45px core was transparent in v1.
    assert.equal(vehicleBodyScreenHitTime(model, side * 24.4, 3, side * 24.4, -3, height, height, .45), Infinity);
    assert.notEqual(vehicleBodyScreenHitTime(model, side * 20, 3, side * 20, -3, height, height, .45), Infinity);
  }
});

test('rounded corners reject empty square padding and return the exact circular entry', () => {
  assert.equal(vehicleBodyScreenHitTime(square, 1.75, 1.75, 1.75, 1.75, 1, 1, 1), Infinity);
  assert.equal(vehicleBodyScreenHitTime(square, 1.6, 1.6, 1.6, 1.6, 1, 1, 1), 0);
  const diagonal = vehicleBodyScreenHitTime(square, 3, 3, 0, 0, 1, 1, 1);
  assert.ok(Math.abs(diagonal - (2 - Math.SQRT1_2) / 3) < 1e-12);
  const sideCorner = vehicleBodyScreenHitTime(square, 3, 1.5, 0, 1.5, 1, 1, 1);
  assert.ok(Math.abs(sideCorner - (2 - Math.sqrt(.75)) / 3) < 1e-12);
  assert.equal(vehicleBodyScreenHitTime(square, 3, 2.001, -3, 2.001, 1, 1, 1), Infinity);
  assert.ok(Math.abs(vehicleBodyScreenHitTime(square, 3, 2, -3, 2, 1, 1, 1) - 1 / 3) < 1e-12, 'true circular tangent');
});

test('depth growth and relative target motion are resolved at their actual interpolated height', () => {
  assert.ok(Math.abs(vehicleBodyScreenHitTime(square, 2.2, 0, 2.2, 0, 1, 2, .25) - .95) < 1e-12);
  assert.ok(Math.abs(vehicleBodyScreenHitTime(square, 4, 0, -4, 0, 1, 1, .5) - .3125) < 1e-12);
  assert.equal(vehicleBodyScreenHitTime(square, 2.2, 0, 2.2, 0, 2, 1, .1), Infinity);
  assert.equal(vehicleBodyScreenHitTime(square, 0, 0, 0, 0, 1, .5, .1), 0);
});

test('analytic body sweep agrees with independent point-to-segment distance under changing scale', () => {
  let seed = 9031;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (const type of ['technical', 'transport']) {
    const model = vehicleCollisionModel(type);
    for (let trial = 0; trial < 120; trial++) {
      const height0 = 30 + random() * 130, height1 = height0 * (.7 + random() * .6);
      const x0 = (random() - .5) * height0, y0 = (random() - .5) * height0;
      const x1 = (random() - .5) * height1, y1 = (random() - .5) * height1;
      const radius = [.45, 1.5, 5][trial % 3];
      const at = t => distanceToBody(model, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, height0 + (height1 - height0) * t);
      const actual = vehicleBodyScreenHitTime(model, x0, y0, x1, y1, height0, height1, radius);
      if (actual !== Infinity) {
        assert.ok(actual >= 0 && actual <= 1);
        assert.ok(at(actual) <= radius + 1e-7, `${type} ${trial}: no miter/empty-space hit`);
        if (actual > 1e-5) assert.ok(at(actual - 1e-5) >= radius - 1e-7, 'not after the first contact');
      }
      let sampled = Infinity;
      for (let i = 0; i <= 512; i++) if (at(i / 512) <= radius) { sampled = i / 512; break; }
      if (sampled !== Infinity) {
        assert.notEqual(actual, Infinity, `${type} ${trial}: independent sample detects a contact`);
        assert.ok(actual <= sampled + 1e-9 && sampled - actual <= 1 / 512 + 1e-9);
      }
    }
  }
});

function shot(projection, x0, y0, x1, y1) {
  const a = unprojectGround(projection, x0, y0), b = unprojectGround(projection, x1, y1);
  return { previousX: a.x, previousY: a.y, x: b.x, y: b.y, radius: 0, lastHitId: -1 };
}

test('production vehicle shapes preserve body hits, reverse order, and transparent-corner misses in every projection', () => {
  for (const [width, height] of [[320, 568], [390, 844], [1365, 768], [844, 390]]) {
    const projection = createProjection(width, height), buckets = createEnemyBuckets(16);
    const entries = ['technical', 'transport'].map((type, id) => {
      const enemy = { id, type, x: id ? .4 : -.4, previousX: id ? .4 : -.4, y: .74, previousY: .74, bob: 0 };
      enemy.hitGeometry = prepareEnemyHitGeometry(projection, enemy, 120, 0, 0);
      indexEnemy(buckets, 16, enemy); return enemy;
    });
    const a = entries[0].hitGeometry.current, b = entries[1].hitGeometry.current;
    for (const reverse of [false, true]) {
      const bullet = shot(projection, reverse ? b.x + 50 : a.x - 50, a.y, reverse ? a.x - 50 : b.x + 50, a.y);
      const hits = collectProjectileHits(buckets, 16, bullet, .04, 0, [], prepareProjectileSweep(projection, bullet));
      assert.deepEqual(hits.map(hit => hit.enemy.id), reverse ? [1, 0] : [0, 1]);
    }
    for (const enemy of entries) {
      const geometry = enemy.hitGeometry, p = geometry.current;
      const bullet = shot(projection, p.x + p.radiusX * .95, p.y - p.radiusY * .95, p.x + p.radiusX * .95, p.y - p.radiusY * .8);
      const sweep = prepareProjectileSweep(projection, bullet);
      assert.equal(projectedEnemyHitTime(sweep, geometry), Infinity);
      assert.notEqual(projectedEnemyHitTime(sweep, { ...geometry, kind: 'box' }), Infinity, 'retained pre-fix failure');
    }
  }
});

test('the conservative outer-box rejection preserves the exact vehicle sweep result', () => {
  let seed = 8127;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (const [width, height] of [[390,844],[1365,768]]) for (const type of ['technical','transport']) {
    const projection = createProjection(width,height);
    for (let index = 0; index < 80; index++) {
      const enemy = { type, x: random() * .4 - .2, previousX: random() * .4 - .2, y: .3 + random() * .5, previousY: .3 + random() * .5, bob: .7 };
      const geometry = prepareEnemyHitGeometry(projection,enemy,160,.7,.7 - 1 / 60);
      const bullet = { previousX: random() * 2 - 1, previousY: .1 + random() * .9, x: random() * 2 - 1, y: .1 + random() * .9, radius: index % 2 ? .004 : .010 };
      const sweep = prepareProjectileSweep(projection,bullet), {start,end,radius} = sweep;
      const t = vehicleBodyScreenHitTime(geometry.body,start.x-geometry.previous.x,start.y-geometry.previous.y,end.x-geometry.current.x,end.y-geometry.current.y,geometry.previousHeight,geometry.currentHeight,radius);
      const expected = t === Infinity ? Infinity : t * end.scale / ((1-t)*start.scale+t*end.scale);
      assert.equal(projectedEnemyHitTime(sweep,geometry),expected);
    }
  }
});

test('pooled geometry clears vehicle shape state on reuse and keeps the old broad phase and aim center', () => {
  const projection = createProjection(390, 844), enemy = { type: 'technical', x: .1, previousX: .08, y: .7, previousY: .69, bob: .3 };
  const geometry = prepareEnemyHitGeometry(projection, enemy, 120, .5, .5 - 1 / 60);
  const body = geometry.body, bounds = geometry.bounds, current = geometry.current;
  assert.equal(body, vehicleCollisionModel('technical'));
  assert.equal(current.radiusX, geometry.currentHeight * .25);
  assert.equal(current.radiusY, geometry.currentHeight * .20);
  const reused = prepareEnemyHitGeometry(projection, { ...enemy, type: 'grunt' }, 120, .6, .6 - 1 / 60, geometry);
  assert.equal(reused, geometry); assert.equal(reused.body, null); assert.equal(reused.kind, 'ellipse');
  assert.equal(reused.bounds, bounds); assert.equal(reused.current, current);
});

test('actual missing-art renderer clips solid plates to the same body while retaining weapon tips', () => {
  const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const production = source.slice(source.indexOf('function drawVehicleFallback('), source.indexOf('\nfunction drawEnemy('));
  for (const type of ['technical', 'transport']) for (const charmed of [false, true]) for (const dead of [false, true]) {
    let saves = 0, clips = 0; const paths = [], clipped = [];
    const ctx = { globalAlpha: .6, save() { saves++; }, restore() { saves--; }, beginPath() { this.path = []; },
      moveTo(x, y) { this.path.push([x, y]); }, lineTo(x, y) { this.path.push([x, y]); },
      closePath() {}, clip() { clips++; clipped.push(...this.path); }, stroke() { paths.push(this.path); },
      ellipse() {}, arc() {}, fill() {}, fillRect() {} };
    const draw = new Function('ctx', 'clamp', 'vehicleCollisionModel', 'enemyMuzzleAnchor', `${production};return drawVehicleFallback;`)(
      ctx, (v, lo, hi) => Math.min(hi, Math.max(lo, v)), vehicleCollisionModel, enemyMuzzleAnchor);
    draw({ type, charmed, dead, hp: 10, maxHp: 10, bob: 0, deathLife: .14 }, { x: 100, y: 200 }, 200, 100, .2);
    assert.equal(saves, 0); assert.equal(clips, 1);
    const model = vehicleCollisionModel(type);
    assert.deepEqual(clipped, model.polygons.flatMap(polygon => polygon.vertices.map(p => [100 + p.x * 100, 200 + (p.y + model.centerY) * 100])));
    if (type === 'technical' || charmed) {
      const muzzle = enemyMuzzleAnchor(type, 0, charmed);
      assert.ok(paths.some(path => Math.abs(path.at(-1)[0] - (100 + muzzle.x * 100)) < 1e-9 && Math.abs(path.at(-1)[1] - (200 + muzzle.y * 100)) < 1e-9));
    }
  }
});
