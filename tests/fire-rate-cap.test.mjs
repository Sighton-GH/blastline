import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_LIBRARY, MAX_FIRE_RATE, applyBossReward, applyGate, createCleanRun, isUpgradeCapped, purchaseUpgrade } from '../src/core.mjs';

test('87 base Fire Rate purchases reach the exact limit without selling a roundoff-only tier', () => {
  let session = { ...createCleanRun(), points: 1e9, bossesDefeated: 100 };
  for (let tier = 1; tier <= 87; tier += 1) {
    session.armoryPicks = 0;
    const bought = purchaseUpgrade(session, 'fireRate');
    assert.equal(bought.ok, true, `tier ${tier} remains meaningful`);
    assert.ok(bought.session.player.fireRate > session.player.fireRate);
    session = bought.session;
  }
  assert.equal(session.player.fireRate, MAX_FIRE_RATE);
  assert.equal(session.upgradeTiers.fireRate, 87);
  session.armoryPicks = 0;
  assert.equal(purchaseUpgrade(session, 'fireRate').ok, false);
  assert.equal(applyBossReward(session, 'fireRate'), session);

  const historicalRoundoff = { ...session, player: { ...session.player, fireRate: 39.99999999999992 } };
  assert.equal(isUpgradeCapped(historicalRoundoff, 'fireRate'), true);
  assert.equal(purchaseUpgrade(historicalRoundoff, 'fireRate').session, historicalRoundoff);
  assert.equal(applyBossReward(historicalRoundoff, 'fireRate'), historicalRoundoff);

  // A real gate trade can lower cadence after tier 87; the next purchase must
  // restore an actual 0.4 benefit rather than imposing a new hard tier cap.
  session.player = applyGate(session.player, GATE_LIBRARY.find(gate => gate.id === 'rapid-ranks'));
  const before = session.player.fireRate;
  const restored = purchaseUpgrade(session, 'fireRate');
  assert.equal(restored.ok, true);
  assert.ok(Math.abs(restored.session.player.fireRate - before - .4) < 1e-12);
});
