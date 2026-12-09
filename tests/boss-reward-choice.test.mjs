import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TROOPS, SHOP_CATALOG, UTILITY_UPGRADES, applyBossReward, createCleanRun,
  exclusiveLockFor, isLineLocked, isUpgradeCapped, mulberry32, pickBossRewards,
} from '../src/core.mjs';

test('free rewards preserve an owned-line choice before and after the breadth limit', () => {
  for (const upgradeTiers of [
    { shock: 2, frost: 1, multishot: 1 },
    { damage: 1, fireRate: 1, piercing: 1, armor: 1 },
  ]) {
    const session = { ...createCleanRun(), wave: 7, upgradeTiers };
    for (let seed = 1; seed <= 200; seed += 1) {
      const rewards = pickBossRewards(mulberry32(seed), session);
      assert.equal(rewards.length, 3);
      assert.equal(new Set(rewards.map(item => item.id)).size, 3);
      const owned = rewards.find(item => upgradeTiers[item.id] > 0 && !UTILITY_UPGRADES.includes(item.id));
      assert.ok(owned, `seed ${seed} has a real existing-line option`);
      for (const reward of rewards) {
        assert.equal(isUpgradeCapped(session, reward.id), false);
        assert.equal(Boolean(exclusiveLockFor(session, reward.id)), false);
        assert.notEqual(applyBossReward(session, reward.id), session);
      }
      if (!upgradeTiers.damage) {
        const after = applyBossReward(session, owned.id);
        assert.equal(isLineLocked(after, 'damage'), false, 'accepting the safe option preserves the intended fourth line');
      }
    }
  }
});

test('capped owned rewards fall back to useful utility without resurrecting exhausted or exclusive choices', () => {
  const session = { ...createCleanRun(), wave: 7, upgradeTiers: { damage: 98, shock: 3, frost: 3 } };
  session.player = { ...session.player, power: 99, shock: 3, frost: 3 };
  for (let seed = 1; seed <= 100; seed += 1) {
    const rewards = pickBossRewards(mulberry32(seed), session);
    assert.equal(rewards.length, 3);
    assert.equal(new Set(rewards.map(item => item.id)).size, 3);
    assert.ok(rewards.some(item => UTILITY_UPGRADES.includes(item.id)));
    assert.ok(rewards.every(item => !['damage', 'shock', 'frost', 'heavyOrdnance'].includes(item.id)));
  }
  const exhausted = { ...session, lives: 2, upgradeTiers: Object.fromEntries(SHOP_CATALOG.map(item => [item.id, 100])) };
  exhausted.player = { ...session.player, troops: MAX_TROOPS, fireRate: 40, bulletSpeed: 2.4, pierce: 24, plates: 40, platesMax: 40 };
  assert.deepEqual(pickBossRewards(mulberry32(2), exhausted), []);
});
