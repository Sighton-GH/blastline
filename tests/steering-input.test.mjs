import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { THUMB_TRAVEL, TAP_MS, beginThumbDrag, moveThumbDrag, touchGain } from '../src/touch-steer.mjs';
import { LANE_LIMIT } from '../src/core.mjs';
import { createProjection, roadHalfWidth } from '../src/projection.mjs';

const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const handlers = source.slice(source.indexOf('const STEER_KEYS ='), source.indexOf('dom.difficultyPicker.addEventListener'));
const resetInput = source.match(/^function resetInput\(\) \{[^]*?^}/m)?.[0] || '';
const isUpgradeInfoOpen = source.match(/^function isUpgradeInfoOpen\(\) \{.*\}/m)?.[0] || '';

function inputFixture(overrides = {}) {
  const windowEvents = new Map();
  const canvasEvents = new Map();
  const moves = [];
  const setup = new vm.Script(`
    let steeringPointerId = null, pointerDownAt, pointerDownClientX, pointerDownClientY, pointerTypeName, pointerMovedFar, thumbDrag = null;
    const GAME_STATE = { PLAYING: 'playing' };
    const ACTIVE_STATES = ['playing'], state = 'playing', keys = {};
    ${resetInput}
    ${isUpgradeInfoOpen}
    ${handlers}
    globalThis.steering = steerKeyHeld;
    globalThis.pointerMoved = () => pointerMovedFar;
  `);
  const context = vm.createContext({
    dom: { rewardCards: { addEventListener() {} }, upgradeInfo: { classList: { contains: () => true } } },
    canvas: { addEventListener: (name, handle) => canvasEvents.set(name, handle) },
    document: { addEventListener() {} },
    addEventListener: (name, handle) => windowEvents.set(name, handle),
    performance: { now: () => 0 }, run: { player: { targetX: 0 } }, laneHalfWidth: () => 149, LANE_LIMIT, TAP_MS, beginThumbDrag, moveThumbDrag,
    pointerMove: x => moves.push(x),
    updateRewardScrollHint() {},
    ...overrides
  });
  setup.runInContext(context);
  return { windowEvents, canvasEvents, steering: context.steering, pointerMoved: context.pointerMoved, moves };
}

test('a modifier change during key release clears steering', () => {
  const { windowEvents, steering } = inputFixture();
  windowEvents.get('keydown')({ key: 'a', preventDefault() {} });
  assert.equal(steering(), true);
  windowEvents.get('keyup')({ key: 'A' });
  assert.equal(steering(), false);
});

test('a secondary touch cannot steer or end the active drag', () => {
  const { windowEvents, canvasEvents, moves } = inputFixture();
  const touch = (pointerId, clientX) => ({ pointerId, clientX, button: 0, pointerType: 'touch' });
  canvasEvents.get('pointerdown')(touch(1, 60));
  canvasEvents.get('pointerdown')(touch(2, 220));
  canvasEvents.get('pointermove')(touch(2, 200));
  windowEvents.get('pointerup')(touch(2, 200));
  canvasEvents.get('pointermove')(touch(1, 110));
  windowEvents.get('pointercancel')(touch(1, 110));
  canvasEvents.get('pointermove')(touch(1, 180));
  assert.deepEqual(moves, [60, 110]);
});

test('held Escape does not repeat pause or dismiss another surface', () => {
  let paused = 0;
  const { windowEvents } = inputFixture({ pauseGame: () => { paused += 1; } });
  const pressEscape = repeat => windowEvents.get('keydown')({ key: 'Escape', repeat, preventDefault() {} });
  pressEscape(false);
  assert.equal(paused, 1);
  pressEscape(true);
  pressEscape(true);
  assert.equal(paused, 1);
});

test('touch hold tolerance includes vertical and diagonal drag without affecting steering ownership', () => {
  const { canvasEvents, pointerMoved, moves } = inputFixture();
  const touch = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, button: 0, pointerType: 'touch' });
  canvasEvents.get('pointerdown')(touch(1, 60, 600));
  canvasEvents.get('pointermove')(touch(1, 67, 606));
  assert.equal(pointerMoved(), false);
  canvasEvents.get('pointermove')(touch(2, 60, 720));
  assert.equal(pointerMoved(), false);
  canvasEvents.get('pointermove')(touch(1, 71, 611));
  assert.equal(pointerMoved(), true);
  assert.deepEqual(moves, [60, 67, 71]);
});

test('a thumb covers the whole road without leaving its corner, on every phone and tablet', () => {
  for (const [width, height] of [[320, 568], [360, 800], [390, 844], [430, 932], [667, 375], [844, 390], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1366, 1024]]) {
    const half = roadHalfWidth(createProjection(width, height), .9), gain = touchGain(half, LANE_LIMIT);
    assert.ok(2 * LANE_LIMIT * half / gain <= THUMB_TRAVEL * 1.08 + 1e-9, `${width}x${height}`);
    if (height > width && width < 500) assert.equal(gain, 1, 'upright phones still follow the finger exactly');
  }
});

test('a tablet drag starts without a jump, turns back at once at the rail, and a tap still sends the squad there', () => {
  const half = 313, drag = beginThumbDrag(700, -.5, half, LANE_LIMIT);
  assert.equal(moveThumbDrag(drag, 700), -.5);
  assert.equal(moveThumbDrag(drag, 5000), LANE_LIMIT);
  assert.ok(moveThumbDrag(drag, 4990) < LANE_LIMIT);
  let now = 0;
  const run = { player: { targetX: .2 } };
  const { windowEvents, canvasEvents, moves } = inputFixture({ performance: { now: () => now }, run, laneHalfWidth: () => half });
  const touch = (clientX, type) => ({ pointerId: 1, clientX, clientY: 900, button: 0, pointerType: 'touch', type });
  canvasEvents.get('pointerdown')(touch(700)); canvasEvents.get('pointermove')(touch(760));
  assert.ok(run.player.targetX > .2); assert.deepEqual(moves, []);
  now = 90; windowEvents.get('pointerup')(touch(760, 'pointerup')); assert.deepEqual(moves, []);
  canvasEvents.get('pointerdown')(touch(300)); now = 170; windowEvents.get('pointerup')(touch(300, 'pointerup'));
  assert.deepEqual(moves, [300]);
});
