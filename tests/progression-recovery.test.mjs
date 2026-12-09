import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENEMY_BASE_STATS, GATE_LIBRARY, MAX_ENEMY_STAT, MAX_FIRE_RATE, MAX_TROOPS,
  SHOP_CATALOG, applyBossReward, applyGate, applyTroopDamage, createCleanRun,
  enemyContactDamage, enemyHitPoints, exclusiveLockFor, isGateEffective,
  isUpgradeCapped, makeGatePair, mulberry32, pickBossRewards, purchaseUpgrade,
  reviveSession, shopPrice,
} from '../src/core.mjs';
import { defaultProfile, metaCost, normalizeProfile, offlineAccrual, recordRunEnd, salvageForRun } from '../src/meta.mjs';

test('enemy health/contact remain finite through wave one million without changing ordinary waves', () => {
  for (const type of Object.keys(ENEMY_BASE_STATS)) {
    for (const wave of [1, 18, 100, 1_000, 10_000, 1_000_000]) {
      for (const stat of [enemyHitPoints(type, wave), enemyContactDamage(type, wave)]) {
        assert.ok(Number.isFinite(stat) && stat >= 1 && stat <= MAX_ENEMY_STAT, `${type} wave ${wave}: ${stat}`);
      }
    }
    const growth = type === 'grunt' ? 1.62 : 1.5;
    assert.equal(enemyHitPoints(type, 18), Math.round(ENEMY_BASE_STATS[type].hp * growth ** 17));
    assert.equal(enemyContactDamage(type, 18), Math.round(ENEMY_BASE_STATS[type].contact * 1.16 ** 17));
  }
});

test('plating gates alter real damage absorption, capacity and the HUD alias', () => {
  const start = createCleanRun().player;
  assert.equal(start.armor, start.plates);
  const fortified = applyGate(start, GATE_LIBRARY.find(gate => gate.id === 'fortify'));
  assert.equal(fortified.troops, start.troops - 2);
  assert.equal(fortified.plates, start.plates + 6);
  assert.equal(fortified.platesMax, start.platesMax + 6);
  assert.equal(fortified.armor, fortified.plates);
  assert.equal(applyTroopDamage(fortified, 24).lost, 0);
  assert.equal(applyTroopDamage(start, 24).lost, start.troops);
  const traded = applyGate(fortified, GATE_LIBRARY.find(gate => gate.id === 'overclock'));
  assert.equal(traded.plates, fortified.plates - 3);
  assert.equal(traded.platesMax, fortified.platesMax - 3);
  assert.equal(traded.armor, traded.plates);
  assert.equal(traded.fireRate, fortified.fireRate * 1.22);
  const legacy = applyGate(start, { effects: [{ stat: 'armor', mode: 'add', value: 6 }] });
  assert.equal(legacy.plates, 8, 'legacy fixture still updates live plating');
});

test('gate generation never offers a saturated benefit or unpaid cost', () => {
  const start = createCleanRun().player;
  const wider = applyGate(start, GATE_LIBRARY.find(gate => gate.id === 'glass-cannon'));
  assert.equal(wider.formationDensity, -1, 'wide formation must have an effect from default 0');
  const builds = [start, { ...start, plates: 10, platesMax: 10 }, { ...start, troops: 1, power: 99, fireRate: 1.5, bulletSpeed: 2.4, plates: 0, platesMax: 0, formationDensity: -3 }, { ...start, troops: MAX_TROOPS, fireRate: MAX_FIRE_RATE, plates: 40, platesMax: 40 }];
  for (const player of builds) {
    for (let seed = 1; seed <= 100; seed += 1) {
      const choices = makeGatePair(mulberry32(seed), 10, player);
      assert.ok(choices.length > 0 && choices.length <= 2);
      assert.equal(new Set(choices.map(choice => choice.id)).size, choices.length);
      for (const choice of choices) assert.ok(isGateEffective(player, choice), `${choice.id} is an honest choice`);
    }
  }
});

test('supported stat limits cannot consume points, picks or free rewards for no effect', () => {
  for (const [id, field, maximum] of [['reinforcements', 'troops', MAX_TROOPS], ['damage', 'power', 99], ['fireRate', 'fireRate', 40], ['projectileSpeed', 'bulletSpeed', 2.4], ['piercing', 'pierce', 24]]) {
    const session = { ...createCleanRun(), wave: 301, points: 1e9, bossesDefeated: 100 };
    session.player[field] = maximum;
    assert.ok(isUpgradeCapped(session, id));
    const result = purchaseUpgrade(session, id);
    assert.equal(result.ok, false);
    assert.equal(result.session, session, `${id} transaction must leave state intact`);
    assert.equal(applyBossReward(session, id), session, `${id} is not a dead free reward`);
  }
  const near = { ...createCleanRun(), wave: 4, points: 1e9 };
  near.player.bulletSpeed = 2.3;
  const final = purchaseUpgrade(near, 'projectileSpeed');
  assert.equal(final.ok, true);
  assert.equal(final.session.player.bulletSpeed, 2.4);
  assert.equal(purchaseUpgrade(final.session, 'projectileSpeed').ok, false);
});

test('two reserves are a finite run resource, including free acquisitions', () => {
  let session = { ...createCleanRun(), wave: 3, points: 100_000, armoryPicks: 0 };
  session = purchaseUpgrade(session, 'extraLife').session;
  session = applyBossReward(session, 'extraLife');
  session = reviveSession(session).session;
  session = reviveSession(session).session;
  session.armoryPicks = 0;
  assert.equal(session.lives, 0);
  assert.equal(purchaseUpgrade(session, 'extraLife').ok, false, 'used reserves cannot be replenished indefinitely');
  assert.equal(applyBossReward(session, 'extraLife'), session);
});

test('Veteranize requires two ordinary soldiers and cannot manufacture extra veterans', () => {
  const full = { ...createCleanRun(), wave: 5, points: 1e9, armoryPicks: 0 };
  full.player = { ...full.player, troops: 8, veterans: 7 };
  assert.equal(purchaseUpgrade(full, 'veteranTraining').ok, false);
  const valid = { ...full, player: { ...full.player, veterans: 6 } };
  const conversion = purchaseUpgrade(valid, 'veteranTraining');
  assert.equal(conversion.ok, true);
  assert.equal(conversion.session.player.troops, 7);
  assert.equal(conversion.session.player.veterans, 7);
  assert.equal(purchaseUpgrade(conversion.session, 'veteranTraining').ok, false);
});

test('boss rewards bypass breadth but preserve exclusivity and every offered stat effect', () => {
  let session = { ...createCleanRun(), wave: 301, points: 1e9, bossesDefeated: 100 };
  session = purchaseUpgrade(session, 'damage').session;
  session.upgradeTiers = { ...session.upgradeTiers, fireRate: 1, multishot: 1, piercing: 1 };
  const seen = new Set();
  for (let seed = 1; seed <= 100; seed += 1) {
    const choices = pickBossRewards(mulberry32(seed), session);
    assert.equal(choices.length, 3);
    for (const choice of choices) {
      assert.ok(!exclusiveLockFor(session, choice.id));
      assert.ok(!isUpgradeCapped(session, choice.id));
      assert.notEqual(applyBossReward(session, choice.id), session);
      seen.add(choice.id);
    }
  }
  assert.ok(seen.has('shock'), 'a free boss offer can introduce a fifth build line');
  assert.equal(applyBossReward(session, 'heavyOrdnance'), session, 'direct helper cannot bypass weapon exclusivity');
  const exhausted = { ...session, lives: 2, upgradeTiers: Object.fromEntries(SHOP_CATALOG.map(item => [item.id, 100])) };
  exhausted.player = { ...exhausted.player, troops: MAX_TROOPS, power: 99, fireRate: 40, bulletSpeed: 2.4, pierce: 24, plates: 40, platesMax: 40 };
  assert.deepEqual(pickBossRewards(mulberry32(8), exhausted), [], 'never reintroduce dead choices through a fallback pool');
});

test('ordinary spending cannot leave spent supply in the cap-break ledger', () => {
  const start = { ...createCleanRun(), points: 500, ecoUnspent: 500 };
  const bought = purchaseUpgrade(start, 'reinforcements');
  assert.equal(bought.ok, true);
  assert.equal(bought.session.points, 260);
  assert.equal(bought.session.ecoUnspent, 260);
  const corrupt = { ...createCleanRun(), points: NaN, skillPoints: Infinity };
  assert.equal(purchaseUpgrade(corrupt, 'damage').ok, false);
  for (const item of SHOP_CATALOG) for (const count of [0, 100, 1e200, Infinity, NaN, -5]) {
    const cost = shopPrice(item.id, count);
    assert.ok(Number.isSafeInteger(cost) && cost > 0);
  }
});

test('profile computations and end-of-run writes reject invalid numbers and saturate finite totals', () => {
  const raw = { ...defaultProfile(), salvage: Number.MAX_SAFE_INTEGER, earned: Number.MAX_SAFE_INTEGER, runs: Number.MAX_SAFE_INTEGER };
  const result = recordRunEnd(raw, { score: Number.MAX_SAFE_INTEGER, bossesDefeated: 1e10, wave: 1e6 }, 12345);
  assert.equal(result.profile.salvage, Number.MAX_SAFE_INTEGER);
  assert.equal(result.profile.earned, Number.MAX_SAFE_INTEGER);
  assert.equal(result.profile.runs, Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isSafeInteger(result.earned));
  const broken = recordRunEnd({ best: null, salvage: Infinity, tiers: { startingPower: Infinity } }, { score: NaN, bossesDefeated: Infinity, wave: -10 }, NaN);
  assert.deepEqual(broken.profile.best, { score: 0, wave: 0 });
  assert.equal(broken.profile.lastSeen, 0);
  assert.equal(salvageForRun({ score: NaN, bossesDefeated: NaN, wave: NaN }), 1);
  assert.equal(metaCost('startingPower', Infinity), 40);
  assert.equal(offlineAccrual({ lastSeen: Infinity }, NaN).salvage, 0);
  assert.deepEqual(normalizeProfile([]), defaultProfile());
});

test('damage feedback counts actual casualties and invalid input cannot poison the squad', () => {
  const start = { ...createCleanRun().player, troops: 2, plates: 0, armor: 0 };
  assert.equal(applyTroopDamage(start, 999).lost, 2);
  const invalid = applyTroopDamage(start, NaN);
  assert.equal(invalid.player.troops, 2);
  assert.equal(invalid.lost, 0);
});

test('live wave config carries the difficulty density used by kill income', async () => {
  const { DIFFICULTIES, claimKillReward, getWaveConfig } = await import('../src/core.mjs');
  for (const [difficulty, mode] of Object.entries(DIFFICULTIES)) {
    const config = getWaveConfig(8, difficulty);
    assert.equal(config.density, mode.density);
    const reward = claimKillReward({ type: 'grunt' }, 1, config.density).reward;
    assert.equal(reward.points, Math.round(13 / mode.density));
  }
  for (const [type, points] of [['technical', 46], ['transport', 80]]) {
    assert.equal(claimKillReward({ type }, 1, 1).reward.points, points, `${type} has its own reward rather than a grunt fallback`);
  }
});

test('visible squad representation preserves every body and veteran barrel past the display cap', async () => {
  const { squadRepresentation, visibleSquadCount } = await import('../src/core.mjs');
  for (const troops of [1, 14, 36, 52, 60, 84, 100, 240, 9999]) {
    for (const veterans of [0, 1, Math.floor(troops / 2), troops]) {
      for (const density of [-3, 0, 6]) {
        const groups = squadRepresentation(troops, veterans, density);
        assert.equal(groups.length, visibleSquadCount(troops, density));
        const represented = groups.reduce((sum, group) => sum + group.bodies, 0);
        const representedVeterans = groups.reduce((sum, group) => sum + (group.veteran ? group.bodies : 0), 0);
        const volleyPower = groups.reduce((sum, group) => sum + group.bodies * (group.veteran ? 2.1 : 1), 0);
        assert.ok(Math.abs(represented - troops) < 1e-8);
        assert.ok(Math.abs(representedVeterans - veterans) < 1e-8);
        assert.ok(Math.abs(volleyPower - (troops - veterans + 2.1 * veterans)) < 1e-8);
        assert.ok(groups.every(group => Number.isFinite(group.bodies) && group.bodies >= 1));
        if (troops <= 36) assert.ok(groups.every(group => group.bodies === 1), 'ordinary small squads remain 1:1');
      }
    }
  }
  assert.deepEqual(squadRepresentation(0, 0), []);
});
