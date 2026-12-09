import test from 'node:test';
import assert from 'node:assert/strict';
import { orderActors, prepareActorMasks, prepareEnemyIdentities, enemyIdentity, actorMask, freezeActorSurfaces } from '../src/actor-render.mjs';
import { createImmutableSurfaceStore } from '../src/immutable-surfaces.mjs';

test('new distant reinforcements and the boss respect the same interpolated ground depth', () => {
  const near = {id:1, previousY:.7,y:.8};
  const farNew = {id:3, previousY:.2,y:.3};
  const mid = {id:2, previousY:.6,y:.65};
  const boss = {id:4, previousY:.4,y:.5};
  const source = [near, mid, farNew];
  const output = [];
  assert.equal(orderActors(source, boss, .5, output), output);
  assert.deepEqual(output, [farNew, boss, mid, near]);
  assert.deepEqual(source, [near, mid, farNew], 'render ordering does not change simulation ordering');
});

test('crossing actors are ordered by the rendered position without stale scratch actors', () => {
  const a = {id:2, previousY:.2, y:.8};
  const b = {id:1, previousY:.6, y:.4};
  const output = orderActors([a,b],null,0);
  assert.deepEqual(output,[a,b]);
  assert.deepEqual(orderActors([a,b],null,1,output),[b,a]);
  assert.deepEqual(orderActors([a],null,1,output),[a]);
});

test('immutable actor replacement retains specialist, spent-mirror and status-mask lookups', async () => {
  const createCanvas = () => ({ width: 80, height: 120, getContext: () => new Proxy({}, { get: () => () => {} }) });
  const source = createCanvas();
  prepareActorMasks(source, createCanvas);
  prepareEnemyIdentities(source, createCanvas);
  const spent = enemyIdentity(source, 'reflector', true);
  const active = enemyIdentity(source, 'reflector');
  const oldMask = actorMask(spent, 'hit');
  assert.notEqual(active, spent, 'spent mirrors have their own baked equipment');
  const store = createImmutableSurfaceStore(async canvas => ({ original: canvas, width: canvas.width, height: canvas.height }));
  const frozen = await freezeActorSurfaces(source, store);
  store.releaseSources();
  assert.equal(enemyIdentity(frozen, 'reflector', true).original, spent);
  assert.equal(enemyIdentity(frozen, 'reflector').original, active);
  assert.equal(actorMask(enemyIdentity(frozen, 'reflector', true), 'hit').original, oldMask);
  assert.equal(enemyIdentity(frozen, 'swarmer').width, 80);
  assert.equal(actorMask(frozen, 'chill').width, 80);
  assert.equal(source.width, 1);
});
