// Deterministic policy evaluation of the ACTUAL game update() in Chromium.
// Accelerated simulation only: this is not natural play or a rendering benchmark.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRuntimePolicy } from './runtime-policy.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { EVIDENCE_SCHEMA, appendEvidence, openRuntimeEvidence, runtimeTechnicalPass } from './balance-evidence.mjs';

if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', ['/workspace/scratch/d24462a695cd/browser-validation.lock', process.execPath,
    fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  process.exit(result.status ?? 1);
}
const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href : 'playwright');

const ROOT = path.resolve(process.env.BLASTLINE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };
const seedCount = Math.max(1, Math.floor(Number(arg('--seeds', '100'))));
const seedStart = Math.max(1, Math.floor(Number(arg('--seed-start', '1'))));
const searchCount = Math.max(0, Math.floor(Number(arg('--random-search', '200'))));
const secondsLimit = Math.max(30, Number(arg('--seconds', '900')));
const workers = Math.max(1, Math.min(3, Math.floor(Number(arg('--workers', '2')))));
const decisionSeconds = Math.max(.1, Math.min(1, Number(arg('--decision-seconds', '.5'))));
const pilot = process.argv.includes('--pilot');
const startPaused = process.argv.includes('--start-paused');
const resume = process.argv.includes('--resume');
const auditWaves = process.argv.includes('--audit-waves');
const stopAfter = process.argv.includes('--stop-after') ? Math.max(0, Math.floor(Number(arg('--stop-after')))) : Infinity;
if (![seedCount, seedStart, searchCount, secondsLimit, workers, decisionSeconds].every(Number.isFinite) || Number.isNaN(stopAfter)) throw Error('Invalid numeric scenario parameter');
const difficulties = arg('--difficulties', 'recruit,veteran,elite').split(',');
const standardPolicies = ['balanced', 'power', 'ordnance', 'spread', 'critPierce', 'defense', 'elemental', 'economy', 'random', 'weak'];
const policies = arg('--policies', standardPolicies.join(',')).split(',');
const crossPolicies = process.argv.includes('--cross-policies');
if (policies.some(policy => ![...standardPolicies, 'elementalCounter', 'elementalPrepared'].includes(policy))) throw new Error('Unknown runtime policy');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ROOT, encoding: 'utf8' }).trim();
// Snapshot all executable files AND image assets before opening pages so
// concurrent work cannot mix versions. Game bytes remain unmodified.
const runtimeSnapshot = captureRuntimeSnapshot(ROOT);
const hashes = Object.fromEntries(Object.entries(runtimeSnapshot.manifest).map(([file, data]) => [file, data.sha256]));
const gitTree = execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
const sourceMatchesRevision = snapshotMatchesGitTree(runtimeSnapshot, gitTree);
const snapshotMetadata = { capturedAt: runtimeSnapshot.capturedAt, sha256: runtimeSnapshot.sha256, bytes: runtimeSnapshot.bytes, sourceMatchesRevision };
const harnessHash = crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');
const policyHash = crypto.createHash('sha256').update(fs.readFileSync(new URL('./runtime-policy.mjs', import.meta.url))).digest('hex');
const harnessFiles = Object.fromEntries(['runtime-balance-validation.mjs', 'runtime-policy.mjs', 'validation-snapshot.mjs', 'balance-evidence.mjs'].map(file =>
  [file, crypto.createHash('sha256').update(fs.readFileSync(new URL(file, import.meta.url))).digest('hex')]));
const harnessBundleHash = crypto.createHash('sha256').update(JSON.stringify(harnessFiles)).digest('hex');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(arg('--output', path.join(ROOT, 'docs', 'recovery', '2026-12-07', `runtime-balance-${stamp}-${revision.slice(0, 12)}`)));
const jobs = Array.from({ length: seedCount }, (_, i) => difficulties.flatMap(difficulty =>
  (crossPolicies ? policies : [policies[i % policies.length]]).map(policy => ({ seed: seedStart + i, difficulty, policy, section: 'difficulty-matrix' })))).flat();
// Preserve the original twenty orders sharing each of ten environment seeds.
const searchOrders = 20, searchSeeds = Math.ceil(searchCount / searchOrders);
for (let i = 0; i < searchCount; i += 1) jobs.push({ seed: 10001 + Math.floor(i / searchOrders), policySeed: 20001 + i % searchOrders, difficulty: 'veteran', policy: 'random', section: 'random-policy-search' });
const began = Date.now();
const parameters = { seedCount, seedStart, searchCount, searchOrders, searchSeeds, secondsLimit, workers, decisionSeconds, pilot, startPaused, stopAfter: Number.isFinite(stopAfter) ? stopAfter : null, auditWaves, difficulties, policies, crossPolicies };
const hardware = { cpus: os.cpus().length, memory: os.totalmem(), platform: process.platform };
const controlFile = path.join(output, 'control.json'), statusFile = path.join(output, 'status.json');
const manifest = { schemaVersion: EVIDENCE_SCHEMA, revision, dirty, sourceHashes: hashes, runtimeSnapshot: snapshotMetadata,
  harnessHash, harnessBundleHash, harnessFiles, policyHash, hardware, parameters, expected: jobs.length, controlFile, statusFile };
const evidence = openRuntimeEvidence({ output, manifest, jobs, resume });
const { runs, errors, failures, pendingJobs } = evidence;
const completedAtStart = runs.length, attemptId = crypto.randomUUID();
const recordError = value => { errors.push(value); appendEvidence(output, 'errors', { attemptId, ...value }); };
const recordFailure = value => { failures.push(value); appendEvidence(output, 'failures', { attemptId, ...value }); };
appendEvidence(output, 'attempts', { event: 'begin', attemptId, startedAt: new Date().toISOString(), resume, completedAtStart,
  pendingAtStart: pendingJobs.length, interruptedPriorAttempts: evidence.interruptedAttempts, startPaused, stopAfter: parameters.stopAfter });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const target = path.resolve(ROOT, `.${pathname === '/' ? '/index.html' : pathname}`);
  if (!target.startsWith(`${ROOT}${path.sep}`)) return response.writeHead(403).end();
  const relative = path.relative(ROOT, target);
  const snapshot = runtimeSnapshot.read(relative);
  if (snapshot) return response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(snapshot);
  if (runtimeSnapshot.owns(relative)) return response.writeHead(404).end();
  fs.readFile(target, (error, data) => { if (error) response.writeHead(404).end(); else response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data); });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const executablePath = process.env.BLASTLINE_CHROMIUM_PATH;
let browser;
let deterministic = null;
fs.writeFileSync(controlFile, JSON.stringify({ paused: startPaused }) + '\n');
const workerStates = {};
const status = (worker, state, job = null) => {
  workerStates[worker] = { state, job };
  fs.writeFileSync(statusFile, JSON.stringify({ completed: runs.length, expected: jobs.length, workers: workerStates, updated: new Date().toISOString() }, null, 2) + '\n');
};
const awaitWindow = async (worker, page) => {
  let paused = false;
  let cdp;
  while (JSON.parse(fs.readFileSync(controlFile, 'utf8')).paused === true) {
    if (!paused) {
      cdp = await page.context().newCDPSession(page);
      await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
      status(worker, 'paused'); paused = true;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (cdp) { await cdp.send('Page.setWebLifecycleState', { state: 'active' }); await cdp.detach(); }
};

// This function is serialized into the page. It uses only live movement targets,
// legal displayed purchases/rewards and fixed-step updates; no stat/wave setters.
function runPolicy({ seed, policySeed = seed, difficulty, policy, secondsLimit, decisionSeconds, auditWaves = null }) {
  const qa = globalThis.__blastlineTest;
  if (typeof qa.setSteeringTarget !== 'function') throw new Error('Missing target-only steering QA hook');
  qa.freeze(true);
  if (auditWaves !== null) {
    if (auditWaves && typeof qa.auditWaves !== 'function') throw Error('Missing wave observation API');
    qa.auditWaves?.(auditWaves);
  }
  let state = qa.reset(seed, difficulty);
  qa.freeze(true);
  const strategy = globalThis.__blastlinePolicyFactory({ policy, policySeed });
  const priorities = strategy.priorities;
  const samples = [], purchases = [], gateChoices = [], invalid = [];
  const waveMetrics = new Map();
  const observeWave = () => { if (auditWaves) { const value = qa.waveMetrics(); if (value) waveMetrics.set(value.wave, value); } };
  let tick = 0, recoveries = 0, lastState = state.state, lastWave = 0, emptyArmories = 0;
  const budget = Math.ceil(secondsLimit / decisionSeconds) + 500;
  const starting = { troops: state.troops, power: state.power, armor: state.armor, points: state.skillPoints, lives: state.lives };
  const choose = (cards, free) => {
    const id = strategy.chooseUpgrade(cards.map(card => card.dataset.upgrade), state, free);
    return cards.find(card => card.dataset.upgrade === id) || null;
  };
  const steer = () => {
    const target = strategy.steeringTarget(state, qa.enemyBulletList());
    qa.setSteeringTarget(target);
    const lane = [-.58, 0, .58].indexOf(target);
    if (state.gates.some(g => !g.hit && g.y > .7) && gateChoices.at(-1)?.pair !== state.gates[0]?.pairId) gateChoices.push({ pair: state.gates[0].pairId, wave: state.wave, lane });
  };
  while (qa.ambient() < secondsLimit && tick < budget) {
    observeWave();
    tick += 1;
    if (state.state === 'game-over') break;
    if (state.wave !== lastWave) { samples.push({ seconds: +qa.ambient().toFixed(2), wave: state.wave, troops: state.troops, points: state.skillPoints, power: state.power, armor: state.armor, upgrades: state.upgradeTiers }); lastWave = state.wave; }
    if (state.state === 'armory') {
      for (let pick = 0; pick < 4; pick += 1) {
        state = qa.getState();
        const cards = [...document.querySelectorAll('#rewardCards .reward-card:not([disabled])')];
        const free = document.querySelector('#rewardCards .synergy')?.textContent === 'FREE UPGRADE';
        const card = choose(cards, free);
        if (!card) break;
        const prior = state.skillPoints;
        const id = card.dataset.upgrade;
        card.click();
        state = qa.getState();
        purchases.push({ wave: state.wave, id, free, cost: prior - state.skillPoints, tier: state.upgradeTiers[id] || 0 });
      }
      const button = document.querySelector('#rewardFooter .armory-continue');
      if (!button || button.disabled) { invalid.push({ reason: 'armory cannot continue', state: state.state, wave: state.wave }); break; }
      button.click();
      const next = qa.getState();
      if (next.state === 'armory') { if (++emptyArmories > 2) { invalid.push({ reason: 'armory transition stuck', wave: state.wave }); break; } } else emptyArmories = 0;
      state = next;
      continue;
    }
    if (!['playing', 'boss', 'recovery'].includes(state.state)) { invalid.push({ reason: 'unexpected state', state: state.state }); break; }
    steer();
    state = qa.advance(decisionSeconds);
    if (state.state === 'recovery' && lastState !== 'recovery') recoveries += 1;
    lastState = state.state;
    for (const key of ['troops', 'skillPoints', 'score', 'power', 'fireRate', 'armor', 'playerX']) if (!Number.isFinite(state[key])) invalid.push({ reason: 'nonfinite value', key, value: String(state[key]) });
    if (invalid.length) break;
  }
  observeWave();
  return {
    seed, policySeed, difficulty, policy, priorities, starting, seconds: +qa.ambient().toFixed(3), state: state.state, censored: state.state !== 'game-over', wave: state.wave,
    kills: state.kills, score: state.score, points: state.skillPoints, troops: state.troops, lives: state.lives, recoveries,
    volleyDrops: state.volleyDrops, boatsDeliveredTroops: state.boatsDeliveredTroops, onScreenKills: state.killViz?.onScreen || 0,
    recordedKills: state.killViz?.kills || 0, meanVisibleLife: state.killViz?.kills ? state.killViz.visibleSum / state.killViz.kills : 0,
    bossHistory: state.bossHistory || [], firing: qa.projectileAudit?.().logical || null,
    purchases, gateChoices, samples, invalid, waveMetrics: auditWaves ? [...waveMetrics.values()] : null,
  };
}

function summaryFor(list) {
  if (!list.length) return null;
  return { runs: list.length, medianSeconds: medianOf(list.map(r => r.seconds)), medianWave: medianOf(list.map(r => r.wave)), minSeconds: Math.min(...list.map(r => r.seconds)), maxSeconds: Math.max(...list.map(r => r.seconds)), censored: list.filter(r => r.censored).length, invalid: list.filter(r => r.invalid.length).length, meanRecoveries: list.reduce((s, r) => s + r.recoveries, 0) / list.length };
}

function medianOf(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
try {
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async (_, worker) => {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory = (${createRuntimePolicy.toString()});` });
    const page = await context.newPage();
    const diagnostics = await context.newCDPSession(page);
    await diagnostics.send('Performance.enable');
    let crashed = false;
    page.on('pageerror', error => recordError({ worker, message: error.message }));
    page.on('requestfailed', request => recordError({ worker, kind: 'network', url: request.url(), message: request.failure()?.errorText }));
    page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) recordError({ worker, kind: 'http', url: response.url(), status: response.status() }); });
    page.on('crash', () => { crashed = true; recordError({ worker, message: 'Chromium page crashed', completed: runs.length, availableHostMemory: os.freemem() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.evaluate(() => { __blastlineTest.freeze(true); });
    if (worker === 0) {
      status(worker, 'determinism');
      const check = { seed: 314159, difficulty: 'veteran', policy: 'balanced', secondsLimit: 90, decisionSeconds, auditWaves };
      const first = await page.evaluate(runPolicy, check);
      await page.evaluate(runPolicy, { ...check, seed: 271828 });
      const repeated = await page.evaluate(runPolicy, check);
      deterministic = JSON.stringify(first) === JSON.stringify(repeated);
      const replay = JSON.stringify({ attemptId, first, repeated, pass: deterministic }, null, 2) + '\n';
      fs.writeFileSync(path.join(output, `determinism-${attemptId}.json`), replay);
      fs.writeFileSync(path.join(output, 'determinism.json'), replay);
      if (!deterministic) recordFailure({ reason: 'same seed changed after a different pooled run' });
    }
    while (next < pendingJobs.length && next < stopAfter) {
      await awaitWindow(worker, page);
      if (next >= pendingJobs.length || next >= stopAfter) break;
      const job = pendingJobs[next++];
      status(worker, 'running', job);
      try {
        const run = await page.evaluate(runPolicy, { ...job, secondsLimit, decisionSeconds, auditWaves });
        run.section = job.section;
        const [metrics, dom] = await Promise.all([diagnostics.send('Performance.getMetrics'), diagnostics.send('Memory.getDOMCounters')]);
        const wanted = new Set(['JSHeapUsedSize', 'JSHeapTotalSize', 'Documents', 'Nodes', 'JSEventListeners', 'Frames']);
        run.memory = { ...Object.fromEntries(metrics.metrics.filter(metric => wanted.has(metric.name)).map(metric => [metric.name, metric.value])), ...dom, availableHostMemory: os.freemem() };
        if (run.invalid.length) recordFailure({ ...job, invalid: run.invalid });
        appendEvidence(output, 'runs', run);
        runs.push(run);
        if (runs.length % 5 === 0 || runs.length === jobs.length) console.log(`${runs.length}/${jobs.length} policies: latest ${run.difficulty}/${run.policy} seed ${run.seed}, wave ${run.wave}, ${run.seconds}s, ${run.state}`);
      } catch (error) {
        recordFailure({ ...job, error: error.message });
        // A dead page cannot execute any later job. Stop this worker instead of
        // labelling queued, unexecuted runs as if they each reproduced a crash.
        if (crashed || page.isClosed()) { status(worker, 'crashed', job); break; }
      }
    }
    if (!crashed) status(worker, next < pendingJobs.length ? 'stopped-at-boundary' : 'complete');
    await context.close();
  }));
} catch (error) { recordFailure({ setup: error.stack || error.message }); }
finally {
  try { await browser?.close(); } catch (error) { recordFailure({ close: error.message }); }
  const matrix = Object.fromEntries(difficulties.map(d => [d, { overall: summaryFor(runs.filter(r => r.section === 'difficulty-matrix' && r.difficulty === d && r.policy !== 'weak')), policies: Object.fromEntries(policies.map(p => [p, summaryFor(runs.filter(r => r.section === 'difficulty-matrix' && r.difficulty === d && r.policy === p))])) }]));
  const focused = policies.filter(p => p !== 'weak' && p !== 'random').map(p => matrix.veteran?.policies[p]).filter(Boolean);
  const focusMedian = medianOf(focused.map(x => x.medianSeconds)) || 0;
  const firstBosses = runs.filter(r => r.section === 'difficulty-matrix' && r.difficulty === 'veteran' && r.policy !== 'weak')
    .flatMap(r => (r.bossHistory || []).filter(b => b.wave === 3 && b.outcome === 'defeated').map(b => ({ seed: r.seed, policy: r.policy, ...b })));
  const openingBoss = { fights: firstBosses.length, medianSeconds: medianOf(firstBosses.map(b => b.duration)),
    minimumShots: firstBosses.length ? Math.min(...firstBosses.map(b => b.shots)) : null,
    medianEffectiveDps: medianOf(firstBosses.map(b => b.damageApplied / b.duration)),
    fightsWithoutShots: firstBosses.filter(b => b.shots === 0).length, records: firstBosses };
  const searchRuns = runs.filter(r => r.section === 'random-policy-search');
  const searchBySeed = new Map();
  for (const run of searchRuns) { if (!searchBySeed.has(run.seed)) searchBySeed.set(run.seed, []); searchBySeed.get(run.seed).push(run); }
  const searchWins = new Map();
  let matchedSeeds = 0;
  for (const cohort of searchBySeed.values()) {
    if (cohort.length !== searchOrders) continue;
    matchedSeeds += 1;
    const longest = Math.max(...cohort.map(r => r.seconds));
    const winners = cohort.filter(r => Math.abs(r.seconds - longest) < .001);
    for (const run of winners) searchWins.set(run.policySeed, (searchWins.get(run.policySeed) || 0) + 1 / winners.length);
  }
  const dominantSearch = {
    matchedSeeds,
    orders: Array.from({ length: searchOrders }, (_, i) => {
      const policySeed = 20001 + i, orderRuns = searchRuns.filter(r => r.policySeed === policySeed);
      return { policySeed, priorities: orderRuns[0]?.priorities || [], ...summaryFor(orderRuns), wins: searchWins.get(policySeed) || 0, winShare: matchedSeeds ? (searchWins.get(policySeed) || 0) / matchedSeeds : null };
    }),
    method: 'Twenty fixed purchase orders share each environment seed. The longest-surviving order wins each seed; exact ties split one win. No order may win more than 30% of matched seeds.',
  };
  const designChecks = {
    veteranRunWindow: focused.length >= 3 && focused.every(x => x.medianSeconds >= 300 && x.medianSeconds <= 600 && x.medianWave >= 9 && x.medianWave <= 18 && x.censored === 0),
    difficultyOrdering: Boolean(matrix.recruit?.overall && matrix.veteran?.overall && matrix.elite?.overall && matrix.recruit.overall.medianSeconds >= matrix.veteran.overall.medianSeconds && matrix.veteran.overall.medianSeconds >= matrix.elite.overall.medianSeconds),
    threeViableArchetypes: focused.filter(x => Math.abs(x.medianSeconds - focusMedian) <= focusMedian * .2).length >= 3,
    noFocusedPolicyOver15Percent: focused.length >= 3 && focused.every(x => x.medianSeconds <= focusMedian * 1.15),
    noDominantRandomOrder: matchedSeeds >= 10 && dominantSearch.orders.every(x => x.winShare <= .3) && searchRuns.every(r => !r.censored),
    openingBossCombat: firstBosses.length >= Math.max(3, Math.floor(seedCount * .5)) && openingBoss.medianSeconds >= 10 && openingBoss.medianSeconds <= 20 && openingBoss.fightsWithoutShots === 0,
  };
  const coverageComplete = seedCount >= 100 && searchCount >= 200 && ['recruit','veteran','elite'].every(d => difficulties.includes(d)) && standardPolicies.every(policy => policies.includes(policy));
  const technicalPass = runtimeTechnicalPass({ runs, expected: jobs.length, failures, errors, deterministic, sourceMatchesRevision });
  const report = { kind: 'accelerated deterministic policies using actual game update(); not natural play, rendering, or human-rated fun', revision, dirty, sourceHashes: hashes, runtimeSnapshot: snapshotMetadata, harnessHash, harnessBundleHash, harnessFiles, policyHash, browser: browser?.version(), hardware, parameters, completed: runs.length, expected: jobs.length, matrix, openingBoss, randomSearch: summaryFor(searchRuns), dominantSearch, statistics: 'Conventional median: average the middle pair for an even sample count. Censored runs remain flagged and fail duration gates.', elapsedWallSeconds: (Date.now() - began) / 1000, elapsedScope: 'This process only; completed prior cohort records are retained without rerunning them.', attemptId, resume: { requested: resume, completedAtStart, completedThisAttempt: runs.length - completedAtStart, interruptedPriorAttempts: evidence.interruptedAttempts }, errors, failures, acceptance: { technicalPass, coverageComplete, designChecks, balancePass: technicalPass && coverageComplete && Object.values(designChecks).every(Boolean), designTargetSeconds: [300, 600], note: 'Simulation target misses fail the balance gate; even a passing simulation still needs natural gameplay and visual/performance acceptance.' } };
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(output, `summary-${attemptId}.json`), JSON.stringify(report, null, 2) + '\n');
  appendEvidence(output, 'attempts', { event: 'end', attemptId, finishedAt: new Date().toISOString(), completed: runs.length,
    completedThisAttempt: runs.length - completedAtStart, technicalPass, coverageComplete, balancePass: report.acceptance.balancePass });
  console.log(JSON.stringify({ output, completed: runs.length, failures: failures.length, matrix }, null, 2));
  await new Promise(resolve => server.close(resolve));
  if (!report.acceptance.technicalPass || (!pilot && !report.acceptance.balancePass)) process.exitCode = 1;
}
