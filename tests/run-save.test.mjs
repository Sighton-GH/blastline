import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCleanRun, purchaseUpgrade, GAME_STATE } from '../src/core.mjs';
import {
  RUN_SAVE_KEY, RUN_SAVE_VERSION, serializeRunCheckpoint, parseRunCheckpoint, restoreRewardChoices,
  loadRunCheckpoint, writeRunCheckpoint, clearRunCheckpoint,
} from '../src/run-save.mjs';

function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key), data };
}

function builtRun() {
  let run = createCleanRun(1234, 'elite');
  run = { ...run, wave: 7, state: GAME_STATE.ARMORY, points: 5000, score: 81234, kills: 640, bestCombo: 33, bossesDefeated: 2, lives: 1, ecoUnspent: 120 };
  run = purchaseUpgrade(run, 'damage').session;
  run.player.troops = 57;
  return run;
}

test('a checkpoint round-trips the build, totals and difficulty', () => {
  const run = builtRun();
  const saved = parseRunCheckpoint(JSON.stringify(serializeRunCheckpoint(run, { kind: 'wave', now: 99 })));
  assert.equal(saved.version, RUN_SAVE_VERSION);
  assert.equal(saved.kind, 'wave');
  assert.equal(saved.difficulty, 'elite');
  assert.equal(saved.wave, 7);
  assert.equal(saved.score, 81234);
  assert.equal(saved.points, run.points);
  assert.equal(saved.lives, 1);
  assert.equal(saved.bossesDefeated, 2);
  assert.equal(saved.player.troops, 57);
  assert.equal(saved.player.power, run.player.power);
  assert.deepEqual(saved.upgradeTiers, run.upgradeTiers);
  assert.deepEqual(saved.purchaseCounts, run.purchaseCounts);
  assert.equal(saved.rewardChoices, null);
  assert.equal(saved.savedAt, 99);
});

test('an unclaimed free boss pick is kept, a claimed one is not', () => {
  const run = { ...builtRun(), armoryPicks: 1, rewardChoices: [{ id: 'piercing' }, { id: 'fireRate' }, { id: 'armor' }] };
  const open = parseRunCheckpoint(serializeRunCheckpoint(run, { kind: 'armory', armoryMode: 'reward' }));
  assert.deepEqual(open.rewardChoices, ['piercing', 'fireRate', 'armor']);
  assert.equal(open.armoryPicks, 1);
  const claimed = parseRunCheckpoint(serializeRunCheckpoint(run, { kind: 'armory', armoryMode: 'shop', rewardPicked: true }));
  assert.equal(claimed.rewardChoices, null);
  const offer = restoreRewardChoices(open.rewardChoices, run);
  assert.deepEqual(offer.map(item => item.id), ['piercing', 'fireRate', 'armor']);
  assert.ok(offer.every(item => item.tier >= 1 && item.title));
});

test('old, broken or tampered saves are ignored', () => {
  const good = serializeRunCheckpoint(builtRun());
  const variants = [
    null, '', 'not json', '[]', '42', JSON.stringify({}),
    JSON.stringify({ ...good, version: RUN_SAVE_VERSION + 1 }),
    JSON.stringify({ ...good, version: 0 }),
    JSON.stringify({ ...good, kind: 'boss' }),
    JSON.stringify({ ...good, difficulty: 'godmode' }),
    JSON.stringify({ ...good, wave: 0 }),
    JSON.stringify({ ...good, wave: 'seven' }),
    JSON.stringify({ ...good, lives: 9 }),
    JSON.stringify({ ...good, score: -5 }),
    JSON.stringify({ ...good, points: 'Infinity' }),
    JSON.stringify({ ...good, upgradeTiers: { notAnUpgrade: 3 } }),
    JSON.stringify({ ...good, purchaseCounts: [] }),
    JSON.stringify({ ...good, player: { ...good.player, troops: 0 } }),
    JSON.stringify({ ...good, player: { ...good.player, power: -1 } }),
    JSON.stringify({ ...good, player: null }),
    JSON.stringify({ ...good, kind: 'armory', rewardChoices: ['hack'] }),
  ];
  for (const raw of variants) assert.equal(parseRunCheckpoint(raw), null, `rejects ${String(raw).slice(0, 60)}`);
});

test('storage helpers survive blocked storage and clear the save', () => {
  const storage = memoryStorage();
  assert.equal(loadRunCheckpoint(storage), null);
  assert.ok(writeRunCheckpoint(serializeRunCheckpoint(builtRun()), storage));
  assert.equal(loadRunCheckpoint(storage).wave, 7);
  clearRunCheckpoint(storage);
  assert.equal(storage.data.has(RUN_SAVE_KEY), false);
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(loadRunCheckpoint(blocked), null);
  assert.equal(writeRunCheckpoint({}, blocked), false);
  assert.doesNotThrow(() => clearRunCheckpoint(blocked));
});

const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the game checkpoints each wave and the Armory, and clears the save when a run ends', () => {
  assert.match(game, /function startWave\(\) \{[^]*?saveRunCheckpoint\('wave'\);\n\}/);
  assert.match(game, /function openArmory\(\) \{[^]*?saveRunCheckpoint\('armory'\);\n\}/);
  assert.match(game, /function markProfileSeen\(\) \{[^]*?saveRunCheckpoint\(\);/);
  assert.match(game, /clearRunCheckpoint\(\);/);
  assert.match(html, /<button id="continueRunBtn"/);
});

test('on short landscape screens RESUME RUN and DEPLOY sit side by side so DEPLOY stays on screen', () => {
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 560px\) \{\n  \.continue-run-button:not\(\[hidden\]\), \.continue-run-button:not\(\[hidden\]\) \+ \.play-button \{ display: inline-grid; width: calc\(50% - 12px\);/);
  assert.match(html, /<button id="continueRunBtn"[^\n]*\n\s*<button id="playBtn"/);
});
