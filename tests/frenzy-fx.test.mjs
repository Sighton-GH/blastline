import test from 'node:test';
import assert from 'node:assert/strict';
import { FRENZY_BEAT, FRENZY_RELEASE, frenzyLook } from '../src/frenzy-fx.mjs';

test('Frenzy hits hard, runs steadily and drains away', () => {
  const start = { ...frenzyLook(.06, 5, 0) }, middle = { ...frenzyLook(2, 3, 0) }, late = { ...frenzyLook(4.8, .2, 0) }, after = { ...frenzyLook(0, 0, FRENZY_RELEASE) }, done = { ...frenzyLook(0, 0, 0) };
  assert.ok(start.flash > 0 && start.shock >= 0 && start.titleScale > 1.2 && start.edge > middle.edge);
  assert.ok(middle.power === 1 && middle.title === 0 && middle.shock === -1);
  assert.ok(late.power < middle.power && after.power <= late.power + .01 && after.power > 0);
  assert.equal(done.power, 0); assert.equal(done.edge, 0);
});
test('its light pulses slower than three times a second and holds still for reduced motion', () => {
  assert.ok(1 / FRENZY_BEAT < 3);
  const look = frenzyLook(.05, 5, 0, true);
  assert.equal(look.flash, 0); assert.equal(look.pulse, 0); assert.equal(look.streaks, 0); assert.equal(look.titleScale, 1); assert.equal(look.shock, -1);
});
