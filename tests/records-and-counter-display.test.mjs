import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { addSafeCounter, format, formatCompact } from '../src/core.mjs';
import { EMPTY_RECORDS, normalizeRecords } from '../src/records.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
function runtime(names, overrides = {}) {
  const context = { addSafeCounter, format, formatCompact, EMPTY_RECORDS, normalizeRecords, RECORDS_KEY: 'blastline-records-v1', Number, Math,
    renderRecords() {}, localStorage: { getItem() { return null; }, setItem() {} }, ...overrides };
  vm.createContext(context);
  for (const name of names) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match, `actual ${name} function is present`);
    vm.runInContext(match[0], context);
  }
  return context;
}

test('compact counters fit ordinary HUD values through the maximum safe integer', () => {
  assert.equal(formatCompact(0), '0');
  assert.equal(formatCompact(1234), format(1234));
  assert.equal(formatCompact(10000), '10.0K');
  assert.equal(formatCompact(999950), '1.0M');
  assert.equal(formatCompact(999950000), '1.0B');
  assert.equal(formatCompact(1e12), '1.0T');
  assert.equal(formatCompact(Number.MAX_SAFE_INTEGER), '9.0Q');
  for (const value of [NaN, Infinity, -Infinity, -10, undefined, 'Infinity']) assert.equal(formatCompact(value), '0');
});

test('record sanitation preserves valid fields and rejects malformed values individually', () => {
  for (const value of [null, [], 'bad', 42]) assert.deepEqual(normalizeRecords(value), EMPTY_RECORDS);
  const valid = { bestScore: Number.MAX_SAFE_INTEGER, bestWave: 999999, bestCombo: 53, runs: Number.MAX_SAFE_INTEGER };
  assert.deepEqual(normalizeRecords(valid), valid);
  assert.deepEqual(normalizeRecords({ bestScore: 'Infinity', bestWave: '1e309', bestCombo: 42, runs: {} }), { bestScore: 0, bestWave: 1, bestCombo: 42, runs: 0 });
  assert.deepEqual(normalizeRecords({ bestScore: 1e30, bestWave: -3, bestCombo: 2.7, runs: Infinity }), { bestScore: Number.MAX_SAFE_INTEGER, bestWave: 1, bestCombo: 3, runs: 0 });
});

test('actual record loader tolerates corrupt JSON and unavailable storage without losing valid bests', () => {
  for (const stored of ['broken json', '[]', 'null']) {
    const c = runtime(['loadRecords'], { localStorage: { getItem: () => stored } });
    assert.deepEqual(JSON.parse(JSON.stringify(c.loadRecords())), EMPTY_RECORDS);
  }
  const blocked = runtime(['loadRecords'], { localStorage: { getItem() { throw new Error('blocked'); } } });
  assert.deepEqual(JSON.parse(JSON.stringify(blocked.loadRecords())), EMPTY_RECORDS);
  const partial = runtime(['loadRecords'], { localStorage: { getItem: () => JSON.stringify({ bestScore: 'Infinity', bestWave: 19, bestCombo: 45, runs: 8 }) } });
  assert.deepEqual(JSON.parse(JSON.stringify(partial.loadRecords())), { bestScore: 0, bestWave: 19, bestCombo: 45, runs: 8 });
});

test('actual record commit is once-only, exact at the rail and preserves better earlier results', () => {
  const saves = [];
  const c = runtime(['latestRecords', 'commitRunRecords'], { runCommitted: false,
    records: { bestScore: 5000, bestWave: 9, bestCombo: 30, runs: Number.MAX_SAFE_INTEGER }, run: { score: 8000, wave: 4, bestCombo: 40 },
    localStorage: { setItem(key, value) { saves.push({ key, value }); } } });
  assert.deepEqual(JSON.parse(JSON.stringify(c.commitRunRecords())), { score: true, wave: false, combo: true });
  assert.deepEqual(c.records, { bestScore: 8000, bestWave: 9, bestCombo: 40, runs: Number.MAX_SAFE_INTEGER });
  assert.equal(saves.length, 1);
  assert.deepEqual(JSON.parse(saves[0].value), c.records);
  c.commitRunRecords(); assert.equal(saves.length, 1);
});

test('actual compact display keeps its complete exact value for accessible names and hover', () => {
  const element = { title: '', attributes: {}, getAttribute(name) { return this.attributes[name]; }, setAttribute(name, value) { this.attributes[name] = value; } };
  const c = runtime(['setCounterText'], { setText(target, value) { target.textContent = value; } });
  c.setCounterText(element, Number.MAX_SAFE_INTEGER, '+', ' SALVAGE');
  assert.equal(element.textContent, '+9.0Q SALVAGE');
  assert.equal(element.title, `+${format(Number.MAX_SAFE_INTEGER)} SALVAGE`);
  assert.equal(element.attributes['aria-label'], element.title);
});
