import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const method = source.match(/    resumeRealtime\(\) \{[^]*?\n    \},/);
assert.ok(method, 'actual QA handoff method exists');
function fixture() {
  const c = createLoopFixture(source);
  vm.runInContext(`this.actualQa = { ${method[0]} };`, c);
  return c;
}
const plain = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} versus ${expected}`);

test('actual realtime handoff preserves the complete combat record and retained hit-stop', () => {
  const c = fixture();
  Object.assign(c, { now: 10_000, lastTimestamp: 1000, qaFrozen: true,
    ambientTime: 20, simulationTime: 12, accumulator: .004, hitStopHold: .08, hitStopEase: .12 });
  c.run.telegraphs.push({ lane: 1, time: .7, maxTime: .95, fired: false });
  const beforeRun = plain(c.run);
  const evidence = plain(c.actualQa.resumeRealtime());
  assert.deepEqual(plain(c.run), beforeRun, 'actors, projectiles, warnings, stats and run fields are untouched');
  const retained = ['ambientTime', 'simulationTime', 'accumulator', 'hitStopHold', 'hitStopEase'];
  assert.deepEqual(Object.fromEntries(retained.map(key => [key, evidence.after[key]])),
    Object.fromEntries(retained.map(key => [key, evidence.before[key]])));
  assert.equal(evidence.before.lastTimestamp, 1000);
  assert.equal(evidence.after.lastTimestamp, 10_000);
  assert.equal(evidence.before.qaFrozen, true);
  assert.equal(evidence.after.qaFrozen, false);

  // The next real callback covers one frame, not setup's nine seconds or the
  // 100-ms catch-up cap. No frozen callback is needed to drain wall-time debt.
  c.tick(10_000 + 1000 / 60);
  near(c.hitStopHold, .08 - 1 / 60);
  near(c.hitStopEase, .12);
  near(c.accumulator, .004 + 1 / 60 * .15);
  near(c.ambientTime, 20 + 1 / 60);
  near(c.simulationTime, 12);
  assert.deepEqual(plain(c.run), beforeRun, 'retained hit-stop prevents an unintended combat catch-up step');
});

test('an already-current normal frame schedule is identical with or without the QA handoff', () => {
  const normal = fixture(), handedOff = fixture();
  for (const c of [normal, handedOff]) Object.assign(c, {
    now: 1000, lastTimestamp: 1000, qaFrozen: false, accumulator: .005,
    hitStopHold: .025, hitStopEase: .12,
  });
  const evidence = plain(handedOff.actualQa.resumeRealtime());
  assert.deepEqual(evidence.before, evidence.after, 'an already-current clock is a no-op');
  for (let frame = 1; frame <= 90; frame++) {
    const timestamp = 1000 + frame * 1000 / 60;
    normal.tick(timestamp); handedOff.tick(timestamp);
    assert.deepEqual(handedOff.snapshot(), normal.snapshot());
    assert.deepEqual(plain(handedOff.run), plain(normal.run));
  }
});

for (const holdSeconds of [0, .08]) {
  test(`an already-queued stale callback cannot restore setup debt (hit-stop ${holdSeconds}s)`, () => {
    const stale = fixture(), fresh = fixture();
    for (const c of [stale, fresh]) {
      Object.assign(c, { now: 10_000, lastTimestamp: 1000, qaFrozen: true,
        ambientTime: 20, simulationTime: 12, accumulator: .004,
        hitStopHold: holdSeconds, hitStopEase: holdSeconds ? .12 : 0 });
      c.actualQa.resumeRealtime();
    }
    const beforeRun = plain(stale.run);
    // Chromium may deliver a callback timestamp sampled before the long setup
    // task. Its receipt time is current; its timestamp must not rewind the clock.
    stale.tick(9000);
    assert.equal(stale.lastTimestamp, 10_000, 'the stale callback cannot rewind the accepted wall clock');
    assert.equal(stale.ambientTime, 20);
    assert.equal(stale.simulationTime, 12);
    assert.equal(stale.hitStopHold, holdSeconds);
    assert.equal(stale.hitStopEase, holdSeconds ? .12 : 0);
    assert.deepEqual(plain(stale.run), beforeRun);

    for (let frame = 1; frame <= 90; frame++) {
      const timestamp = 10_000 + frame * 1000 / 60;
      stale.tick(timestamp); fresh.tick(timestamp);
      const left = stale.snapshot(), right = fresh.snapshot();
      delete left.draws; delete right.draws; // the zero-time callback still draws
      assert.deepEqual(left, right);
      assert.deepEqual(plain(stale.run), plain(fresh.run));
    }
  });
}

test('ordinary pause/resume also rejects a callback timestamp queued before Resume', () => {
  const c = fixture();
  Object.assign(c, { now: 10_000, lastTimestamp: 1000, qaFrozen: false });
  c.pauseGame();
  assert.equal(c.state, 'paused');
  c.resumeGame();
  assert.equal(c.state, 'playing');
  assert.equal(c.lastTimestamp, 10_000);
  c.tick(9000);
  c.tick(10_000 + 1000 / 60);
  near(c.simulationTime, 1 / 60);
  near(c.run.waveTime, 1 / 60);
});
