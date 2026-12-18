import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { clamp, lerp, laneBounds } from '../src/core.mjs';
import { createProjection, projectGround, projectedPixels } from '../src/projection.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const renderer = source.match(/function drawTelegraphs\([^]*?\n}/)?.[0];
assert.ok(renderer, 'test executes the production warning renderer');

function renderWarning(sceneProjection, ambientTime, time, reducedMotion) {
  const marks = [];
  let path;
  const ctx = {
    save() {}, restore() {},
    beginPath() { path = []; },
    moveTo(x, y) { path.push([x, y]); },
    lineTo(x, y) { path.push([x, y]); },
    closePath() {},
    fill() { marks.push({ color: this.fillStyle, alpha: this.globalAlpha, path }); },
    stroke() { marks.push({ color: this.strokeStyle, alpha: this.globalAlpha, width: this.lineWidth, path }); },
  };
  vm.runInNewContext(`${renderer}\ndrawTelegraphs(); drawTelegraphs(true);`, {
    ctx, run: { telegraphs: [{ lane: 1, source: { y: .68 }, time, maxTime: .72 }] },
    clamp, lerp, laneBounds, WARNING_LANE_INSET: .012, REDUCED_MOTION: reducedMotion,
    sceneProjection, projectedPixels, ambientTime, worldToScreen: (x, y) => projectGround(sceneProjection, x, y),
  });
  return marks;
}

test('lane warnings stay visibly marked at the old dark phases without removing direction or reduced motion', () => {
  for (const sceneProjection of [createProjection(390, 844), createProjection(1365, 768)]) {
    const lightTime = Math.PI / 68, darkTime = 3 * Math.PI / 68;
    const ready = renderWarning(sceneProjection, darkTime, .7, false);
    const imminent = renderWarning(sceneProjection, darkTime, .08, false);
    const earlier = renderWarning(sceneProjection, lightTime, .08, false);
    assert.ok(imminent[0].alpha > ready[0].alpha, 'the same lane wash intensifies toward the shot');
    assert.deepEqual(imminent[0].path, ready[0].path, 'urgency never changes the warned footprint');
    const chevrons = marks => marks.filter(mark => mark.color === '#ffe16a');
    for (const marks of [ready, imminent, earlier]) {
      assert.ok(marks.some(mark => mark.color === '#ff5347' && mark.alpha >= .75), 'both sides retain a bright rail');
      assert.equal(chevrons(marks).length, 5);
      for (const mark of chevrons(marks)) {
        const outline = marks[marks.indexOf(mark) - 1];
        assert.ok(mark.alpha >= .75, 'chevrons stay legible over the squad');
        assert.equal(outline.path, mark.path);
        assert.ok(outline.width > mark.width, 'dark outline remains broader than the bright chevron');
      }
    }
    assert.notDeepEqual(chevrons(earlier).map(mark => mark.path), chevrons(imminent).map(mark => mark.path));
    assert.deepEqual(renderWarning(sceneProjection, darkTime, .08, true), renderWarning(sceneProjection, lightTime, .08, true));
  }
});
