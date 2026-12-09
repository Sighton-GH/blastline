import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_STATE, MAX_TROOPS, SHOP_CATALOG, applyBossReward, armoryOptions, createCleanRun,
  mulberry32, nextArmoryUnlock, pickBossRewards, purchaseUpgrade,
} from '../src/core.mjs';

const milestones = [
  ['reinforcements', 'damage', 'heavyOrdnance', 'fireRate', 'armor'],
  ['piercing', 'criticalChance', 'extraLife'],
  ['multishot', 'projectileSpeed', 'logistics'],
  ['veteranTraining', 'ricochet'],
  ['shock', 'frost'],
  ['taming'],
];
const ids = items => items.map(item => item.id);

test('new Armory options appear on wave clear and carry into the next pause shop', () => {
  const fresh = createCleanRun(9);
  const all = milestones.flat();
  assert.deepEqual(new Set(all), new Set(ids(SHOP_CATALOG)));
  assert.equal(all.length, SHOP_CATALOG.length);
  assert.deepEqual(ids(armoryOptions(fresh)), milestones[0]);
  for (let wave = 1; wave <= milestones.length; wave++) {
    const after = { ...fresh, wave, state: GAME_STATE.ARMORY };
    const pause = { ...after, wave: wave + 1, state: GAME_STATE.PAUSED_SHOP };
    const expected = milestones.slice(0, wave).flat();
    assert.deepEqual(ids(armoryOptions(after)), expected);
    assert.deepEqual(ids(armoryOptions(pause)), expected);
    const next = nextArmoryUnlock(after);
    assert.deepEqual(nextArmoryUnlock(pause), next);
    if (wave < milestones.length) {
      assert.equal(next.wave, wave + 1);
      assert.deepEqual(ids(next.items), milestones[wave]);
    } else {
      assert.equal(next, null);
    }
  }
  assert.deepEqual(ids(armoryOptions(createCleanRun(10))), milestones[0], 'a new run resets progression');
});

test('funded players cannot buy or claim an option early, including in the pause shop', () => {
  for (const [offset, options] of milestones.slice(1).entries()) {
    const wave = offset + 2;
    const before = { ...createCleanRun(), wave, state: GAME_STATE.PAUSED_SHOP, points: 100_000, armoryPicks: 0 };
    const after = { ...before, state: GAME_STATE.ARMORY };
    for (const id of options) {
      assert.deepEqual(purchaseUpgrade(before, id), { session: before, ok: false, reason: 'wave-locked' });
      assert.equal(applyBossReward(before, id), before);
      assert.equal(purchaseUpgrade(after, id).ok, true);
    }
  }
});

test('first boss rewards can offer the new Wave 3 upgrades, but nothing from later waves', () => {
  const session = { ...createCleanRun(), wave: 3, state: GAME_STATE.ARMORY, bossesDefeated: 1 };
  const available = milestones.slice(0, 3).flat();
  const offered = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const choices = pickBossRewards(mulberry32(seed), session);
    assert.equal(choices.length, 3);
    for (const { id } of choices) {
      assert.ok(available.includes(id), id);
      offered.add(id);
    }
  }
  for (const id of milestones[2]) assert.ok(offered.has(id), id);
});

test('boss rewards offer fewer choices rather than fill slots with capped or locked upgrades', () => {
  const fresh = createCleanRun();
  const session = {
    ...fresh, wave: 3, state: GAME_STATE.ARMORY, bossesDefeated: 1, lives: 2,
    player: { ...fresh.player, power: 99, fireRate: 40, platesMax: 40, pierce: 24, bulletSpeed: 2.4 },
    upgradeTiers: { criticalChance: 17, multishot: 5, logistics: 5 },
  };
  const choices = pickBossRewards(mulberry32(5), session);
  assert.deepEqual(ids(choices), ['reinforcements']);
  const exhausted = { ...session, player: { ...session.player, troops: MAX_TROOPS } };
  assert.deepEqual(pickBossRewards(mulberry32(5), exhausted), []);
});
