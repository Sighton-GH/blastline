import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createProjection } from '/tmp/blastline-resumed/src/projection.mjs';
import * as baseline from '/tmp/blastline-resumed/src/combat-geometry.mjs';
import * as candidate from '/tmp/blastline-combat-prune-joint/src/combat-geometry.mjs';
import * as baselineProjection from '/tmp/blastline-resumed/src/enemy-hit-geometry.mjs';
import * as candidateProjection from '/tmp/blastline-combat-prune-joint/src/enemy-hit-geometry.mjs';

let seed = 833043;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const samples = [];
let contacts = 0;
const rectangles = ['transport', 'technical', 'grunt', 'bulwark', 'shield'];
for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1365, 768], [1920, 1080]]) {
  const projection = createProjection(width, height);
  for (let i = 0; i < 12_000; i += 1) {
    const y = .05 + random() * .9, x = (random() - .5) * 1.9;
    const enemy = { x, y, previousX: x + (random() - .5) * .2, previousY: y + (random() - .5) * .06, bob: random() * 6, type: rectangles[i % rectangles.length] };
    const geometry = baselineProjection.prepareEnemyHitGeometry(projection, enemy, Math.min(110, width * .26), 1, .984);
    const shot = { previousX: x + (random() - .5) * .9, previousY: y + (random() - .5) * .2,
      x: x + (random() - .5) * .9, y: y + (random() - .5) * .2, radius: i % 2 === 0 ? .004 : .013 };
    const a = baselineProjection.prepareProjectileSweep(projection, shot);
    const b = candidateProjection.prepareProjectileSweep(projection, shot);
    assert.deepEqual(b, a);
    const before = baseline.projectedEnemyHitTime(a, geometry);
    assert.equal(candidate.projectedEnemyHitTime(b, geometry), before);
    if (Number.isFinite(before)) contacts += 1;
    samples.push({ projection, geometry, shot });
  }
}
const variants = { baseline: [baseline, baselineProjection], candidate: [candidate, candidateProjection] };
function run(name, reps) {
  const [geometry, projection] = variants[name];
  const scratch = {};
  let total = 0;
  const begin = performance.now();
  for (let i = 0; i < reps; i += 1) {
    for (const row of samples) {
      const sweep = projection.prepareProjectileSweep(row.projection, row.shot, scratch);
      const contact = geometry.projectedEnemyHitTime(sweep, row.geometry);
      if (Number.isFinite(contact)) total += contact;
    }
  }
  return { name, durationMs: performance.now() - begin, total };
}
run('baseline', 2);
run('candidate', 2);
const trials = ['baseline', 'candidate', 'candidate', 'baseline'].map(name => run(name, 5));
for (const trial of trials) assert.equal(trial.total, trials[0].total);
console.log(JSON.stringify({ samples: samples.length, contacts, trials }, null, 2));
