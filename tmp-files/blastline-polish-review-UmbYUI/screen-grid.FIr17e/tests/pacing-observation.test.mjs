import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotResidualEnemy } from '../tools/pacing-observation.mjs';

test('residual observation keeps its original aim after movement and pooled reuse', () => {
  const aim = { x: .58, y: .27 };
  const enemy = { id: 3284, type: 'bulwark', x: .58, y: .4, hp: 4550,
    shield: 0, alpha: 1, damageEligible: true, aim };
  const live = { speed: .021, formation: 'wall', hordeId: null, hordeRow: 0 };
  const first = snapshotResidualEnemy(enemy, live);
  const original = JSON.stringify(first);
  Object.assign(aim, { x: -.2, y: .6 });
  Object.assign(enemy, { id: 4000, type: 'grunt', hp: 1, x: -.2 });
  Object.assign(live, { speed: .08, formation: 'column', hordeId: 100 });
  assert.equal(JSON.stringify(first), original);
  const later = snapshotResidualEnemy(enemy, live);
  assert.deepEqual(later.aim, { x: -.2, y: .6 });
  assert.notStrictEqual(first.aim, aim);
  assert.equal(later.id, 4000);
});

test('a residual without prepared geometry remains explicit and does not invent an aim', () => {
  assert.equal(snapshotResidualEnemy({ id: 1, x: 0, y: .1 }, undefined).aim, null);
});
