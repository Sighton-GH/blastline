import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RIFLE_FRAMES, lowBarrelMask, paintRifle } from '../src/rifle-pose.mjs';
import { SQUAD_MUZZLE_ANCHORS, enemyMuzzleAnchor } from '../src/projectiles.mjs';
import { FALL_SECONDS, JOIN_SECONDS, LABEL_SECONDS, countStyle, fallPose, joinScale, trackSquad } from '../src/squad-fx.mjs';
import { SKY_CHAPTERS, sunPosition } from '../src/sky.mjs';
import { setShadowStrength, drawActorShadow, prepareActorShadow } from '../src/actor-shadow.mjs';
import { BOAT_TUNING, berthing } from '../src/boats.mjs';
import { runLesson } from '../src/momentum.mjs';
import { parseRunCheckpoint, serializeRunCheckpoint } from '../src/run-save.mjs';
import { createCleanRun } from '../src/core.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

test('every round leaves the painted muzzle of a rifle held at the shoulder', () => {
  assert.equal(SQUAD_MUZZLE_ANCHORS.length, RIFLE_FRAMES.length);
  RIFLE_FRAMES.forEach((frame, index) => {
    const anchor = SQUAD_MUZZLE_ANCHORS[index], boxes = [];
    paintRifle({ set fillStyle(_) {}, fillRect: (...box) => boxes.push(box) }, frame);
    const x = anchor.x * frame.height + frame.width / 2, y = (1 + anchor.y) * frame.height;
    const brake = boxes[0];
    assert.ok(x >= brake[0] && x <= brake[0] + brake[2] && y >= brake[1] && y <= brake[1] + brake[3], `frame ${index}`);
    assert.ok(frame.muzzle < frame.shoulder && y < frame.height * .1, 'the barrel points up the road, not at it');
  });
});

test('only dark, colourless pixels beyond the sleeve count as the old low barrel', () => {
  const width = 100, height = 100, data = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, ...rgba) => data.set(rgba, (y * width + x) * 4);
  put(5, 40, 40, 44, 48, 255); put(6, 40, 20, 40, 150, 255); put(7, 40, 40, 44, 48, 0); put(50, 40, 40, 44, 48, 255); put(5, 90, 40, 44, 48, 255);
  const mask = lowBarrelMask(data, width, height);
  assert.deepEqual([...mask].reduce((all, value, at) => value ? [...all, at] : all, []), [40 * width + 5]);
});

test('the sun or moon stands on the side the artwork is lit from, and shadows fall away from it', () => {
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [1024, 768]]) {
    assert.ok(sunPosition(width, height, height * .2).x < width * .4);
  }
  const lit = SKY_CHAPTERS.filter(sky => sky.lamps > 0).map(sky => sky.id);
  assert.ok(SKY_CHAPTERS.every(sky => sky.shadow > 0 && sky.shadow <= 1 && sky.lamps >= 0 && sky.lamps <= 1));
  assert.ok(!SKY_CHAPTERS[0].lamps, 'no street lamp burns by day');
  assert.ok(lit.length >= 2 && lit.length < SKY_CHAPTERS.length);
});

test('shadow strength follows the sky and never leaks into later drawing', () => {
  const canvas = () => { const c = { width: 40, height: 80 }; c.getContext = () => new Proxy({}, { get: (_, key) => key === 'getImageData' ? () => ({ data: new Uint8ClampedArray(c.width * c.height * 4) }) : () => {}, set: () => true }); return c; };
  const image = canvas(); prepareActorShadow(image, canvas);
  const seen = [], context = { globalAlpha: .8, drawImage() { seen.push(this.globalAlpha); } };
  setShadowStrength(.5); drawActorShadow(context, image, 50, 50, 40);
  setShadowStrength(1); drawActorShadow(context, image, 50, 50, 40);
  assert.deepEqual(seen, [.4, .8]); assert.equal(context.globalAlpha, .8);
  assert.doesNotMatch(fs.readFileSync(new URL('../src/actor-shadow.mjs', import.meta.url), 'utf8'), /\.filter\s*=/, 'Safari ignores canvas filters');
});

test('soldiers fall, recruits step in and the head count settles, then everything is at rest', () => {
  assert.deepEqual({ ...fallPose(0) }, { rotation: 0, squash: 1, alpha: 1 });
  assert.equal(fallPose(FALL_SECONDS).alpha, 0);
  assert.ok(fallPose(.3, -1).rotation < 0 && fallPose(.3, 1, true).rotation === 0);
  assert.equal(joinScale(JOIN_SECONDS), 1); assert.equal(joinScale(0, true), 1);
  for (let age = 0; age < JOIN_SECONDS; age += .01) assert.ok(joinScale(age) >= .55 && joinScale(age) <= 1.2);
  assert.deepEqual({ ...countStyle(LABEL_SECONDS, 5) }, { scale: 1, color: '#fff' });
  const track = trackSquad({}, 10, 10, 1);
  assert.equal(countStyle(1 - track.countAt, track.delta).scale, 1, 'a fresh run starts quietly');
  trackSquad(track, 14, 14, 1.1); assert.deepEqual([track.delta, track.joinedFrom], [4, 10]);
  trackSquad(track, 9, 9, 1.2); assert.deepEqual([track.delta, track.joinedFrom], [-5, 9]);
  trackSquad(track, 30, 24, .1); assert.equal(track.joinedAt, -9, 'an earlier clock means a new run');
});

test('a boat comes alongside the rail to put soldiers ashore and eases away again', () => {
  const { dockY } = BOAT_TUNING;
  assert.equal(berthing({ phase: 'inbound', y: -.4 }), 0);
  assert.equal(berthing({ phase: 'inbound', y: dockY }), 1);
  assert.equal(berthing({ phase: 'unloading', y: dockY }), 1);
  assert.equal(berthing({ phase: 'departing', y: dockY }), 1);
  assert.equal(berthing({ phase: 'departing', y: 1 }), 0);
});

test('marks on the road travel with the road, and the truck gun ends at the truck', () => {
  assert.match(source, /for \(const decal of run\.decals\) decal\.y \+= roadStep \/ 720/);
  const { y } = enemyMuzzleAnchor('technical', 0);
  assert.ok(y < -.1 && y > -.352, 'between the bumper and the roof mount');
});

test('the lesson names what really cost the most, and stays quiet when nothing stands out', () => {
  assert.match(runLesson({ breach: 12, enemy: 3 }), /reached your line cost you 12 soldiers/);
  assert.match(runLesson({ lane: 4, hazard: 5, breach: 6 }), /Marked lanes cost you 9/);
  for (const quiet of [null, {}, { breach: 2 }, { breach: 4, lane: 4, enemy: 3 }, { breach: NaN }]) assert.equal(runLesson(quiet), null);
  const run = createCleanRun(1); run.lossesBy = { breach: 7, other: 4, lane: -1 };
  assert.deepEqual(parseRunCheckpoint(JSON.stringify(serializeRunCheckpoint(run))).lossesBy, { breach: 7 });
});

test('fire leaves the barrel, goes where the squad stands and hits what is right in front of it', async () => {
  const { createProjection, projectGround, projectedPixels } = await import('../src/projection.mjs');
  const { spriteMuzzle, SQUAD_FIRE_HEIGHT } = await import('../src/projectiles.mjs');
  const { projectileRenderGeometry } = await import('../src/projectile-render.mjs');
  const drain = source.slice(source.indexOf('function drainPlayerVolley('), source.indexOf('function chooseEnemyType('));
  assert.match(drain, /const line = \{ x: origin\.lineX \?\? origin\.x, y: origin\.lineY \?\? origin\.y \};/);
  assert.match(drain, /findAimTarget\(enemyBuckets, Y_BUCKETS, line, engageWorldY\)/);
  assert.match(drain, /launchVelocity\(line, target,/);
  for (const [width, height] of [[390, 844], [844, 390], [820, 1180], [1440, 900]]) {
    const projection = createProjection(width, height), tall = projectedPixels(projection, .9, Math.min(height * .2, width * .28, 145));
    for (const lane of [-.58, 0, .58]) for (const anchor of SQUAD_MUZZLE_ANCHORS) {
      const barrel = spriteMuzzle(projection, lane, .9, tall, anchor.x, anchor.y);
      const chest = spriteMuzzle(projection, lane, .9, tall, 0, SQUAD_FIRE_HEIGHT);
      // The raised barrel reaches past enemies at arm's length; the round must not.
      assert.ok(chest.y > barrel.y);
      const vy = -1.02, at = age => ({ x: lane, y: chest.y + vy * age, previousX: lane, previousY: chest.y + vy * age,
        originX: barrel.x, originY: barrel.y, vx: 0, vy, age, lastHitId: -1, radius: .004 });
      const muzzle = projectGround(projection, barrel.x, barrel.y), first = projectileRenderGeometry(projection, at(0)).head;
      assert.ok(Math.hypot(first.x - muzzle.x, first.y - muzzle.y) < 1e-6);
      const settled = projectileRenderGeometry(projection, at(.2)).head, path = projectGround(projection, lane, chest.y + vy * .2);
      assert.ok(Math.hypot(settled.x - path.x, settled.y - path.y) < 1e-6);
    }
  }
});
