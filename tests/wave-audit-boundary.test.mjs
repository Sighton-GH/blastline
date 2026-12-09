import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
// Execute the production observer at its actual normal-clear boundary. The
// fixture changes later boss-escort peaks to verify phase attribution, not AI.
const boundary = source.match(/if \(run\.waveAudit && run\.waveAudit\.clearedAt === undefined\) Object\.assign\(run\.waveAudit, \{[^]*?\n        \}\);/);
assert.ok(boundary, 'production normal-clear observer exists');

test('normal-wave population peaks stay pinned when boss escorts change the live peaks', () => {
  const audit = { peakActive: 42, peakPositiveDepth: 35, peakOpaque: 30, peakExposedBody: 28, peakEligible: 24 };
  const c = { simulationTime: 50, run: { waveTime: 35, enemiesSpawned: 90, waveAudit: audit } };
  vm.createContext(c); vm.runInContext(boundary[0], c);
  assert.deepEqual(JSON.parse(JSON.stringify(audit.normalPeaks)), { active: 42, positiveDepth: 35, opaque: 30, exposedBody: 28, eligible: 24 });
  assert.equal(audit.clearedAt, 50); assert.equal(audit.clearWaveTime, 35); assert.equal(audit.normalEnemiesSpawned, 90);
  Object.assign(audit, { peakActive: 80, peakPositiveDepth: 75, peakOpaque: 70, peakExposedBody: 68, peakEligible: 64 });
  c.simulationTime = 70; c.run.waveTime = 35; c.run.enemiesSpawned = 130;
  vm.runInContext(boundary[0], c);
  assert.deepEqual(JSON.parse(JSON.stringify(audit.normalPeaks)), { active: 42, positiveDepth: 35, opaque: 30, exposedBody: 28, eligible: 24 });
  assert.equal(audit.peakActive, 80, 'overall peaks remain separately observable');
  assert.equal(audit.clearedAt, 50); assert.equal(audit.normalEnemiesSpawned, 90);
});

test('disabled wave observation adds no normal-clear state', () => {
  const c = { simulationTime: 50, run: { waveTime: 35, enemiesSpawned: 90, waveAudit: null } };
  const before = JSON.stringify(c);
  vm.createContext(c); vm.runInContext(boundary[0], c);
  assert.equal(JSON.stringify(c), before);
});
