import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { openRuntimeEvidence, appendEvidence, EVIDENCE_SCHEMA, runtimeTechnicalPass } from '../tools/balance-evidence.mjs';

const jobs = [1, 2].map(seed => ({ section: 'difficulty-matrix', difficulty: 'veteran', seed, policy: 'balanced' }));
const manifest = () => ({ schemaVersion: EVIDENCE_SCHEMA, revision: 'committed', sourceHashes: { 'src/game.js': 'hash' },
  runtimeSnapshot: { sha256: 'snapshot', sourceMatchesRevision: true }, harnessBundleHash: 'bundle', harnessFiles: { driver: 'driverhash' },
  policyHash: 'policy', parameters: { secondsLimit: 900, workers: 1, auditWaves: true, startPaused: false, stopAfter: null }, expected: jobs.length });
const outcome = index => ({ ...jobs[index], policySeed: jobs[index].seed, seconds: 123, state: 'game-over', censored: false, invalid: [] });
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-resume-'));
  const output = path.join(root, 'evidence');
  openRuntimeEvidence({ output, manifest: manifest(), jobs });
  return { output, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
const bytes = output => Object.fromEntries(fs.readdirSync(output).sort().map(name => [name, fs.readFileSync(path.join(output, name), 'utf8')]));

test('explicit identical resume keeps complete outcomes and all sticky failures without trusting summary', () => {
  const f = fixture();
  try {
    appendEvidence(f.output, 'runs', outcome(0));
    appendEvidence(f.output, 'errors', { message: 'retained browser error' });
    appendEvidence(f.output, 'failures', { reason: 'retained failed assertion' });
    appendEvidence(f.output, 'attempts', { event: 'begin', attemptId: 'interrupted' });
    fs.writeFileSync(path.join(f.output, 'summary.json'), '{"acceptance":{"technicalPass":true}}');
    const before = bytes(f.output), changedOperational = manifest();
    changedOperational.parameters.startPaused = true; changedOperational.parameters.stopAfter = 1;
    const loaded = openRuntimeEvidence({ output: f.output, manifest: changedOperational, jobs, resume: true });
    assert.deepEqual(loaded.runs, [outcome(0)]); assert.deepEqual(loaded.pendingJobs, [jobs[1]]);
    assert.equal(loaded.errors.length, 1); assert.equal(loaded.failures.length, 1);
    assert.deepEqual(loaded.interruptedAttempts, ['interrupted']);
    assert.deepEqual(bytes(f.output), before, 'loader is read-only');
  } finally { f.cleanup(); }
});

test('source, asset, harness, policy, and scenario changes refuse resume without changing files', () => {
  const f = fixture();
  try {
    appendEvidence(f.output, 'runs', outcome(0));
    for (const mutate of [m => m.revision = 'other', m => m.sourceHashes['src/game.js'] = 'other',
      m => m.runtimeSnapshot.sha256 = 'other', m => m.harnessBundleHash = 'other', m => m.harnessFiles.driver = 'other',
      m => m.policyHash = 'other', m => m.parameters.secondsLimit = 899, m => m.parameters.workers = 2,
      m => m.parameters.auditWaves = false, m => m.schemaVersion = 1, m => delete m.harnessBundleHash]) {
      const next = manifest(); mutate(next); const before = bytes(f.output);
      assert.throws(() => openRuntimeEvidence({ output: f.output, manifest: next, jobs, resume: true }));
      assert.deepEqual(bytes(f.output), before);
    }
    assert.throws(() => openRuntimeEvidence({ output: f.output, manifest: manifest(), jobs }), /explicit --resume/);
  } finally { f.cleanup(); }
});

test('foreign, duplicate, malformed, and truncated completed outcomes cannot be silently skipped', () => {
  for (const contents of [JSON.stringify({ ...outcome(0), seed: 999 }) + '\n',
    JSON.stringify(outcome(0)) + '\n' + JSON.stringify(outcome(0)) + '\n',
    JSON.stringify({ ...outcome(0), seconds: 'Infinity' }) + '\n', '{broken}\n', JSON.stringify(outcome(0))]) {
    const f = fixture();
    try {
      fs.writeFileSync(path.join(f.output, 'runs.ndjson'), contents); const before = bytes(f.output);
      assert.throws(() => openRuntimeEvidence({ output: f.output, manifest: manifest(), jobs, resume: true }));
      assert.deepEqual(bytes(f.output), before);
    } finally { f.cleanup(); }
  }
});

test('missing or malformed error/attempt ledgers cannot reset prior evidence', () => {
  for (const mutate of [o => fs.unlinkSync(path.join(o, 'errors.ndjson')),
    o => fs.writeFileSync(path.join(o, 'failures.ndjson'), '{"reason":"partial"}'),
    o => appendEvidence(o, 'attempts', { event: 'end', attemptId: 'never-started' })]) {
    const f = fixture();
    try { mutate(f.output); const before = bytes(f.output);
      assert.throws(() => openRuntimeEvidence({ output: f.output, manifest: manifest(), jobs, resume: true }));
      assert.deepEqual(bytes(f.output), before);
    } finally { f.cleanup(); }
  }
});

test('a completed invalid outcome still fails after loss before its diagnostic append', () => {
  const f = fixture();
  try {
    // Reproduce the exact inter-append boundary identified in independent review:
    // the completed outcome is durable, but its separate failure record is absent.
    appendEvidence(f.output, 'runs', { ...outcome(0), invalid: [{ reason: 'nonfinite value', key: 'power', value: 'Infinity' }] });
    appendEvidence(f.output, 'runs', outcome(1));
    const loaded = openRuntimeEvidence({ output: f.output, manifest: manifest(), jobs, resume: true });
    assert.equal(loaded.pendingJobs.length, 0); assert.equal(loaded.failures.length, 0);
    const source = process.env.BLASTLINE_RESUME_GATE_REVISION
      ? execFileSync('git', ['show', `${process.env.BLASTLINE_RESUME_GATE_REVISION}:tools/runtime-balance-validation.mjs`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' })
      : fs.readFileSync(new URL('../tools/runtime-balance-validation.mjs', import.meta.url), 'utf8');
    const expression = source.match(/^  const technicalPass = (.+);$/m);
    assert.ok(expression, 'actual production driver acceptance expression exists');
    const accepted = vm.runInNewContext(expression[1], { ...loaded, jobs, runtimeTechnicalPass, deterministic: true, sourceMatchesRevision: true });
    assert.equal(accepted, false, 'a retained invalid outcome must independently fail technical acceptance');
  } finally { f.cleanup(); }
});
