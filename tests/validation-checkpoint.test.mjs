import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { writeValidationCheckpoint } from '../tools/validation-checkpoint.mjs';

test('an interrupted validation checkpoint cannot claim a pass or replace the final report', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-checkpoint-'));
  try {
    const finalReport = path.join(directory, 'validation.json');
    fs.writeFileSync(finalReport, 'existing final evidence');
    const checkpoint = writeValidationCheckpoint(directory, {
      revision: 'test-revision', phase: 'stress-completed',
      incomplete: false, pass: true, automatedFullMatrixPassed: true,
      performanceEvidence: { stress4x: 'performance-stress4x.json' },
    });
    const first = JSON.parse(fs.readFileSync(checkpoint, 'utf8'));
    assert.equal(first.incomplete, true);
    assert.equal(first.pass, null);
    assert.equal(first.automatedFullMatrixPassed, false);
    assert.equal(first.performanceEvidence.stress4x, 'performance-stress4x.json');
    writeValidationCheckpoint(directory, { phase: 'soak-running', elapsedMs: 5000 });
    assert.equal(JSON.parse(fs.readFileSync(checkpoint, 'utf8')).phase, 'soak-running');
    assert.equal(fs.existsSync(`${checkpoint}.tmp`), false);
    assert.equal(fs.readFileSync(finalReport, 'utf8'), 'existing final evidence');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
