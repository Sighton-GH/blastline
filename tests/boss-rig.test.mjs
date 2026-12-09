import test from 'node:test';
import assert from 'node:assert/strict';
import { bossRigDefinition, bossRigHitShape, bossRigScreenHitTime, drawArticulatedBoss } from '../src/boss-rig.mjs';
import { createProjection, projectGround } from '../src/projection.mjs';
import { projectedBossHitTime, unprojectGround } from '../src/projectiles.mjs';

function poseFor(id, overrides = {}) {
  const rig = bossRigDefinition(id);
  return { rig, height: rig.height, screen: { x: 200, y: 410 }, sway: 0, bob: 0,
    lean: 0, liftL: 0, liftR: 0, strideAmp: 1, ...overrides };
}

function screenPixel(pose, u, v, dy = 0) {
  const x = (u - pose.rig.width / 2) * pose.height / pose.rig.height;
  const y = (v - pose.rig.height) * pose.height / pose.rig.height + dy;
  return { x: pose.screen.x + pose.sway + x * Math.cos(pose.lean) - y * Math.sin(pose.lean),
    y: pose.screen.y + pose.bob + x * Math.sin(pose.lean) + y * Math.cos(pose.lean) };
}

test('the legacy Juggernaut and missing art do not use a different boss silhouette', () => {
  for (const id of ['juggernaut', undefined, 'constructor', 'unknown']) assert.equal(bossRigDefinition(id), null);
});

for (const [id, armor, gap] of [
  ['reaper', [21, 158], [52, 148]],
  ['marshal', [29, 144], [115, 246]],
  ['engine', [62, 24], [120, 215]],
]) {
  test(`${id} hits solid outside armor and lets a round pass through the open art`, () => {
    const pose = poseFor(id, { height: 146, lean: -.023, bob: -1.4, sway: 1.2 });
    const shape = bossRigHitShape(pose);
    const solid = screenPixel(pose, ...armor), open = screenPixel(pose, ...gap);
    assert.equal(bossRigScreenHitTime(solid, solid, 0, shape, shape), 0);
    assert.equal(bossRigScreenHitTime(open, open, 2, shape, shape), Infinity);
  });
}

test('Reaper boot lift moves both the drawn crop and its contact shape at every LOD', () => {
  const still = poseFor('reaper');
  const lifting = { ...still, liftL: 1 };
  const rest = bossRigHitShape(still), raised = bossRigHitShape(lifting);
  const toe = screenPixel(still, 71, 207);
  const liftedToe = screenPixel(lifting, 71, 207, raised.leftBoot);
  const claw = screenPixel(still, 21, 158);
  assert.ok(raised.leftBoot < -10);
  assert.equal(bossRigScreenHitTime(toe, toe, 0, rest, rest), 0);
  assert.equal(bossRigScreenHitTime(toe, toe, .2, raised, raised), Infinity);
  assert.equal(bossRigScreenHitTime(liftedToe, liftedToe, 0, raised, raised), 0);
  assert.equal(bossRigScreenHitTime(claw, claw, 0, raised, raised), 0);
  for (const image of [{ width: 240, height: 213 }, { width: 169, height: 150 }]) {
    const calls = [];
    drawArticulatedBoss({ drawImage: (...args) => calls.push(args) }, image, lifting);
    assert.equal(calls.length, 5);
    assert.ok(Math.abs(calls[3][2] - 150 / 213 * image.height) < 1e-10);
    assert.ok(Math.abs(calls[3][6] - (150 - 213 + raised.leftBoot)) < 1e-10);
    assert.equal(calls[4][6], 150 - 213);
  }
});

test('a fast step against a moving and banking boss matches the relative local sweep', () => {
  const still = poseFor('reaper');
  const previous = { ...still, screen: { x: 180, y: 400 }, height: 170, lean: .021, liftL: .2 };
  const current = { ...still, screen: { x: 205, y: 404 }, height: 175, lean: -.019, liftL: .44 };
  const result = bossRigScreenHitTime(screenPixel(previous, 120, -20), screenPixel(current, 120, 102),
    0, bossRigHitShape(previous), bossRigHitShape(current));
  assert.ok(result > 0 && result < .6);
  const contactSourceY = 16; // Measured top of the Reaper's centerline plate.
  const expected = (20 + contactSourceY) * previous.height
    / ((20 + contactSourceY) * previous.height + (102 - contactSourceY) * current.height);
  assert.ok(Math.abs(result - expected) < 1e-9);
});

test('the contour contact returns world time and includes the projectile radius at an armor edge', () => {
  const projection = createProjection(1365, 768);
  const pose = poseFor('marshal', { height: 128, screen: projectGround(projection, 0, .7) });
  const edge = screenPixel(pose, 115, 2);
  const start = { ...edge, y: edge.y - 28 }, end = { ...edge, y: edge.y + 60 };
  const first = unprojectGround(projection, start.x, start.y), last = unprojectGround(projection, end.x, end.y);
  const impact = unprojectGround(projection, edge.x, edge.y - 1.5);
  const sweep = { radius: 1.5, start: projectGround(projection, first.x, first.y), end: projectGround(projection, last.x, last.y) };
  const shape = bossRigHitShape(pose);
  const t = projectedBossHitTime({}, projection, shape, shape, sweep);
  assert.ok(Math.abs(t - (impact.y - first.y) / (last.y - first.y)) < 1e-10);
});
