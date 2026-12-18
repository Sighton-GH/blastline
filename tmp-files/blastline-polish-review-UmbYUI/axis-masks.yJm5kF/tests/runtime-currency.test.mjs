import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { addSafeCounter, ECO_INTEREST_PER_TIER, format, formatCompact } from '../src/core.mjs';
import { defaultProfile, loadProfile, saveProfile, offlineAccrual, META_KEY } from '../src/meta.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
function runtime(run) {
  const floaters = [];
  const context = { run, Number, Math, addSafeCounter, ECO_INTEREST_PER_TIER, format, formatCompact,
    upgradeTier: () => 5, addFloater: (...args) => floaters.push(args) };
  vm.createContext(context);
  for (const name of ['awardPoints', 'awardEcoInterest']) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match, `production ${name} exists`);
    vm.runInContext(match[0], context);
  }
  return { ...context, floaters };
}

test('live awards preserve ordinary rounding and cannot overflow or poison currency/score', () => {
  for (const amount of [0, .2, .6, 1.6, 7, 1_000]) {
    const c = runtime({ points: 123, score: 456 });
    assert.equal(c.awardPoints(amount), Math.round(amount));
    assert.equal(c.run.points, 123 + Math.round(amount));
    assert.equal(c.run.score, 456 + Math.round(amount));
  }
  const c = runtime({ points: Number.MAX_SAFE_INTEGER - 1, score: Number.MAX_SAFE_INTEGER - 2 });
  assert.equal(c.awardPoints(10), 1);
  assert.equal(c.run.points, Number.MAX_SAFE_INTEGER);
  assert.equal(c.run.score, Number.MAX_SAFE_INTEGER);
  for (const amount of [NaN, Infinity, -Infinity, -1]) assert.equal(c.awardPoints(amount), 0);
  assert.ok(Number.isSafeInteger(c.run.points) && Number.isSafeInteger(c.run.score));
});

test('live Logistics credits only available integer capacity and never invents spendable supply', () => {
  const c = runtime({ points: Number.MAX_SAFE_INTEGER - 7, score: 0,
    ecoUnspent: Number.MAX_SAFE_INTEGER - 10, debugEco: Number.MAX_SAFE_INTEGER - 3 });
  c.awardEcoInterest();
  assert.equal(c.run.points, Number.MAX_SAFE_INTEGER);
  assert.equal(c.run.score, 7);
  assert.equal(c.run.ecoUnspent, Number.MAX_SAFE_INTEGER - 3);
  assert.equal(c.run.debugEco, Number.MAX_SAFE_INTEGER);
  assert.equal(c.floaters.length, 1);
  assert.equal(c.floaters[0][2], '+7 SUPPLY');
  c.awardEcoInterest();
  assert.equal(c.run.score, 7);
  assert.equal(c.floaters.length, 1, 'a saturated bank must not show an uncredited award');

  const ordinary = runtime({ points: 1_000, score: 2_000, ecoUnspent: 100, debugEco: 0 });
  ordinary.awardEcoInterest();
  assert.equal(ordinary.run.points, 1_200);
  assert.equal(ordinary.run.score, 2_200);
  assert.equal(ordinary.run.ecoUnspent, 300);
});

test('live startup cache claim keeps memory, storage and displayed credit consistent at the currency rail', () => {
  const now = 100 * 3600_000;
  const startup = source.match(/let profile = loadProfile\(\);[^]*?(?=let rng =)/)?.[0];
  assert.ok(startup, 'production startup profile/cache claim exists');
  for (const salvage of [100, Number.MAX_SAFE_INTEGER - 7, Number.MAX_SAFE_INTEGER]) {
    const initial = { ...defaultProfile(), salvage, tiers: { startingTroops: 3 }, lastSeen: now - 8 * 3600_000 };
    let stored = JSON.stringify(initial);
    const storage = { getItem: key => key === META_KEY ? stored : null, setItem: (key, value) => { assert.equal(key, META_KEY); stored = value; } };
    const context = { addSafeCounter, loadProfile: () => loadProfile(storage),
      saveProfile: profile => saveProfile(profile, storage), offlineAccrual: profile => offlineAccrual(profile, now), Date: { now: () => now } };
    vm.createContext(context);
    vm.runInContext(startup, context);
    const { profile, returningCache } = vm.runInContext('({ profile, returningCache })', context);
    const credit = Math.min(80, Number.MAX_SAFE_INTEGER - salvage);
    assert.equal(profile.salvage, salvage + credit);
    assert.ok(Number.isSafeInteger(profile.salvage));
    assert.equal(returningCache.salvage, credit);
    assert.equal(profile.lastSeen, now);
    assert.equal(profile.tiers.startingTroops, 3, 'existing permanent progression is retained');
    assert.deepEqual(JSON.parse(JSON.stringify(profile)), JSON.parse(stored));
  }
});
