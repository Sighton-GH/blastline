import test from 'node:test';
import assert from 'node:assert/strict';
import { FRONTS, applyFront, waveFront } from '../src/wave-fronts.mjs';
import { SHOP_BY_ID, getWaveConfig } from '../src/core.mjs';

const waves = Array.from({ length: 24 }, (_, index) => index + 1);

test('the opening chapter and every boss wave stay ordinary', () => {
  for (let seed = 0; seed < 200; seed += 1) for (const wave of waves) {
    const front = waveFront(seed * 7919, wave);
    if (wave < 4 || wave % 3 === 0) assert.equal(front, null);
    else if (wave >= 10) assert.ok(front);
    if (front) assert.ok(front.from <= wave, `${front.id} at ${wave}`);
  }
  for (const wave of [NaN, -3, undefined, Infinity]) assert.doesNotThrow(() => waveFront(1, wave));
  assert.ok(waveFront(5, 1_000_001) || true);
});

test('each chapter before wave 10 has exactly one front, and a run is the same after a resume', () => {
  for (let seed = 0; seed < 200; seed += 1) {
    for (const [a, b] of [[4, 5], [7, 8]]) assert.equal(Number(Boolean(waveFront(seed, a))) + Number(Boolean(waveFront(seed, b))), 1);
    assert.equal(waveFront(seed, 14), waveFront(seed, 14));
  }
});

test('runs differ from each other, and a front rests until most others have been', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const met = waves.map(wave => waveFront(seed * 104729, wave)?.id).filter(Boolean);
    orders.add(met.slice(0, 5).join());
    for (let at = 1; at < met.length; at += 1) assert.notEqual(met[at], met[at - 1]);
    assert.ok(new Set(met.slice(0, 8)).size >= 5, met.join());
  }
  assert.ok(orders.size > 90, `${orders.size} different openings in 300 runs`);
});

test('a front shows its own kind clearly while the recipe stays whole and bounded', () => {
  for (const difficulty of ['recruit', 'veteran', 'elite']) for (const front of FRONTS) for (let wave = front.from; wave < 40; wave += 1) {
    const plain = getWaveConfig(wave, difficulty), changed = applyFront(plain, front);
    const sum = Object.values(changed.composition).reduce((total, share) => total + share, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
    const lead = Object.keys(front.boost)[0];
    assert.ok(changed.composition[lead] >= .12 && changed.composition[lead] > plain.composition[lead] * 1.7, `${front.id} ${wave}`);
    assert.ok(changed.activeTarget <= plain.activeCap && changed.activeTarget >= plain.activeTarget * .6);
    for (const same of ['duration', 'enemySpeed', 'bossHp', 'spawnInterval', 'pressure', 'density']) assert.equal(changed[same], plain[same]);
  }
  const plain = getWaveConfig(5, 'veteran');
  assert.equal(applyFront(plain, null), plain);
});

test('the Armory only recommends things it sells, and every line fits a phone banner', () => {
  for (const front of FRONTS) {
    assert.ok(front.counters.length && front.counters.every(id => SHOP_BY_ID[id]), front.id);
    assert.ok(front.short.length <= 28 && front.advice.length <= 75, front.id);
    assert.doesNotMatch(front.advice + front.short + front.name, /[–—]/);
  }
});
