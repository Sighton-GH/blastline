import test from 'node:test';
import assert from 'node:assert/strict';
import { bridgeLampFirstDepth, bridgeLampPose, BRIDGE_LAMP_SPAN, createProjection } from '../src/projection.mjs';

test('lamps enter invisibly and keep moving past the old visible wrap', () => {
  for (const [width, height] of [[844, 390], [390, 844], [1365, 768]]) {
    const view = createProjection(width, height), base = -.34;
    const depths = scroll => {
      const y = bridgeLampFirstDepth(base, scroll);
      return [y, y + BRIDGE_LAMP_SPAN, y + 2 * BRIDGE_LAMP_SPAN];
    };
    const lamp = scroll => depths(scroll).map(y => bridgeLampPose(view, 1, y, {})).filter(Boolean).at(-1);
    assert.equal(bridgeLampPose(view, 1, -.60, {}), null);
    const before = lamp(1.38 - .0001), after = lamp(1.38 + .0001);
    assert.ok(before && after && after.y > before.y && after.y - before.y < 3);
    assert.equal(after.alpha, 1);
    assert.equal(bridgeLampPose(view, 1, 1.24, {}), null);
  }
});
