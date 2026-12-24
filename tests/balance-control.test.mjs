import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_BULK, BOSS_CHAPTER_HP_GROWTH, BOSS_OPENING_HP, CONTACT_GROWTH, DIFFICULTIES, ENEMY_BASE_STATS, GRUNT_HP_GROWTH, MAX_ENEMY_STAT, MIDDLE_FROM, TAIL_FROM, createCleanRun, enemyContactDamage, enemyHitPoints, getWaveConfig, reviveSession } from '../src/core.mjs';
import { getWaveConfig as historicalWaveConfig } from '../src/historical-balance-config.mjs';

const MODES = ['recruit', 'veteran', 'elite'];
const grunt = (wave, difficulty) => {
  const config = getWaveConfig(wave, difficulty);
  return enemyHitPoints('grunt', wave, undefined, config.enemyGrowthOffset) * config.enemyHp;
};

test('the opening keeps its schedule, crowd and health', () => {
  for (const difficulty of MODES) for (let wave = 1; wave <= MIDDLE_FROM; wave++) {
    const current = getWaveConfig(wave, difficulty), old = historicalWaveConfig(wave, difficulty);
    assert.equal(current.enemyGrowthOffset, 0);
    for (const key of ['duration', 'activeTarget', 'activeCap', 'hordeSize', 'spawnInterval', 'enemySpeed', 'pressure', 'bossCadence']) assert.equal(current[key], old[key], `${difficulty}/${wave}/${key}`);
    assert.deepEqual(current.composition, old.composition);
  }
});

test('health climbs in three stretches, and never leaps by more than the middle does', () => {
  for (const difficulty of MODES) {
    const { midGrowth, lateGrowth } = DIFFICULTIES[difficulty];
    assert.ok(midGrowth > lateGrowth, 'the middle is the steep part');
    assert.ok(Math.abs(getWaveConfig(TAIL_FROM, difficulty).enemyGrowthOffset - (TAIL_FROM - MIDDLE_FROM) * midGrowth) < 1e-9);
    // The wall at Waves 12 to 14 came from health growing 2.2 times a wave for
    // good. After the middle no wave may add more than 1.75 times.
    for (let wave = TAIL_FROM + 1; wave <= 30; wave++) {
      const step = GRUNT_HP_GROWTH ** (1 + getWaveConfig(wave, difficulty).enemyGrowthOffset - getWaveConfig(wave - 1, difficulty).enemyGrowthOffset);
      assert.ok(step > 1.4 && step < 1.75, `${difficulty} wave ${wave}: x${step.toFixed(2)}`);
    }
  }
});

test('the three difficulties stay in order on every wave', () => {
  for (let wave = 1; wave <= 20; wave++) {
    const [recruit, veteran, elite] = MODES.map(mode => getWaveConfig(wave, mode));
    assert.ok(recruit.activeTarget < veteran.activeTarget && veteran.activeTarget <= elite.activeTarget, `crowd ${wave}`);
    assert.ok(recruit.bossHp < veteran.bossHp && veteran.bossHp < elite.bossHp, `boss ${wave}`);
    if (wave > MIDDLE_FROM) assert.ok(grunt(wave, 'recruit') < grunt(wave, 'veteran') && grunt(wave, 'veteran') < grunt(wave, 'elite'), `grunt ${wave}`);
  }
  assert.ok(DIFFICULTIES.elite.salvage > DIFFICULTIES.veteran.salvage);
});

test('a leak hurts more each wave, but slowly', () => {
  for (const type of Object.keys(ENEMY_BASE_STATS)) for (const wave of [1, 9, 14, 20]) {
    assert.equal(enemyContactDamage(type, wave), Math.max(1, Math.round(ENEMY_BASE_STATS[type].contact * CONTACT_GROWTH ** (wave - 1))));
  }
  // One heavy at Wave 13 used to cost 42 soldiers.
  assert.ok(enemyContactDamage('heavy', 13) <= 10);
});

test('boss health opens low, then grows by chapter and by who it is', () => {
  assert.equal(getWaveConfig(3, 'veteran').bossHp, BOSS_OPENING_HP);
  const bosses = [6, 9, 12, 15, 18].map(wave => getWaveConfig(wave, 'veteran').bossHp);
  bosses.forEach((hp, index) => {
    const bulk = BOSS_BULK[(index + 1) % 4], next = BOSS_BULK[(index + 2) % 4];
    if (index + 1 < bosses.length) assert.ok(Math.abs(bosses[index + 1] / hp - BOSS_CHAPTER_HP_GROWTH * next / bulk) < 1e-3);
  });
  for (const mode of MODES) assert.equal(getWaveConfig(3, mode).bossHp, Math.round(BOSS_OPENING_HP * DIFFICULTIES[mode].bossHp));
});

test('late enemy and boss statistics remain finite at extreme waves', () => {
  for (const difficulty of MODES) {
    const wave = getWaveConfig(Number.MAX_SAFE_INTEGER, difficulty);
    assert.equal(wave.bossHp, MAX_ENEMY_STAT);
    for (const type of Object.keys(ENEMY_BASE_STATS)) {
      assert.equal(enemyHitPoints(type, wave.wave, undefined, wave.enemyGrowthOffset), MAX_ENEMY_STAT);
      assert.equal(enemyContactDamage(type, wave.wave), MAX_ENEMY_STAT);
    }
  }
});

test('a reserve brings back a share of the squad, and never less than the old handful', () => {
  for (const mode of MODES) {
    const run = { ...createCleanRun(1, mode), lives: 1, waveTroops: 120 };
    assert.equal(reviveSession(run).session.player.troops, Math.round(120 * DIFFICULTIES[mode].recoveryShare));
    assert.equal(reviveSession({ ...run, waveTroops: 14 }).session.player.troops, DIFFICULTIES[mode].recoveryTroops);
    assert.equal(reviveSession({ ...run, waveTroops: undefined }).session.player.troops, DIFFICULTIES[mode].recoveryTroops, 'a run saved by the live version has no count yet');
  }
});
