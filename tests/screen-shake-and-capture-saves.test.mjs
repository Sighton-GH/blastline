import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const vm = createRequire(import.meta.url)('node:vm');
const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const extract = name => {
  const match = source.match(new RegExp(`^function ${name}\\([^]*?^}$`, 'm'));
  assert.ok(match, `missing ${name}`);
  return match[0];
};

function shakeRuntime(state) {
  const context = vm.createContext({
    Math, stageElement: { style: { transform: 'stale' } }, stageShaken: true, qaFrozen: false,
    ACTIVE_STATES: ['playing', 'boss', 'recovery'], state, W: 1440, H: 813, ambientTime: 0, shakeTrauma: 1,
  });
  vm.runInContext(extract('applyScreenShake'), context);
  return context;
}

test('a shake in progress settles back to centre after a panel opens', () => {
  const runtime = shakeRuntime('boss-reward');
  for (let frame = 0; frame < 30; frame += 1) { runtime.ambientTime += 1 / 60; runtime.applyScreenShake(1 / 60); }
  assert.equal(runtime.shakeTrauma, 0);
  assert.equal(runtime.stageElement.style.transform, '');
});

test('the shaken stage always covers every edge of the screen', () => {
  const runtime = shakeRuntime('playing');
  for (let frame = 0; frame < 30; frame += 1) {
    runtime.ambientTime += 1 / 60;
    runtime.applyScreenShake(1 / 60);
    const parts = runtime.stageElement.style.transform.match(/translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0\) scale\(([\d.]+)\)/);
    assert.ok(parts, runtime.stageElement.style.transform);
    const [x, y, scale] = parts.slice(1).map(Number);
    assert.ok(Math.abs(x) <= (scale - 1) * runtime.W / 2 + .02, `side edge exposed at frame ${frame}`);
    assert.ok(Math.abs(y) <= (scale - 1) * runtime.H / 2 + .02, `top or bottom edge exposed at frame ${frame}`);
  }
});

test('staged capture scenes never write records, salvage or the saved run', () => {
  const writes = [];
  const context = vm.createContext({
    captureMode: 'gameover', stressMode: false, runCommitted: false, armoryMode: 'shop', armoryRewardPicked: false,
    localStorage: { setItem: (...args) => writes.push(args), getItem: () => null }, writeRunCheckpoint: (...args) => writes.push(args),
    serializeRunCheckpoint: () => ({}), run: { score: 9e9, wave: 99, bestCombo: 999 }, records: {}, state: 'playing', GAME_STATE: {},
  });
  vm.runInContext(['saveIsolated', 'saveRunCheckpoint'].map(extract).join('\n'), context);
  context.saveRunCheckpoint('wave');
  assert.deepEqual(writes, []);
  const over = extract('gameOver');
  assert.match(over, /saveIsolated\(\) \? \{\} : commitRunRecords\(\)/);
  assert.match(over, /if \(!saveIsolated\(\)\) clearRunCheckpoint\(\);/);
  assert.match(over, /if \(!saveIsolated\(\)\) \{\s+profile = runEnd\.profile;\s+saveProfile\(profile\);/);
});
