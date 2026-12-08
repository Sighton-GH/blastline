// Strict evidence identity and append-only cohort ledgers. No acceptance rules
// live here: resumed observations feed the unchanged runtime balance gates.
import fs from 'node:fs';
import path from 'node:path';

export const EVIDENCE_SCHEMA = 2;
const LEDGERS = ['runs', 'errors', 'failures', 'attempts'];
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export function runtimeJobKey(job) {
  return JSON.stringify([job.section, job.difficulty, job.seed, job.policy, job.policySeed ?? job.seed]);
}

// Completed outcomes are authoritative even if a process stopped before its
// separate diagnostic append. No restart may turn a retained invalid run green.
export function runtimeTechnicalPass({ runs, expected, failures, errors, deterministic, sourceMatchesRevision }) {
  return runs.length === expected && failures.length === 0 && errors.length === 0 &&
    runs.every(run => Array.isArray(run.invalid) && run.invalid.length === 0) &&
    deterministic === true && sourceMatchesRevision === true;
}

export function runtimeEvidenceIdentity(manifest) {
  const { startPaused, stopAfter, ...parameters } = manifest.parameters;
  return { schemaVersion: manifest.schemaVersion, revision: manifest.revision,
    sourceHashes: manifest.sourceHashes, snapshotSha256: manifest.runtimeSnapshot?.sha256,
    sourceMatchesRevision: manifest.runtimeSnapshot?.sourceMatchesRevision,
    harnessBundleHash: manifest.harnessBundleHash, harnessFiles: manifest.harnessFiles,
    policyHash: manifest.policyHash, parameters, expected: manifest.expected };
}

export function appendEvidence(output, name, value) {
  if (!LEDGERS.includes(name)) throw Error(`Unknown evidence ledger: ${name}`);
  const descriptor = fs.openSync(path.join(output, `${name}.ndjson`), 'a');
  try { fs.writeSync(descriptor, JSON.stringify(value) + '\n'); fs.fsyncSync(descriptor); }
  finally { fs.closeSync(descriptor); }
}

function readLedger(output, name) {
  const file = path.join(output, `${name}.ndjson`);
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) throw Error(`Missing regular evidence ledger: ${name}`);
  const text = fs.readFileSync(file, 'utf8');
  if (text && !text.endsWith('\n')) throw Error(`Truncated evidence ledger: ${name}`);
  if (!text) return [];
  return text.slice(0, -1).split('\n').map((line, index) => {
    let record;
    try { record = JSON.parse(line); } catch { throw Error(`Malformed ${name} record ${index + 1}`); }
    if (!record || typeof record !== 'object' || Array.isArray(record)) throw Error(`Invalid ${name} record ${index + 1}`);
    return record;
  });
}

export function openRuntimeEvidence({ output, manifest, jobs, resume = false }) {
  if (manifest.schemaVersion !== EVIDENCE_SCHEMA || manifest.runtimeSnapshot?.sourceMatchesRevision !== true) {
    throw Error('Runtime evidence requires schema2 and an exact committed runtime/assets snapshot');
  }
  const identity = runtimeEvidenceIdentity(manifest);
  if (![identity.revision, identity.snapshotSha256, identity.harnessBundleHash, identity.policyHash].every(value => typeof value === 'string' && value.length) ||
      ![identity.sourceHashes, identity.harnessFiles].every(value => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length && Object.values(value).every(hash => typeof hash === 'string' && hash.length))) {
    throw Error('Missing source or harness identity');
  }
  const expectedKeys = new Set(jobs.map(runtimeJobKey));
  if (expectedKeys.size !== jobs.length || manifest.expected !== jobs.length) throw Error('Duplicate or inconsistent expected cohort jobs');
  const exists = fs.existsSync(output);
  if (!resume) {
    if (exists && (!fs.lstatSync(output).isDirectory() || fs.readdirSync(output).length)) throw Error('Evidence exists: explicit --resume is required; no files were changed');
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    for (const name of LEDGERS) fs.writeFileSync(path.join(output, `${name}.ndjson`), '', { flag: 'wx' });
    return { runs: [], errors: [], failures: [], attempts: [], interruptedAttempts: [], pendingJobs: [...jobs], previousManifest: manifest };
  }
  if (!exists || !fs.lstatSync(output).isDirectory()) throw Error('Cannot resume missing evidence');
  const manifestPath = path.join(output, 'manifest.json');
  if (!fs.existsSync(manifestPath) || !fs.lstatSync(manifestPath).isFile()) throw Error('Missing regular evidence manifest');
  let previous;
  try { previous = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { throw Error('Malformed evidence manifest'); }
  if (previous.schemaVersion !== EVIDENCE_SCHEMA || !equal(runtimeEvidenceIdentity(previous), runtimeEvidenceIdentity(manifest))) {
    throw Error('Resume identity mismatch: source/assets, harness, policy, parameters, or schema changed; no files were changed');
  }
  // Validate all existing material before permitting any append or summary write.
  const ledgers = Object.fromEntries(LEDGERS.map(name => [name, readLedger(output, name)]));
  const completed = new Set();
  for (const run of ledgers.runs) {
    const key = runtimeJobKey(run);
    if (!expectedKeys.has(key)) throw Error('Foreign completed job in evidence');
    if (completed.has(key)) throw Error('Duplicate completed job in evidence');
    if (!Number.isFinite(run.seconds) || run.seconds < 0 || typeof run.state !== 'string' || typeof run.censored !== 'boolean' || !Array.isArray(run.invalid)) throw Error('Malformed completed outcome in evidence');
    completed.add(key);
  }
  const began = new Set(), ended = new Set();
  for (const attempt of ledgers.attempts) {
    if (typeof attempt.attemptId !== 'string' || !attempt.attemptId || !['begin', 'end'].includes(attempt.event)) throw Error('Malformed attempt ledger');
    if (attempt.event === 'begin') {
      if (began.has(attempt.attemptId)) throw Error('Duplicate attempt begin record');
      began.add(attempt.attemptId);
    } else {
      if (!began.has(attempt.attemptId) || ended.has(attempt.attemptId)) throw Error('Unpaired or duplicate attempt end record');
      ended.add(attempt.attemptId);
    }
  }
  return { ...ledgers, interruptedAttempts: [...began].filter(id => !ended.has(id)),
    pendingJobs: jobs.filter(job => !completed.has(runtimeJobKey(job))), previousManifest: previous };
}
