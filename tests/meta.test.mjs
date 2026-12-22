import test from 'node:test';
import assert from 'node:assert/strict';
import {
  META_TRACKS, defaultProfile, loadProfile, saveProfile, purchaseMeta,
  salvageForRun, offlineAccrual, startingBonuses, recordRunEnd, metaCost, META_KEY,
} from '../src/meta.mjs';

function fakeStorage() {
  const map = new Map();
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
}

test('profile round-trips through storage', () => {
  const storage = fakeStorage();
  const profile = { ...defaultProfile(), salvage: 77, tiers: { startingTroops: 3 }, runs: 2 };
  saveProfile(profile, storage);
  assert.equal(storage.getItem(META_KEY) !== null, true);
  const loaded = loadProfile(storage);
  assert.equal(loaded.salvage, 77);
  assert.equal(loaded.tiers.startingTroops, 3);
  assert.equal(loaded.runs, 2);
});

test('corrupt or missing storage falls back to a default profile', () => {
  const storage = fakeStorage();
  storage.setItem(META_KEY, '{not json');
  assert.deepEqual(loadProfile(storage), defaultProfile());
  assert.deepEqual(loadProfile(fakeStorage()), defaultProfile());
});

test('meta purchases spend salvage, apply tiers, and respect caps and funds', () => {
  let profile = { ...defaultProfile(), salvage: metaCost('startingTroops', 0) };
  const bought = purchaseMeta(profile, 'startingTroops');
  assert.equal(bought.ok, true);
  assert.equal(bought.profile.salvage, 0);
  assert.equal(bought.profile.tiers.startingTroops, 1);
  assert.equal(purchaseMeta(bought.profile, 'startingTroops').ok, false);
  const capped = { ...defaultProfile(), salvage: 1e9, tiers: { startingTroops: META_TRACKS.find(t => t.id === 'startingTroops').maxTier } };
  assert.equal(purchaseMeta(capped, 'startingTroops').reason, 'capped');
});

test('starting bonuses scale with tiers', () => {
  const profile = { ...defaultProfile(), tiers: { startingPower: 8, startingTroops: 5 } };
  assert.deepEqual(startingBonuses(profile), { power: 2, troops: 20, plates: 0, points: 0, frenzy: 0 });
});

test('salvage rewards deeper runs and scavenger tiers multiply it', () => {
  const base = salvageForRun({ score: 5000, wave: 10, bossesDefeated: 3 }, defaultProfile());
  const boosted = salvageForRun({ score: 5000, wave: 10, bossesDefeated: 3 }, { ...defaultProfile(), tiers: { salvageRate: 10 } });
  assert.ok(base >= 1);
  assert.ok(boosted > base);
});

test('offline cache accrues with supply-line scaling and an 8h cap', () => {
  const now = Date.now();
  const fourHours = offlineAccrual({ ...defaultProfile(), lastSeen: now - 4 * 3600e3 }, now);
  assert.equal(fourHours.salvage, 40);
  const boosted = offlineAccrual({ ...defaultProfile(), tiers: { offlineRate: 10 }, lastSeen: now - 4 * 3600e3 }, now);
  assert.equal(boosted.salvage, 64);
  const week = offlineAccrual({ ...defaultProfile(), lastSeen: now - 7 * 24 * 3600e3 }, now);
  assert.equal(week.salvage, 80);
  assert.equal(week.capped, true);
});

test('recordRunEnd banks salvage, records bests, and stamps lastSeen', () => {
  const now = Date.now();
  const { profile, earned } = recordRunEnd(defaultProfile(), { score: 4200, wave: 9, bossesDefeated: 3 }, now);
  assert.ok(earned > 0);
  assert.equal(profile.salvage, earned);
  assert.deepEqual(profile.best, { wave: 9, score: 4200 });
  assert.equal(profile.lastSeen, now);
  assert.equal(profile.runs, 1);
  const second = recordRunEnd(profile, { score: 100, wave: 2, bossesDefeated: 0 }, now + 1000);
  assert.deepEqual(second.profile.best, { wave: 9, score: 4200 });
});

test('end-of-run credit distinguishes earned salvage from space actually available in the bank', () => {
  for (const room of [0, 7, 100]) {
    const before = { ...defaultProfile(), salvage: Number.MAX_SAFE_INTEGER - room };
    const result = recordRunEnd(before, { score: 10000, wave: 10, bossesDefeated: 2 }, 12345);
    assert.equal(result.earned, 37);
    assert.equal(result.credited, Math.min(room, 37));
    assert.equal(result.profile.salvage - before.salvage, result.credited);
    assert.equal(result.profile.earned, result.earned, 'nominal lifetime earnings retain their existing meaning');
  }
});

test('blocked storage access and malformed profiles cannot break startup', () => {
  const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(loadProfile(storage), defaultProfile());
  const profile = defaultProfile();
  assert.deepEqual(saveProfile(profile, storage), profile);
  const fake = fakeStorage();
  fake.setItem(META_KEY, 'null');
  assert.deepEqual(loadProfile(fake), defaultProfile());
  fake.setItem(META_KEY, JSON.stringify({ salvage: '100', earned: -4, best: { wave: -1, score: 99.9 },
    tiers: { startingTroops: 999, startingPower: -5, salvageRate: '25', unknown: 1 }, runs: 3.8, lastSeen: -100 }));
  const loaded = loadProfile(fake);
  assert.deepEqual(loaded, { salvage: 0, earned: 0, tiers: { startingTroops: 20 },
    best: { wave: 0, score: 99 }, lastSeen: 0, runs: 3, looks: [], look: 'blue' });
  assert.deepEqual(startingBonuses(loaded), { power: 0, troops: 80, plates: 0, points: 0, frenzy: 0 });
  assert.equal(purchaseMeta({ ...profile, salvage: NaN }, 'startingTroops').ok, false);
});

test('a denied browser storage getter allows session-only profile access', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('Storage is unavailable'); },
  });
  try {
    assert.deepEqual(loadProfile(), defaultProfile());
    const profile = { ...defaultProfile(), salvage: 20 };
    assert.deepEqual(saveProfile(profile), profile);
    const storage = fakeStorage();
    saveProfile(profile, storage);
    assert.deepEqual(loadProfile(storage), profile);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});
