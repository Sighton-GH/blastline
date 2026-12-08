// A real six-job policy cohort, once uninterrupted and once as2+4 completed jobs.
// This proves boundary resume equivalence; it does not simulate power loss.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runtimeEvidenceIdentity, runtimeJobKey } from './balance-evidence.mjs';

if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', ['/workspace/scratch/d24462a695cd/browser-validation.lock', process.execPath,
    fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  process.exit(result.status ?? 1);
}
const arg = (name, fallback) => { const index = process.argv.indexOf(name); return index < 0 ? fallback : process.argv[index + 1]; };
const output = path.resolve(arg('--output', `docs/recovery/2026-12-07/runtime-resume-proof-${Date.now()}`));
if (fs.existsSync(output) && fs.readdirSync(output).length) throw Error('Refusing to overwrite a resume proof');
fs.mkdirSync(output, { recursive: true });
const report = { startedAt: new Date().toISOString(),
  scope: 'Actual production runtime in Chromium. Six original policy jobs at60seconds, uninterrupted versus a deliberate clean two-job boundary stop plus explicit four-job resume. Excludes only CDP allocation/memory diagnostics from outcome equality. No power-loss, host-rollback, natural-play, performance, or balance-acceptance claim.',
  driverSha256: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  stages: [], complete: false, pass: false };
const save = name => fs.writeFileSync(path.join(output, name), JSON.stringify(report, null, 2) + '\n');
save('progress.json');
const driver = fileURLToPath(new URL('./runtime-balance-validation.mjs', import.meta.url));
const baseArgs = ['--seeds', '2', '--random-search', '0', '--seconds', '60', '--workers', '1', '--pilot', '--audit-waves'];
const full = path.join(output, 'uninterrupted'), split = path.join(output, 'resumed');
function run(label, destination, extras = []) {
  report.activeStage = label; save('progress.json'); console.log(`Starting ${label}`);
  const result = spawnSync(process.execPath, [driver, ...baseArgs, '--output', destination, ...extras], {
    env: process.env, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, timeout: 300000,
  });
  fs.writeFileSync(path.join(output, `${label}.log`), (result.stdout || '') + (result.stderr || ''));
  const stage = { label, exitCode: result.status, signal: result.signal, error: result.error?.message || null,
    summary: fs.existsSync(path.join(destination, 'summary.json')) ? JSON.parse(fs.readFileSync(path.join(destination, 'summary.json'), 'utf8')) : null };
  report.stages.push(stage); save('progress.json');
  console.log(`${label}: exit${stage.exitCode}, completed${stage.summary?.completed ?? 'missing'}`);
  return stage;
}
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const records = file => fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
try {
  const uninterrupted = run('uninterrupted', full);
  const partial = run('partial-two', split, ['--stop-after', '2']);
  const prefix = fs.readFileSync(path.join(split, 'runs.ndjson'));
  const resumed = run('resume-four', split, ['--resume']);
  const fullRuns = records(path.join(full, 'runs.ndjson')), resumedRuns = records(path.join(split, 'runs.ndjson'));
  const finalBytes = fs.readFileSync(path.join(split, 'runs.ndjson'));
  const gameOnly = value => { const copy = structuredClone(value); delete copy.memory; return copy; };
  const byKey = values => Object.fromEntries(values.map(value => [runtimeJobKey(value), gameOnly(value)]).sort(([a], [b]) => a.localeCompare(b)));
  const one = byKey(fullRuns), two = byKey(resumedRuns);
  const differences = [...new Set([...Object.keys(one), ...Object.keys(two)])].filter(key => JSON.stringify(one[key]) !== JSON.stringify(two[key]));
  report.checks = {
    uninterruptedCompletesSix: uninterrupted.exitCode === 0 && uninterrupted.summary?.completed === 6 && uninterrupted.summary.acceptance.technicalPass === true,
    partialIsExplicitlyIncomplete: partial.exitCode === 1 && partial.summary?.completed === 2 && partial.summary.acceptance.technicalPass === false,
    resumedCompletesSix: resumed.exitCode === 0 && resumed.summary?.completed === 6 && resumed.summary.acceptance.technicalPass === true,
    originalPrefixUnchanged: prefix.equals(finalBytes.subarray(0, prefix.length)),
    exactlySixUniqueJobs: resumedRuns.length === 6 && new Set(resumedRuns.map(runtimeJobKey)).size === 6,
    everyGameOutcomeIdentical: differences.length === 0 && fullRuns.length === 6,
    identicalCohortIdentity: JSON.stringify(runtimeEvidenceIdentity(json(path.join(full, 'manifest.json')))) === JSON.stringify(runtimeEvidenceIdentity(json(path.join(split, 'manifest.json')))),
    waveMetricsActuallyRecorded: [...fullRuns, ...resumedRuns].every(value => Array.isArray(value.waveMetrics) && value.waveMetrics.length > 0),
    noBrowserOrAssertionFailures: report.stages.every(stage => stage.summary && !stage.summary.errors.length && !stage.summary.failures.length),
    allThreeSeedReplaysPass: report.stages.every(stage => stage.summary && fs.existsSync(path.join(stage.label === 'uninterrupted' ? full : split, `determinism-${stage.summary.attemptId}.json`)) && json(path.join(stage.label === 'uninterrupted' ? full : split, `determinism-${stage.summary.attemptId}.json`)).pass),
    coverageAndBalanceRemainUnaccepted: report.stages.every(stage => stage.summary?.acceptance.coverageComplete === false && stage.summary.acceptance.balancePass === false),
    resumedOnlyRunsFourNewJobs: resumed.summary?.resume.completedAtStart === 2 && resumed.summary.resume.completedThisAttempt === 4,
  };
  report.outcomeDifferences = differences;
  report.outcomeEqualitySha256 = differences.length ? null : crypto.createHash('sha256').update(JSON.stringify(one)).digest('hex');
  report.complete = true; report.pass = Object.values(report.checks).every(Boolean);
} catch (error) { report.error = error.stack || error.message; }
finally { report.activeStage = null; report.finishedAt = new Date().toISOString(); save('report.json');
  console.log(JSON.stringify({ output, complete: report.complete, pass: report.pass, checks: report.checks, error: report.error })); }
if (!report.pass) process.exitCode = 1;
