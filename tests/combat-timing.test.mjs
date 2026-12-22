import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
function gameFunction(name) {
  const match = source.match(new RegExp(`^function ${name}\\([^]*?^}`, 'm'));
  assert.ok(match, `expected the production ${name} function`);
  return match[0];
}

test('boss phase changes preserve nearby attacks and accelerate distant attacks', () => {
  const boss = { hp: 50, maxHp: 100, phase: 1, attackTimer: .04, x: 0, y: .6 };
  const changePhase = new Function('run', 'config', `
    const addFloater = () => {}, burst = () => {}, addTrauma = () => {}, triggerHitStop = () => {};
    const audio = { bossPhase() {} };
    ${gameFunction('updateBossPhase')}
    return updateBossPhase;
  `)({ boss }, { bossPhaseCount: 3 });

  changePhase();
  assert.equal(boss.phase, 2);
  assert.equal(boss.attackTimer, .04);

  boss.hp = 20;
  boss.attackTimer = 3;
  changePhase();
  assert.equal(boss.phase, 3);
  assert.equal(boss.attackTimer, .85);
});

test('a queued animation callback from before resume cannot rewind the frame clock', () => {
  const runtime = new Function(`
    let lastTimestamp = 100, ambientTime = 0, accumulator = 0, renderAlpha = 0, updates = 0;
    let frameCounter = 0;
    const consumeHitStopTime = elapsed => elapsed;
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const SIM_STEP = 1 / 60, MAX_CATCHUP_STEPS = 6, ACTIVE_STATES = ['playing'], state = 'playing', GAME_STATE = { GAME_OVER: 'gameOver' };
    const updateEffects = () => {};
    const qaFrozen = false, stressMode = false, frameSamples = [];
    const adaptRenderQuality = () => {}, applyScreenShake = () => {}, draw = () => {};
    const requestAnimationFrame = () => {}, update = () => { updates += 1; };
    ${gameFunction('loop')}
    return { loop, snapshot: () => ({ lastTimestamp, ambientTime, updates, frameSamples }) };
  `)();

  runtime.loop(40);
  assert.equal(runtime.snapshot().lastTimestamp, 100);
  assert.equal(runtime.snapshot().ambientTime, 0);

  runtime.loop(110);
  assert.deepEqual(runtime.snapshot(), { lastTimestamp: 110, ambientTime: .01, updates: 0, frameSamples: [10] });
});
