import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_BASE_STATS, MAX_ENEMY_STAT, getWaveConfig, enemyHitPoints, enemyContactDamage } from '../src/core.mjs';
import { getWaveConfig as historicalWaveConfig } from '../src/historical-balance-config.mjs';

test('isolated control preserves introductory normal waves and historical schedule', () => {
  for (const difficulty of ['recruit', 'veteran', 'elite']) for (let wave = 1; wave <= 4; wave++) {
    const current = getWaveConfig(wave, difficulty), old = historicalWaveConfig(wave, difficulty);
    assert.equal(current.enemyGrowthOffset, 0);
    for (const key of ['duration', 'activeTarget', 'activeCap', 'hordeSize', 'spawnInterval', 'enemySpeed', 'pressure', 'bossCadence']) assert.equal(current[key], old[key], `${difficulty}/${wave}/${key}`);
    assert.deepEqual(current.composition, old.composition);
    for (const type of Object.keys(ENEMY_BASE_STATS)) {
      assert.equal(enemyHitPoints(type, wave, undefined, current.enemyGrowthOffset), enemyHitPoints(type, wave));
      assert.equal(enemyContactDamage(type, wave, current.enemyGrowthOffset), enemyContactDamage(type, wave));
    }
  }
});

test('isolated control adds difficulty-specific late pressure without changing wave duration', () => {
  const offsets = { recruit: .5, veteran: .65, elite: .8 };
  for (const [difficulty, rate] of Object.entries(offsets)) {
    assert.equal(getWaveConfig(5, difficulty).enemyGrowthOffset, rate);
    assert.equal(getWaveConfig(14, difficulty).enemyGrowthOffset, 10 * rate);
    assert.equal(getWaveConfig(14, difficulty).duration, historicalWaveConfig(14, difficulty).duration);
  }
  // Rounded 1.62^18, 1.62^19.5 and 1.62^21, independently evaluated at 60 decimal digits.
  assert.deepEqual(['recruit', 'veteran', 'elite'].map(d => enemyHitPoints('grunt', 14, undefined, getWaveConfig(14, d).enemyGrowthOffset)), [5906, 12177, 25108]);
});

test('isolated pacing candidate changes opening health independently of later chapters', () => {
  assert.equal(getWaveConfig(3, 'veteran').bossHp, 4000);
  assert.equal(getWaveConfig(6, 'veteran').bossHp, 22800);
  assert.equal(getWaveConfig(9, 'veteran').bossHp, 54720);
  assert.equal(getWaveConfig(12, 'veteran').bossHp, 131328);
  assert.equal(getWaveConfig(3, 'recruit').bossHp, 3930);
  assert.equal(getWaveConfig(3, 'elite').bossHp, 4080);
  assert.equal(getWaveConfig(6, 'recruit').bossHp, 22399);
  assert.equal(getWaveConfig(6, 'elite').bossHp, 23256);
});

test('isolated late-game enemy and boss statistics remain finite at extreme waves', () => {
  for (const difficulty of ['recruit', 'veteran', 'elite']) {
    const wave = getWaveConfig(Number.MAX_SAFE_INTEGER, difficulty);
    assert.equal(wave.bossHp, MAX_ENEMY_STAT);
    for (const type of Object.keys(ENEMY_BASE_STATS)) {
      assert.equal(enemyHitPoints(type, wave.wave, undefined, wave.enemyGrowthOffset), MAX_ENEMY_STAT);
      assert.equal(enemyContactDamage(type, wave.wave, wave.enemyGrowthOffset), MAX_ENEMY_STAT);
    }
  }
});
