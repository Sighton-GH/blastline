import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../src/core.mjs';
import { makeLegalAdvancedBuild } from '../tools/legal-build-fixture.mjs';

test('advanced stress build obeys actual line, item, visit, price and weapon-cap rules', () => {
  const build = makeLegalAdvancedBuild(core);
  assert.deepEqual(build.lines.sort(), ['fireRate', 'multishot', 'piercing', 'ricochet'].sort());
  assert.ok(build.items <= build.itemCap);
  assert.ok(build.purchases.every(purchase => purchase.picksThisVisit <= core.MAX_PICKS_PER_VISIT && purchase.cost > 0));
  assert.equal(build.pointsSpent, build.purchases.reduce((sum, purchase) => sum + purchase.cost, 0));
  assert.ok(build.visits <= build.prerequisites.wave);
  assert.equal(build.player.fireRate, core.MAX_FIRE_RATE);
  assert.equal(build.player.projectiles, core.MAX_PROJECTILES);
  assert.equal(build.player.pierce, core.MAX_PIERCE);
  assert.equal(build.player.ricochet, 3);
  assert.equal(build.player.shock, 0);
  assert.equal(build.player.frost, 0);
  assert.equal(build.player.veterans, 0);
});

test('fixture construction cannot silently bypass a production purchase rejection', () => {
  assert.throws(() => makeLegalAdvancedBuild({ ...core, purchaseUpgrade: session => ({ session, ok: false, reason: 'blocked-test' }) }), /purchase rejected/);
});
