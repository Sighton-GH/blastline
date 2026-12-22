import test from 'node:test';
import assert from 'node:assert/strict';
import { fadeDown, paintMistySky, SKY_CHAPTERS } from '../src/sky.mjs';
import { createProjection, groundY, bridgeHalfWidth } from '../src/projection.mjs';
import { ENGAGEMENT_Y } from '../src/core.mjs';

test('the mist dissolves in one smooth run with no step a viewer could read as an edge', () => {
  const stops = [];
  const target = { save() {}, restore() {}, fillRect() {}, createLinearGradient: () => ({ addColorStop: (at, color) => stops.push([at, Number(color.match(/,([\d.]+)\)$/)[1])]) }) };
  fadeDown(target, 100, 0, 100);
  assert.deepEqual(stops[0], [0, 1]);
  assert.deepEqual(stops.at(-1), [1, 0]);
  for (let index = 1; index < stops.length; index += 1) {
    const step = stops[index - 1][1] - stops[index][1];
    assert.ok(step >= 0 && step < .13, `step ${step}`);
  }
});

test('the bridge outlives the row where enemies form up, narrowing as it goes', () => {
  for (const [width, height] of [[1440, 813], [390, 844], [844, 390]]) {
    const projection = createProjection(width, height);
    const top = groundY(projection, -.72), line = groundY(projection, ENGAGEMENT_Y), end = groundY(projection, .46);
    assert.ok(top > 0 && line - top > height * .05, 'road is still visible behind the front rank');
    assert.ok((line - top) / (end - top) > .3 && (line - top) / (end - top) < .7, 'the fight starts inside the fade');
    assert.ok(bridgeHalfWidth(projection, -.72) < bridgeHalfWidth(projection, ENGAGEMENT_Y) * .85);
  }
  assert.equal(typeof paintMistySky, 'function'); assert.ok(SKY_CHAPTERS.length);
});
