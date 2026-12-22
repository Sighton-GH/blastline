import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_STEPS, createQualityGovernor, drawInterval, frameDue, observeFrame } from '../src/quality.mjs';

// A device whose frame costs `cpu` plus `fill` at full sharpness, shown on a 60 Hz screen.
function play(governor, seconds, cost) {
  const levels = []; let clock = 0;
  while (clock < seconds * 1000) {
    const { scale } = QUALITY_STEPS[governor.level];
    const need = cost(scale, clock / 1000), gap = Math.max(1, Math.ceil(need / 16.67)) * 16.67;
    if (observeFrame(governor, gap)) levels.push(governor.level);
    clock += gap;
  }
  return levels;
}

test('a device that copes is never blurred, even in a crowd', () => {
  const governor = createQualityGovernor(); governor.crowded = true;
  assert.deepEqual(play(governor, 120, () => 14), []);
});

test('a weak phone settles on a sharpness it can hold and stays there', () => {
  const governor = createQualityGovernor();
  const levels = play(governor, 180, scale => 6 + 19 * scale * scale);
  assert.ok(levels.length <= 10, `changed ${levels.length} times in three minutes`);
  assert.ok(governor.level >= 1);
  const late = createQualityGovernor(); play(late, 60, scale => 6 + 19 * scale * scale);
  assert.ok(play(late, 120, scale => 6 + 19 * scale * scale).length <= 4);
});

test('a very slow device drops two steps at once, and full sharpness returns when the load has gone', () => {
  const governor = createQualityGovernor();
  assert.equal(play(governor, 4, scale => 80 * scale)[0], 2);
  play(governor, 90, () => 9);
  assert.equal(governor.level, 0);
});

test('a screen held at 30 frames by a battery saver keeps its full sharpness', () => {
  const governor = createQualityGovernor();
  for (let i = 0; i < 60 * 30; i += 1) observeFrame(governor, 33.3);
  assert.equal(governor.level, 0); assert.equal(governor.capped, true);
  for (let i = 0; i < 200; i += 1) observeFrame(governor, 16.7);
  assert.equal(governor.capped, false);
});

test('a phone too weak for the battery-saver test goes back to the lightest picture for good', () => {
  const governor = createQualityGovernor(), cost = scale => 8 + 32 * scale * scale;
  play(governor, 40, cost); assert.equal(governor.level, QUALITY_STEPS.length - 1);
  assert.deepEqual(play(governor, 120, cost), []);
});

test('odd gaps from hidden tabs and bad clocks are ignored', () => {
  const governor = createQualityGovernor();
  for (const gap of [0, -4, NaN, Infinity, 5000, undefined]) for (let i = 0; i < 100; i += 1) assert.equal(observeFrame(governor, gap), false);
  assert.equal(governor.window.length, 0);
});

test('menus draw a fraction of the frames, play draws all of them, and a forced frame always comes', () => {
  const count = (options, gap, seconds = 10) => {
    const pacer = { last: -1e9 }; let drawn = 0;
    for (let time = 0; time < seconds * 1000; time += gap) if (frameDue(pacer, time, drawInterval(options))) drawn += 1;
    return drawn / seconds;
  };
  assert.ok(count({ active: true }, 1000 / 60) >= 59.9);
  assert.ok(count({ active: true, refreshMs: 8.33 }, 1000 / 120) > 119, 'a fast desktop screen keeps every frame');
  const phone = count({ active: true, refreshMs: 8.33, touch: true }, 1000 / 120); assert.ok(phone > 59 && phone < 61, String(phone));
  assert.ok(count({ active: true, refreshMs: 11.1, touch: true }, 1000 / 90) > 89, 'a 90 Hz phone is not cut to 45');
  assert.ok(count({ active: false }, 1000 / 60) < 16); assert.ok(count({ active: false, home: true }, 1000 / 60) < 31);
  assert.ok(count({ active: false, settling: true }, 1000 / 60) >= 59.9);
  assert.equal(frameDue({ last: 100 }, 101, 66, true), true);
});

test('the readout tells the true speed, and only the low steps drop finishing touches', async () => {
  const { QUALITY_STEPS, frameReport } = await import('../src/quality.mjs');
  assert.equal(frameReport([]), 'measuring');
  const gaps = [...Array(95).fill(16.7), ...Array(5).fill(50)];
  assert.equal(frameReport(gaps, { level: 1, pixels: '640×1385' }), '54 fps · slowest 50 ms · sharpness 82% · 640×1385');
  assert.match(frameReport(gaps, { level: 3, plain: true }), /light mode$/);
  assert.deepEqual(QUALITY_STEPS.map(step => Boolean(step.plain)), [false, false, true, true]);
});
