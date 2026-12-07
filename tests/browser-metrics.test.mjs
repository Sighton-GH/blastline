import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeIntervals, frameGatePassed, normalizeRefreshQuantization, summarizeFrameWindow, measureFrames } from '../tools/browser-metrics.mjs';

test('frame evidence retains startup stalls, all raw samples and strictly-over-50 fraction', () => {
  const samples = [500, 50, 16.7, 16.6, 50.1, 16.7];
  const result = summarizeIntervals(samples);
  assert.deepEqual(result.rawIntervals, samples);
  assert.equal(result.samples, 6);
  assert.equal(result.max, 500);
  assert.equal(result.over50, 2 / 6);
});

test('rendered cadence fails when rAF remains 60Hz but canvas draws every third callback', () => {
  const raf = summarizeIntervals(Array(120).fill(1000 / 60));
  const rendered = summarizeIntervals(Array(40).fill(50));
  assert.ok(frameGatePassed(raf, 1000 / 60));
  assert.equal(frameGatePassed(rendered, 1000 / 30), false);
});

test('refresh normalization retains missed refreshes and empty evidence never passes', () => {
  assert.equal(normalizeRefreshQuantization(16.8, 1000 / 60), 1000 / 60);
  assert.equal(normalizeRefreshQuantization(33.3, 1000 / 60), 33.3);
  assert.equal(frameGatePassed(summarizeIntervals([]), 1000 / 60), false);
});

test('soak closing windows retain a complete stall across the window boundary', () => {
  const evidence = { rafTimestamps: [1000, 1010, 1020, 1200, 1210, 1220], drawTimestamps: [1000, 1020, 1200, 1220] };
  const closing = summarizeFrameWindow(evidence, 150, 220);
  assert.deepEqual(closing.raf.rawIntervals, [180, 10, 10]);
  assert.deepEqual(closing.rendered.rawIntervals, [180, 20]);
  assert.equal(frameGatePassed(closing.raf, 1000 / 60), false);
  assert.throws(() => summarizeFrameWindow(evidence, 100, 100), /Invalid/);
});

test('a completed frame sample releases page probe arrays while retaining returned raw evidence', async () => {
  const previous = new Map(['__blastlineFrameProbe', '__blastlineTest', 'requestAnimationFrame', 'performance'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  let now = 0;
  globalThis.__blastlineFrameProbe = { active: false, draws: [], drawWallTimes: [] };
  globalThis.__blastlineTest = { getState: () => ({ state: 'boss', wave: 3, bossTime: now / 1000, visibleSquad: 60, activeEnemies: 180, bullets: 200, enemyBullets: 10, particles: 50, telegraphs: [], renderScale: 1 }) };
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  globalThis.requestAnimationFrame = callback => queueMicrotask(() => {
    now += 20;
    if (__blastlineFrameProbe.active) { __blastlineFrameProbe.draws.push(now); __blastlineFrameProbe.drawWallTimes.push(now + 1); }
    callback(now);
  });
  try {
    const result = await measureFrames({ evaluate: (callback, argument) => callback(argument) }, 100);
    assert.deepEqual(result.drawTimestamps, [20, 40, 60, 80, 100]);
    assert.equal(result.rendered.samples, 4);
    assert.equal(result.renderedPerRaf, 1);
    assert.deepEqual(__blastlineFrameProbe.draws, []);
    assert.deepEqual(__blastlineFrameProbe.drawWallTimes, []);
    assert.equal(__blastlineFrameProbe.active, false);
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
