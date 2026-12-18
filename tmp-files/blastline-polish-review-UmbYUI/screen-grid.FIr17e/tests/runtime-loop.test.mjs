import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLoopFixture, runLoopSchedule, runHitStopSchedule } from '../tools/runtime-loop-fixture.mjs';
import { GAME_STATE } from '../src/core.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} versus ${expected}`);
const compared = ['simulationTime', 'waveTime', 'enemyY', 'projectileX', 'projectileY', 'playerX', 'playerTargetX', 'logicalVolleysDue', 'logicalVolleysStarted'];

test('production callback rates preserve wall-time movement, held steering and due fire cadence', () => {
  const expected = runLoopSchedule(source, 60);
  close(expected.simulationTime, 3, 'three seconds of combat');
  close(expected.playerTargetX, .3, 'held key affects the real movement target');
  assert.ok(expected.playerX > .28 && expected.playerX < .3, 'actual movement eases toward that target');
  close(expected.enemyY, .13, 'ordinary enemy marches for the same elapsed time');
  close(expected.projectileX, .12, 'actual projectile movement advances for three seconds');
  for (const hz of [144, 120, 60, 30, 20, 10]) {
    const actual = runLoopSchedule(source, hz);
    for (const key of compared) close(actual[key], expected[key], `${hz} Hz ${key}`);
    assert.equal(actual.draws, hz * 3 + 1, 'every callback still draws');
    assert.ok(actual.accumulator >= 0 && actual.accumulator < 1 / 60);
  }
});

test('irregular callback intervals retain fractional time without an unbounded catch-up', () => {
  const c = createLoopFixture(source), intervals = [7, 12, 47, 83, 16, 100, 33, 55, 9, 61];
  c.tick(1000);
  let elapsed = 0, index = 0;
  while (elapsed < 3000) {
    elapsed += Math.min(intervals[index++ % intervals.length], 3000 - elapsed);
    const before = c.simulationTime;
    c.tick(1000 + elapsed);
    assert.ok(c.simulationTime - before <= .1 + 1e-9, 'at most six fixed steps per callback');
    assert.ok(c.accumulator >= 0 && c.accumulator < 1 / 60);
    assert.ok(c.renderAlpha >= 0 && c.renderAlpha <= 1);
  }
  const expected = runLoopSchedule(source, 60);
  for (const key of compared) close(c.snapshot()[key], expected[key], `irregular ${key}`);
});

test('a six-step frame retains the previous sub-step remainder', () => {
  const c = createLoopFixture(source);
  c.tick(1000); c.tick(1008); c.tick(1108);
  close(c.simulationTime, .1, 'six fixed steps');
  close(c.accumulator, .008, 'prior eight milliseconds retained');
  c.tick(1117);
  close(c.simulationTime, 7 / 60, 'the retained fraction completes the next step');
});

test('a foreground blocking stall catches up at most 100 ms and leaves no later burst', () => {
  const c = createLoopFixture(source);
  c.tick(1000); c.tick(2000);
  close(c.simulationTime, .1, 'one-second stall receives the bounded allowance');
  close(c.run.enemies[0].y, .101, 'enemy does not teleport through the stalled second');
  assert.ok((c.run.logicalVolleysDue || 0) <= 1);
  c.tick(2000 + 1000 / 60);
  close(c.simulationTime, 7 / 60, 'no hidden accumulated second remains');
  assert.ok((c.run.logicalVolleysDue || 0) <= 1);
});

test('actual visibility handling clears held input, stays paused and resumes without away-time catch-up', () => {
  const c = createLoopFixture(source);
  c.tick(1000); c.tick(1025);
  c.document.hidden = true; c.visibilityChanged();
  const before = c.snapshot();
  assert.equal(c.state, GAME_STATE.PAUSED);
  assert.equal(c.keys.ArrowRight, false);
  c.tick(60000);
  close(c.simulationTime, before.simulationTime, 'no hidden-page advancement');
  c.document.hidden = false; c.visibilityChanged();
  assert.equal(c.state, GAME_STATE.PAUSED, 'returning requires explicit Resume');
  c.now = 120000; c.resumeGame();
  assert.equal(c.lastTimestamp, 120000);
  c.tick(120000 + 1000 / 60);
  close(c.simulationTime - before.simulationTime, 1 / 60, 'only the resumed callback advances');
  close(c.run.player.targetX, before.playerTargetX, 'cleared key does not keep steering');
  assert.ok((c.run.logicalVolleysDue || 0) - before.logicalVolleysDue <= 1);
});

test('a menu or game-over transition stops the remainder of a catch-up immediately', () => {
  const c = createLoopFixture(source), actualUpdate = c.update;
  c.update = dt => { actualUpdate(dt); c.state = GAME_STATE.GAME_OVER; };
  c.tick(1000); c.tick(1100);
  close(c.simulationTime, 1 / 60, 'only the update before the transition runs');
  assert.equal(c.accumulator, 0);
  assert.equal(c.frameCounter, 2, 'the completed state is still drawn');
});

test('hit-stop keeps fractional scaled time without modifying the fixed physics step', () => {
  const c = createLoopFixture(source);
  c.hitStopHold = 1;
  c.tick(1000);
  for (let frame = 1; frame <= 5; frame += 1) c.tick(1000 + frame * 20);
  assert.equal(c.simulationTime, 0);
  close(c.accumulator, .015, '100 ms scaled by the existing 0.15 hit-stop');
  c.tick(1120);
  close(c.simulationTime, 1 / 60, 'a full fixed step is admitted only when enough time accrues');
  close(c.accumulator, .018 - 1 / 60, 'scaled fraction is retained');
});

test('the same hit-stop event integrates the same hold and linear recovery at every callback rate', () => {
  // 80 ms at .15 + 120 ms averaging .15 and 1 + 800 ms ordinary time.
  const intended = .08 * .15 + .12 * (.15 + 1) / 2 + .8;
  const expected = runHitStopSchedule(source, 60);
  for (const hz of [144, 120, 60, 30, 20, 10]) {
    const actual = runHitStopSchedule(source, hz);
    close(actual.integratedGameSeconds, intended, `${hz} Hz exact hit-stop integral`);
    for (const key of compared) close(actual[key], expected[key], `${hz} Hz hit-stop ${key}`);
    assert.equal(actual.hitStopHold, 0);
    assert.equal(actual.hitStopEase, 0);
  }
});

test('a callback crossing hold, recovery and ordinary-time boundaries keeps every portion', () => {
  const c = createLoopFixture(source);
  c.triggerHitStop(.08);
  close(c.consumeHitStopTime(.05), .05 * .15, 'first hold portion');
  close(c.hitStopHold, .03, 'hold remainder');
  close(c.hitStopEase, .12, 'recovery has not started');
  const acrossHold = c.consumeHitStopTime(.05);
  close(acrossHold, .03 * .15 + .02 * (.15 + (.15 + .85 * .02 / .12)) / 2, 'hold then recovery');
  close(c.hitStopHold, 0, 'hold ends at zero');
  close(c.hitStopEase, .1, 'only recovery time actually consumed is removed');
  const acrossRecovery = c.consumeHitStopTime(.15);
  close(acrossRecovery, .1 * ((.15 + .85 * .02 / .12) + 1) / 2 + .05, 'recovery then ordinary time');
  assert.equal(c.hitStopEase, 0);
});

test('irregular hit-stop callbacks and a retrigger retain the intended timing', () => {
  const c = createLoopFixture(source);
  c.tick(1000); c.triggerHitStop(.08);
  c.tick(1020); c.tick(1075); c.tick(1100);
  const firstIntegral = .08 * .15 + .02 * (.15 + (.15 + .85 * .02 / .12)) / 2;
  close(c.snapshot().integratedGameSeconds, firstIntegral, 'first event at the retrigger instant');
  c.triggerHitStop(.04);
  let elapsed = 100, index = 0;
  const intervals = [9, 73, 28, 100, 11, 55];
  while (elapsed < 1000) {
    elapsed += Math.min(intervals[index++ % intervals.length], 1000 - elapsed);
    c.tick(1000 + elapsed);
  }
  // Retrigger deliberately restarts a 40 ms hold and the existing 120 ms recovery.
  const rest = .04 * .15 + .12 * (.15 + 1) / 2 + (.9 - .04 - .12);
  close(c.snapshot().integratedGameSeconds, firstIntegral + rest, 'retrigger integral');
  assert.equal(c.hitStopHold, 0); assert.equal(c.hitStopEase, 0);
});

test('the existing reduced-motion preference bypasses hit-stop', () => {
  const c = createLoopFixture(source);
  c.REDUCED_MOTION = true;
  c.tick(1000); c.triggerHitStop(.08);
  for (let frame = 1; frame <= 10; frame += 1) c.tick(1000 + frame * 100);
  close(c.snapshot().integratedGameSeconds, 1, 'ordinary time with reduced motion');
  assert.equal(c.hitStopHold, 0); assert.equal(c.hitStopEase, 0);
});
