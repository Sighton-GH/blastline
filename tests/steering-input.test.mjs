import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const handlers = source.slice(source.indexOf('const STEER_KEYS ='), source.indexOf('dom.difficultyPicker.addEventListener'));
const resetInput = source.match(/^function resetInput\(\) \{[^]*?^}/m)?.[0] || '';

function inputFixture() {
  const windowEvents = new Map();
  const canvasEvents = new Map();
  const moves = [];
  const setup = new vm.Script(`
    let steeringPointerId = null, pointerActive = false, pointerDownAt, pointerDownClientX, pointerTypeName, pointerMovedFar;
    const GAME_STATE = { PLAYING: 'playing' };
    const ACTIVE_STATES = ['playing'], state = 'playing', keys = {};
    ${resetInput}
    ${handlers}
    globalThis.steering = steerKeyHeld;
  `);
  const context = vm.createContext({
    dom: { rewardCards: { addEventListener() {} }, upgradeInfo: { classList: { contains: () => true } } },
    canvas: { addEventListener: (name, handle) => canvasEvents.set(name, handle) },
    document: { addEventListener() {} },
    addEventListener: (name, handle) => windowEvents.set(name, handle),
    performance: { now: () => 0 },
    pointerMove: x => moves.push(x),
    updateRewardScrollHint() {},
  });
  setup.runInContext(context);
  return { windowEvents, canvasEvents, steering: context.steering, moves };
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
