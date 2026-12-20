import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { addSafeCounter } from '../src/core.mjs';
import { EMPTY_RECORDS, normalizeRecords } from '../src/records.mjs';
import { META_KEY, defaultProfile, normalizeProfile, saveProfile, recordRunEnd, purchaseMeta } from '../src/meta.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const RECORDS_KEY = 'blastline-records-v1';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); }, data };
}

function runtime(names, overrides = {}) {
  const context = { addSafeCounter, EMPTY_RECORDS, normalizeRecords, RECORDS_KEY, META_KEY, normalizeProfile, recordRunEnd, purchaseMeta,
    saveProfile: profile => saveProfile(profile, context.localStorage), Number, Math, JSON, Date: { now: () => 5_000 },
    renderRecords() {}, saveRunCheckpoint() {}, ...overrides };
  vm.createContext(context);
  for (const name of names) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match, `actual ${name} function is present`);
    vm.runInContext(match[0], context);
  }
  return context;
}

test('a run committed in a stale tab cannot lower bests another tab already saved', () => {
  const storage = memoryStorage({ [RECORDS_KEY]: JSON.stringify({ bestScore: 3294, bestWave: 4, bestCombo: 53, runs: 1 }) });
  const c = runtime(['latestRecords', 'commitRunRecords'], { localStorage: storage, runCommitted: false,
    records: { ...EMPTY_RECORDS }, run: { score: 1076, wave: 2, bestCombo: 30 } });
  const result = JSON.parse(JSON.stringify(c.commitRunRecords()));
  assert.deepEqual(result, { score: false, wave: false, combo: false }, 'no false personal best');
  assert.deepEqual(JSON.parse(storage.data.get(RECORDS_KEY)), { bestScore: 3294, bestWave: 4, bestCombo: 53, runs: 2 });
});

test('records stay session-only when storage is unavailable', () => {
  const c = runtime(['latestRecords'], { localStorage: { getItem() { throw new Error('blocked'); } },
    records: { bestScore: 10, bestWave: 2, bestCombo: 3, runs: 1 } });
  assert.deepEqual(JSON.parse(JSON.stringify(c.latestRecords())), { bestScore: 10, bestWave: 2, bestCombo: 3, runs: 1 });
});

test('hiding a stale tab keeps salvage another tab banked', () => {
  const storage = memoryStorage({ [META_KEY]: JSON.stringify({ ...defaultProfile(), salvage: 6, lastSeen: 1_000 }) });
  const c = runtime(['latestProfile', 'markProfileSeen'], { localStorage: storage, profile: { ...defaultProfile(), salvage: 0, lastSeen: 500 } });
  c.markProfileSeen();
  const saved = JSON.parse(storage.data.get(META_KEY));
  assert.equal(saved.salvage, 6);
  assert.equal(saved.lastSeen, 5_000);
  assert.equal(c.profile.salvage, 6);
});

test('the latest profile falls back to memory when storage is empty, blocked or corrupt', () => {
  const memory = { ...defaultProfile(), salvage: 9 };
  for (const localStorage of [memoryStorage(), { getItem() { throw new Error('blocked'); } }, memoryStorage({ [META_KEY]: '{broken' })]) {
    const c = runtime(['latestProfile'], { localStorage, profile: memory });
    assert.equal(c.latestProfile().salvage, 9);
  }
});

test('run end, field-upgrade purchases and tab sync all start from the saved profile', () => {
  assert.match(source, /const runEnd = recordRunEnd\(latestProfile\(\), \{/);
  assert.match(source, /const result = purchaseMeta\(latestProfile\(\), track\.id\);/);
  assert.match(source, /addEventListener\('storage', event => \{/);
});
