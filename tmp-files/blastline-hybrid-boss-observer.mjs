// Instrumented encounter presentation: exact legal accelerated setup followed
// by real rAF and the retained original policy. NOT natural full-run acceptance.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';

if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', ['/workspace/scratch/d24462a695cd/browser-validation.lock', process.execPath,
    fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at < 0 ? fallback : process.argv[at + 1]; };
const ROOT = path.resolve(process.env.BLASTLINE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const baselineDirectory = path.resolve(ROOT, arg('--baseline', 'docs/recovery/2026-12-07/opening-timer-after-40195f4'));
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const summaryBytes = fs.readFileSync(path.join(baselineDirectory, 'summary.json'));
const summary = JSON.parse(summaryBytes);
if (!summary.acceptance.technicalPass || summary.completed !== summary.expected || summary.errors.length || summary.failures.length) throw Error('A technically complete baseline cohort is required');
const runBytes = fs.readFileSync(path.join(baselineDirectory, 'runs.ndjson'));
const baselineRuns = runBytes.toString('utf8').trim().split('\n').map(JSON.parse);
const requested = ['recruit:ordnance:3', 'elite:balanced:1', 'elite:power:2'];
const identity = run => `${run.difficulty}:${run.policy}:${run.seed}`;
const jobs = requested.map(key => {
  const matches = baselineRuns.filter(run => identity(run) === key);
  if (matches.length !== 1 || matches[0].invalid.length) throw Error(`Missing/invalid/duplicate baseline ${key}`);
  return matches[0];
});
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ROOT, encoding: 'utf8' }).trim();
if (dirty) throw Error('Commit the candidate and harness before a presentation replay');
const observerFile = fileURLToPath(import.meta.url), observerBytes = fs.readFileSync(observerFile);
const observerRelative = path.relative(ROOT, observerFile).split(path.sep).join('/');
if (observerRelative.startsWith('../') || path.isAbsolute(observerRelative)
  || !execFileSync('git', ['show', `${revision}:${observerRelative}`], { cwd: ROOT }).equals(observerBytes)) throw Error('The observer must match its committed source');
const harnessNames = ['runtime-balance-validation.mjs', 'runtime-policy.mjs', 'validation-snapshot.mjs', 'balance-evidence.mjs'];
const harnessBytes = Object.fromEntries(harnessNames.map(name => [name, fs.readFileSync(path.join(ROOT, 'tools', name))]));
for (const name of harnessNames) if (digest(harnessBytes[name]) !== summary.harnessFiles[name]) throw Error(`Baseline harness changed: ${name}`);
const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(`data:text/javascript;base64,${harnessBytes['validation-snapshot.mjs'].toString('base64')}`);
const { createRuntimePolicy } = await import(`data:text/javascript;base64,${harnessBytes['runtime-policy.mjs'].toString('base64')}`);
const snapshot = captureRuntimeSnapshot(ROOT);
const tree = execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
if (!snapshotMatchesGitTree(snapshot, tree)) throw Error('Runtime does not match the committed candidate');
const changedRuntime = [...new Set([...Object.keys(snapshot.manifest), ...Object.keys(summary.sourceHashes)])]
  .filter(file => snapshot.manifest[file]?.sha256 !== summary.sourceHashes[file]);
const gameSource = snapshot.read('src/game.js').toString('utf8');
const handoffBlock = `    // QA-only handoff from synchronous setup to real animation callbacks.
    // Preserve combat and hit-stop state; discard only setup's wall-time debt.
    resumeRealtime() {
      const before = { ambientTime, simulationTime, lastTimestamp, accumulator, qaFrozen, hitStopHold, hitStopEase };
      lastTimestamp = performance.now();
      qaFrozen = false;
      return { before, after: { ambientTime, simulationTime, lastTimestamp, accumulator, qaFrozen, hitStopHold, hitStopEase } };
    },
`;
const monotonicClockBlock = `  // A queued callback can predate a newly resumed clock. Do not let that
  // zero-time callback reintroduce the setup/pause interval on the next frame.
  lastTimestamp = Math.max(lastTimestamp, timestamp);`;
if (changedRuntime.length !== 1 || changedRuntime[0] !== 'src/game.js' || gameSource.split(handoffBlock).length !== 2
  || gameSource.split(monotonicClockBlock).length !== 2
  || digest(gameSource.replace(handoffBlock, '').replace(monotonicClockBlock, '  lastTimestamp = timestamp;')) !== summary.sourceHashes['src/game.js']) throw Error('Only the exact approved QA handoff and monotonic loop clock may differ from the baseline runtime');
const driver = harnessBytes['runtime-balance-validation.mjs'].toString('utf8');
const start = driver.indexOf('function runPolicy('), end = driver.indexOf('\nfunction summaryFor(', start);
if (start < 0 || end < start || driver.indexOf('function runPolicy(', start + 1) !== -1) throw Error('Unknown original policy driver structure');
const runPolicySource = driver.slice(start, end).trim();
const output = path.resolve(ROOT, arg('--output', `docs/visual-audit/recovery-2026-12-07/hybrid-boss-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`));
if (fs.existsSync(output)) throw Error(`Refusing existing output: ${output}`);
fs.mkdirSync(output, { recursive: true });
const writeJson = (file, value) => fs.writeFileSync(path.join(output, file), JSON.stringify(value, null, 2) + '\n');
const metadata = { kind: 'Hybrid automated encounter presentation, not natural full-run or performance acceptance',
  revision, dirty, runtimeSnapshot: snapshot.sha256, sourceMatchesRevision: true,
  referenceRevision: summary.revision, referenceRuntimeSnapshot: summary.runtimeSnapshot.sha256,
  disclosedRuntimeDifference: 'Committed QA-only resumeRealtime() resets only lastTimestamp and qaFrozen. The production loop also retains Math.max(lastTimestamp,timestamp), preventing a queued stale callback from rewinding a resumed clock and admitting setup/pause time on the following frame. Removing exactly these two reviewed blocks reproduces every baseline runtime byte.',
  harnessFiles: summary.harnessFiles, policyHash: summary.policyHash, runPolicyHash: digest(runPolicySource),
  observerHash: digest(observerBytes), baselineDirectory, requested,
  referenceFiles: { 'summary.json': digest(summaryBytes), 'runs.ndjson': digest(runBytes) },
  referenceHorizonSeconds: summary.parameters.secondsLimit, referenceCensored: jobs.map(run => ({ identity: identity(run), censored: run.censored })),
  method: 'First prove complete original baseline outcomes with the same calls split into individual 60 Hz updates. Then repeat legal setup, stop at the actual first-boss transition without editing stats, preserve the remaining original decision interval, and hand off immediately to real rAF. Steering uses the original target-only policy at the first rendered callback reaching each scheduled combat-time decision; native frame grouping can change its exact update boundary and outcome. Screencast and read-only observations add overhead; these are not frame-performance samples.',
  presentationLimits: 'The exact accelerated setup retains its existing hit-stop and visual ambience clock; it does not reproduce preceding natural-frame presentation. Trusted Deploy enables production audio, but accelerated setup can affect its rate limits. The retained video is silent visual evidence and does not assess audio quality. The first captured image can follow the first native update; full-HP creation is established by the retained state, not assumed from that image.',
  qaCalls: ['freeze during accelerated setup and after presentation', 'original reset', 'advance during setup/proof only', 'getState/ambient/enemyBulletList reads', 'setSteeringTarget scripted input', 'resumeRealtime clock handoff'],
};
writeJson('manifest.json', { ...metadata, complete: false });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\//, '') || 'index.html';
  const bytes = snapshot.read(relative);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not in the immutable runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const errors = [], proofs = [], presentations = [];
let browser;

// Serialized into the page. The original policy function and strategy are
// unchanged; the complete-outcome proof detects any effect of finer calls.
function finePolicy(job, parameters, stopAtOpening) {
  const qa = globalThis.__blastlineTest, originalAdvance = qa.advance;
  const originalFactory = globalThis.__blastlinePolicyFactory;
  const stop = {}, result = {};
  globalThis.__blastlinePolicyFactory = options => {
    const strategy = originalFactory(options);
    if (stopAtOpening) globalThis.__hybridStrategy = strategy;
    return strategy;
  };
  qa.advance = function (seconds) {
    const steps = Math.min(120000, Math.max(0, Math.ceil((Number(seconds) || 0) / (1 / 60))));
    let state = qa.getState();
    for (let step = 0; step < steps && ['playing', 'boss', 'recovery'].includes(state.state); step++) {
      state = originalAdvance.call(this, 1 / 60);
      if (!result.opening && state.state === 'boss' && state.wave === 3 && state.boss && state.bossTime === 0) {
        result.opening = structuredClone(state);
        result.openingSimulationTime = qa.ambient();
        result.remainingDecisionSteps = steps - step - 1;
        if (stopAtOpening) throw stop;
      }
    }
    return state;
  };
  try {
    result.outcome = globalThis.__originalPolicy({ seed: job.seed, policySeed: job.policySeed,
      difficulty: job.difficulty, policy: job.policy, secondsLimit: parameters.secondsLimit,
      decisionSeconds: parameters.decisionSeconds, auditWaves: parameters.auditWaves });
    if (stopAtOpening) throw Error('No exact first-boss transition was reached');
  } catch (error) { if (error !== stop) throw error; }
  finally { qa.advance = originalAdvance; globalThis.__blastlinePolicyFactory = originalFactory; }
  return result;
}

async function pageFor(job) {
  const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  try {
  await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory=(${createRuntimePolicy.toString()});globalThis.__originalPolicy=(${runPolicySource});globalThis.__finePolicy=(${finePolicy.toString()});` });
  const page = await context.newPage();
  const key = identity(job);
  page.on('pageerror', error => errors.push({ identity: key, kind: 'pageerror', message: error.message }));
  page.on('console', message => { if (message.type() === 'error') errors.push({ identity: key, kind: 'console', message: message.text() }); });
  page.on('requestfailed', request => errors.push({ identity: key, kind: 'requestfailed', url: request.url(), message: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) errors.push({ identity: key, kind: 'http', status: response.status(), url: response.url() }); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.locator('#playBtn').click(); // trusted gesture enables the actual audio context
  return { context, page };
  } catch (error) { await context.close(); throw error; }
}

async function recordFrames(cdp, directory) {
  const frames = [], acknowledgements = [], recordingErrors = [];
  let stopped = false;
  const handler = event => {
    try {
      const file = `frame-${String(frames.length).padStart(5, '0')}.jpg`, bytes = Buffer.from(event.data, 'base64');
      fs.writeFileSync(path.join(directory, file), bytes);
      frames.push({ file, timestamp: event.metadata.timestamp, receivedAt: Date.now(), bytes: bytes.length, sha256: digest(bytes) });
    } catch (error) { recordingErrors.push(error.message); }
    acknowledgements.push(cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(error => recordingErrors.push(error.message)));
  };
  cdp.on('Page.screencastFrame', handler);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 78, maxWidth: 1365, maxHeight: 768, everyNthFrame: 2 });
  const close = async () => {
    if (stopped) return;
    stopped = true;
    try { await cdp.send('Page.stopScreencast'); }
    finally { cdp.off('Page.screencastFrame', handler); }
    await Promise.all(acknowledgements);
  };
  return { abort: async () => {
    try { await close(); }
    finally { fs.writeFileSync(path.join(directory, 'frames-incomplete.json'), JSON.stringify({ complete: false, allFrames: frames, errors: recordingErrors }, null, 2) + '\n'); }
  }, finish: async nativeStartedAt => {
    await close();
    if (recordingErrors.length) throw Error(`Screencast collection failed: ${recordingErrors.join('; ')}`);
    if (frames.some(frame => !Number.isFinite(frame.timestamp) || Math.abs(frame.receivedAt - frame.timestamp * 1000) > 60000)) throw Error('Unverified screencast timestamp base');
    const nativeFrames = frames.filter(frame => frame.timestamp * 1000 >= nativeStartedAt);
    if (nativeFrames.length < 2) throw Error('Insufficient native encounter frames');
    if (nativeFrames.some((frame, i) => i && frame.timestamp <= nativeFrames[i - 1].timestamp)) throw Error('Screencast timestamps are not strictly ordered');
    fs.writeFileSync(path.join(directory, 'frames.json'), JSON.stringify({ nativeStartedAt, allFrames: frames, nativeFrames }, null, 2) + '\n');
    const lines = nativeFrames.flatMap((frame, i) => [`file '${frame.file}'`, 'option framerate 1000', `duration ${((nativeFrames[i + 1]?.timestamp ?? frame.timestamp + .1) - frame.timestamp).toFixed(9)}`]);
    lines.push(`file '${nativeFrames.at(-1).file}'`, 'option framerate 1000');
    fs.writeFileSync(path.join(directory, 'frames.txt'), lines.join('\n') + '\n');
    const encoding = await new Promise(resolve => {
      const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(directory, 'frames.txt'), '-fps_mode', 'vfr', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(directory, 'encounter.mp4')], { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = ''; child.stderr.on('data', bytes => { stderr += bytes; });
      child.on('error', error => resolve({ exit: null, error: error.message }));
      child.on('close', exit => resolve({ exit, error: stderr || null }));
    });
    if (encoding.exit !== 0) throw Error(`Motion encoding failed: ${encoding.error}`);
    return { frames: nativeFrames.length, seconds: nativeFrames.at(-1).timestamp - nativeFrames[0].timestamp,
      video: 'encounter.mp4', timing: 'Observed screencast intervals are encoded on a millisecond input timebase; the final frame holds 0.1 s. Original timestamps and JPEG frames remain available.' };
  } };
}

try {
  const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE) : 'playwright');
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  for (const job of jobs) {
    const { context, page } = await pageFor(job);
    try {
      const observed = await page.evaluate(({ job, parameters }) => globalThis.__finePolicy(job, parameters, false), { job, parameters: summary.parameters });
      const expected = { ...job }; delete expected.memory; delete expected.section;
      const exact = JSON.stringify(observed.outcome) === JSON.stringify(expected);
      const differences = [...new Set([...Object.keys(expected), ...Object.keys(observed.outcome)])].filter(key => JSON.stringify(expected[key]) !== JSON.stringify(observed.outcome[key]));
      if (!observed.opening) throw Error(`No first-boss creation state was captured for ${identity(job)}`);
      proofs.push({ identity: identity(job), exact, differences, outcome: observed.outcome,
        opening: observed.opening, openingSimulationTime: observed.openingSimulationTime,
        remainingDecisionSteps: observed.remainingDecisionSteps });
      writeJson('preservation-proof.json', { complete: false, pass: false, proofs });
      if (!exact) throw Error(`Fine-step preservation failed for ${identity(job)}: ${differences.join(',')}`);
    } finally { await context.close(); }
  }
  for (const job of jobs) {
    const { context, page } = await pageFor(job);
    const folder = identity(job).replaceAll(':', '-'), directory = path.join(output, folder);
    fs.mkdirSync(directory);
    let recording, cdp;
    try {
      cdp = await context.newCDPSession(page);
      recording = await recordFrames(cdp, directory);
      const referenceOpening = proofs.find(proof => proof.identity === identity(job));
      const setup = await page.evaluate(({ job, parameters, reference }) => {
        const prepared = globalThis.__finePolicy(job, parameters, true);
        const qa = globalThis.__blastlineTest;
        if (typeof qa.resumeRealtime !== 'function') throw Error('Missing approved clock handoff');
        if (!prepared.opening.boss || prepared.opening.boss.hp !== prepared.opening.boss.maxHp || prepared.opening.boss.phase !== 1) throw Error('The opening must retain actual full HP and phase one');
        const combat = value => { const copy = { ...value }; delete copy.pool; return copy; };
        if (JSON.stringify(combat(prepared.opening)) !== JSON.stringify(combat(reference.opening))
          || prepared.openingSimulationTime !== reference.openingSimulationTime
          || prepared.remainingDecisionSteps !== reference.remainingDecisionSteps) throw Error('The native setup differs from the independently preserved exact opening');
        const beforeState = JSON.stringify(qa.getState());
        const nativeStartedAt = Date.now(), nativePerformanceStart = performance.now();
        const handoff = qa.resumeRealtime();
        if (JSON.stringify(qa.getState()) !== beforeState) throw Error('Clock handoff changed exposed combat state');
        for (const key of ['ambientTime', 'simulationTime', 'accumulator', 'hitStopHold', 'hitStopEase']) if (handoff.before[key] !== handoff.after[key]) throw Error(`Clock handoff changed ${key}`);
        let nextDecision = prepared.openingSimulationTime + prepared.remainingDecisionSteps / 60, nextSample = 0;
        const record = globalThis.__hybridEncounter = { complete: false, prepared, handoff, nativeStartedAt, nativePerformanceStart,
          setupMatchesPreservedOpening: true,
          setupComparisonExclusion: 'Only allocation-pool counters are excluded from the repeated-setup comparison; the trusted Deploy preface can allocate different reusable objects before reset. Every exposed combat field, simulation time and remaining decision interval must match exactly.',
          samples: [], decisions: [], invalid: [] };
        // A completed accelerated decision interval makes the next input due
        // now, before the first native update; retain that original ordering.
        if (prepared.remainingDecisionSteps === 0) {
          const state = qa.getState(), target = globalThis.__hybridStrategy.steeringTarget(state, qa.enemyBulletList());
          qa.setSteeringTarget(target);
          record.decisions.push({ at: qa.ambient(), scheduledAt: nextDecision, target });
          nextDecision += parameters.decisionSeconds;
        }
        const observe = now => {
          const receivedAt = performance.now(), at = qa.ambient(), clock = qa.clockAudit();
          const elapsedBudget = Math.max(0, (clock.lastTimestamp - handoff.after.lastTimestamp) / 1000) + handoff.after.accumulator;
          if (clock.lastTimestamp < handoff.after.lastTimestamp && !record.invalid.some(item => item.reason === 'rewound-clock')) {
            record.invalid.push({ reason: 'rewound-clock', clock, rafTimestamp: now, receivedAt });
          }
          if (at - prepared.openingSimulationTime > elapsedBudget + 1e-7 && !record.invalid.some(item => item.reason === 'setup-debt')) {
            record.invalid.push({ reason: 'setup-debt', combatElapsed: at - prepared.openingSimulationTime, elapsedBudget, clock, rafTimestamp: now, receivedAt });
          }
          let state;
          if (at + 1e-9 >= nextDecision) {
            state = qa.getState();
            if (['playing', 'boss', 'recovery'].includes(state.state)) {
              const target = globalThis.__hybridStrategy.steeringTarget(state, qa.enemyBulletList());
              qa.setSteeringTarget(target);
              record.decisions.push({ at, scheduledAt: nextDecision, target });
              do { nextDecision += parameters.decisionSeconds; } while (nextDecision <= at + 1e-9);
            }
          }
          if (receivedAt >= nextSample || state?.state === 'armory' || state?.state === 'game-over') {
            state ||= qa.getState(); nextSample = receivedAt + 50;
            record.samples.push({ wallSeconds: (receivedAt - nativePerformanceStart) / 1000,
              rafWallSeconds: (now - nativePerformanceStart) / 1000, rafTimestamp: now, receivedAt, clock, simulationTime: at,
              state: state.state, bossTime: state.bossTime, troops: state.troops, plates: state.plates,
              playerX: state.playerX, targetX: state.targetX, frenzyTimer: state.frenzyTimer,
              boss: state.boss ? { ...state.boss } : null, warnings: state.telegraphs,
              shots: qa.enemyBulletList(), bossHistory: state.bossHistory });
            const first = state.bossHistory.find(boss => boss.wave === 3);
            if (state.state === 'game-over' || (first?.outcome === 'defeated' && state.state === 'armory')) {
              record.complete = true; record.final = structuredClone(state); record.nativeEndedAt = Date.now();
              qa.freeze(true); return;
            }
          }
          requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
        return { nativeStartedAt, openingSimulationTime: prepared.openingSimulationTime, remainingDecisionSteps: prepared.remainingDecisionSteps, handoff };
      }, { job, parameters: summary.parameters, reference: { opening: referenceOpening.opening,
        openingSimulationTime: referenceOpening.openingSimulationTime, remainingDecisionSteps: referenceOpening.remainingDecisionSteps } });
      await page.waitForFunction(() => globalThis.__hybridEncounter?.complete, undefined, { timeout: 60000 });
      const observed = await page.evaluate(() => globalThis.__hybridEncounter);
      const motion = await recording.finish(setup.nativeStartedAt); recording = null;
      await page.screenshot({ path: path.join(directory, 'finished.png') });
      const raw = Buffer.from(JSON.stringify(observed) + '\n'), compressed = zlib.gzipSync(raw);
      if (!zlib.gunzipSync(compressed).equals(raw)) throw Error('Trace compression was not lossless');
      fs.writeFileSync(path.join(directory, 'observed.json.gz'), compressed);
      presentations.push({ identity: identity(job), folder, setup, motion, observedSha256: digest(raw), observedBytes: raw.length,
        firstBoss: observed.final.bossHistory.find(boss => boss.wave === 3), finalState: observed.final.state, invalid: observed.invalid });
      writeJson('report.json', { ...metadata, complete: false, pass: false, stage: 'running', proofs: proofs.map(({ outcome, ...rest }) => rest), presentations, errors });
      console.log(`${identity(job)}: native encounter recorded; ${motion.frames} actual frames`);
    } finally {
      if (recording) await recording.abort().catch(error => errors.push({ identity: identity(job), kind: 'stop-recording', message: error.message }));
      await cdp?.detach().catch(error => errors.push({ identity: identity(job), kind: 'cdp-detach', message: error.message }));
      await context.close();
    }
  }
} catch (error) { errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  try { await browser?.close(); } catch (error) { errors.push({ kind: 'browser-close', message: error.message }); }
  await new Promise(resolve => server.close(error => {
    if (error) errors.push({ kind: 'server-close', message: error.message });
    resolve();
  }));
  const unchangedHarness = harnessNames.every(name => digest(fs.readFileSync(path.join(ROOT, 'tools', name))) === summary.harnessFiles[name])
    && digest(fs.readFileSync(observerFile)) === metadata.observerHash;
  const unchangedSource = snapshot.changedFiles().length === 0;
  const pass = proofs.length === jobs.length && proofs.every(proof => proof.exact) && presentations.length === jobs.length
    && presentations.every(presentation => presentation.invalid.length === 0) && errors.length === 0 && unchangedSource && unchangedHarness;
  const complete = presentations.length === jobs.length, endedAt = new Date().toISOString();
  writeJson('manifest.json', { ...metadata, complete, pass, endedAt, unchangedSource, unchangedHarness });
  writeJson('preservation-proof.json', { complete: proofs.length === jobs.length, pass: proofs.length === jobs.length && proofs.every(proof => proof.exact) && errors.length === 0, proofs });
  writeJson('report.json', { ...metadata, complete, endedAt, stage: 'closed', pass, unchangedSource, unchangedHarness, proofs: proofs.map(({ outcome, ...rest }) => rest), presentations, errors, requiresVisualReview: true });
  process.exitCode = pass ? 0 : 1;
  console.log(JSON.stringify({ output, completed: presentations.length, pass, errors }, null, 2));
}
