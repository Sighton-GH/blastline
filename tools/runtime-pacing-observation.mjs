// Read-only replay observer for completed actual-update policy evidence.
// It loads the ORIGINAL runPolicy function and policy source from the exact
// baseline checkout. Wrappers inspect snapshots at original decision boundaries;
// they do not change controls, timestep, purchases, RNG, or gameplay values.
// Whole returned outcomes must equal the retained baseline (except CDP memory).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { snapshotResidualEnemy } from './pacing-observation.mjs';

if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', ['/workspace/scratch/d24462a695cd/browser-validation.lock', process.execPath,
    fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  process.exit(child.status ?? 1);
}
const arg = (name, fallback) => { const at = process.argv.indexOf(name); return at < 0 ? fallback : process.argv[at + 1]; };
const ROOT = path.resolve(process.env.BLASTLINE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const baselineDirectory = path.resolve(ROOT, arg('--baseline', 'docs/recovery/2026-12-07/balance-pilot-third-3ab0e4b'));
const output = path.resolve(ROOT, arg('--output', 'docs/recovery/2026-12-07/pacing-observation-third-3ab0e4b'));
if (fs.existsSync(output)) throw Error(`Refusing existing evidence directory: ${output}`);
const difficulties = arg('--difficulties', 'veteran').split(',');
const policies = arg('--policies', 'ordnance,critPierce').split(',');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const baselineSummary = JSON.parse(fs.readFileSync(path.join(baselineDirectory, 'summary.json'), 'utf8'));
const baselineRuns = fs.readFileSync(path.join(baselineDirectory, 'runs.ndjson'), 'utf8').trim().split('\n').map(JSON.parse);
const jobs = baselineRuns.filter(run => difficulties.includes(run.difficulty) && policies.includes(run.policy));
if (!jobs.length || jobs.some(run => run.censored || run.invalid.length)) throw Error('Require completed valid baseline jobs');
if (new Set(jobs.map(run => `${run.difficulty}-${run.policy}-${run.seed}`)).size !== jobs.length) throw Error('Duplicate selected trace identity');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
if (revision !== baselineSummary.revision) throw Error(`Baseline revision mismatch: ${revision}`);
const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(pathToFileURL(path.join(ROOT, 'tools/validation-snapshot.mjs')));
const snapshot = captureRuntimeSnapshot(ROOT);
const tree = execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
if (snapshot.sha256 !== baselineSummary.runtimeSnapshot.sha256 || !snapshotMatchesGitTree(snapshot, tree)) throw Error('Exact original runtime snapshot required');
const originalDriver = fs.readFileSync(path.join(ROOT, 'tools/runtime-balance-validation.mjs'), 'utf8');
const originalPolicy = fs.readFileSync(path.join(ROOT, 'tools/runtime-policy.mjs'), 'utf8');
if (digest(originalDriver) !== baselineSummary.harnessHash || digest(originalPolicy) !== baselineSummary.policyHash) throw Error('Original driver/policy changed');
const start = originalDriver.indexOf('function runPolicy(');
const end = originalDriver.indexOf('\nfunction summaryFor(', start);
if (start < 0 || end < start || originalDriver.indexOf('function runPolicy(', start + 1) !== -1) throw Error('Unrecognized original runPolicy source');
const runPolicySource = originalDriver.slice(start, end).trim();
// Import the bytes whose identity was just verified, not a second file read.
const { createRuntimePolicy } = await import(`data:text/javascript;base64,${Buffer.from(originalPolicy).toString('base64')}`);
const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE) : 'playwright');
fs.mkdirSync(output, { recursive: true });
const json = (file, data) => fs.writeFileSync(path.join(output, file), JSON.stringify(data, null, 2) + '\n');
const errors = [], results = [], files = [];
const metadata = { kind: 'Observation replay of exact accelerated policies; not natural play, rendering, or performance evidence',
  revision, snapshot: snapshot.sha256, sourceMatchesRevision: true,
  driverHash: digest(originalDriver), policyHash: digest(originalPolicy), runPolicyHash: digest(runPolicySource),
  observerHash: digest(fs.readFileSync(fileURLToPath(import.meta.url))), baselineDirectory,
  residualSnapshotHash: digest(fs.readFileSync(new URL('./pacing-observation.mjs', import.meta.url))),
  observationInterval: baselineSummary.parameters.decisionSeconds,
  methodology: 'Original runPolicy source and controls unchanged. Only qa.reset/advance are wrapped to read state before/after original calls. No rendered screenshots are captured because rendering can alter visual-life telemetry. Counts are samples at decision boundaries, not continuous-time occupancy. Full outcome equality excludes only original CDP memory and external section label.' };
json('manifest.json', metadata);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname).slice(1);
  const bytes = snapshot.read(relative);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not found');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  for (const job of jobs) {
    const identity = `${job.difficulty}-${job.policy}-${job.seed}`;
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory=(${createRuntimePolicy.toString()});globalThis.__originalRuntimePolicy=(${runPolicySource});globalThis.__snapshotResidualEnemy=(${snapshotResidualEnemy.toString()});` });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({ identity, kind: 'pageerror', message: error.message }));
    page.on('console', message => { if (message.type() === 'error') errors.push({ identity, kind: 'console.error', message: message.text() }); });
    page.on('requestfailed', request => errors.push({ identity, kind: 'requestfailed', url: request.url(), message: request.failure()?.errorText }));
    page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) errors.push({ identity, kind: 'http', status: response.status(), url: response.url() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    const observed = await page.evaluate(({ job, parameters }) => {
      const qa = globalThis.__blastlineTest;
      qa.freeze(true);
      const originalAdvance = qa.advance, originalReset = qa.reset;
      const samples = [];
      let lastKey = '';
      const observe = state => {
        const at = qa.ambient();
        const key = `${at}/${state.state}/${state.wave}`;
        if (key === lastKey) return;
        lastKey = key;
        const audit = qa.projectileAudit();
        const alive = audit.enemies.filter(enemy => !enemy.dead && !enemy.charmed);
        const eligible = alive.filter(enemy => enemy.damageEligible !== false);
        const history = state.bossHistory.at(-1);
        const hazards = qa.enemyBulletList();
        samples.push({ at, state: state.state, wave: state.wave, waveTime: state.waveTime, duration: state.waveDuration,
          bossTime: state.bossTime, playerX: state.playerX, targetX: state.targetX, troops: state.troops,
          plates: state.plates, platesMax: state.platesMax, protectedFor: state.protectedFor,
          power: state.power, fireRate: state.fireRate, projectiles: state.projectiles, pierce: state.pierce,
          criticalChance: state.criticalChance, bulletSpeed: state.bulletSpeed, lives: state.lives,
          boatsDelivered: state.boatsDelivered, boatsDeliveredTroops: state.boatsDeliveredTroops,
          frenzyTimer: state.frenzyTimer, active: alive.length, eligible: eligible.length,
          opaque: alive.filter(enemy => enemy.alpha >= 1).length,
          threatZone: alive.filter(enemy => enemy.y >= .67).length,
          minEnemyY: alive.length ? Math.min(...alive.map(enemy => enemy.y)) : null,
          maxEnemyY: alive.length ? Math.max(...alive.map(enemy => enemy.y)) : null,
          enemyTypes: Object.fromEntries([...new Set(alive.map(enemy => enemy.type))].map(type => [type, alive.filter(enemy => enemy.type === type).length])),
          residual: state.state === 'playing' && state.waveTime >= state.waveDuration && alive.length <= 8
            ? alive.map(enemy => globalThis.__snapshotResidualEnemy(enemy, state.sampleEnemies.find(value => value.id === enemy.id))) : null,
          warnings: state.telegraphs, hostile: { count: hazards.length, near: hazards.filter(shot => shot.y > .5).length,
            damage: hazards.reduce((sum, shot) => sum + shot.damage, 0), kinds: [...new Set(hazards.map(shot => shot.kind))] },
          boss: state.boss ? { ...state.boss, archetype: state.bossArchetype, gate: state.bossDmgGate,
            hits: history.hits, damageApplied: history.damageApplied, warnings: history.warnings, shots: history.shots } : null,
          firing: { due: audit.logical.due, roundsEmitted: audit.logical.roundsEmitted,
            bodyRoundsEmitted: audit.logical.bodyRoundsEmitted, debt: audit.logical.debt,
            returnsDue: audit.logical.returnsDue, returnsEmitted: audit.logical.returnsEmitted,
            returnsRejectedCapacity: audit.logical.returnsRejectedCapacity },
        });
      };
      qa.reset = function (...args) { const value = originalReset.apply(this, args); observe(value); return value; };
      qa.advance = function (...args) { observe(qa.getState()); const value = originalAdvance.apply(this, args); observe(value); return value; };
      try {
        const outcome = globalThis.__originalRuntimePolicy({ seed: job.seed, policySeed: job.policySeed, difficulty: job.difficulty,
          policy: job.policy, secondsLimit: parameters.secondsLimit, decisionSeconds: parameters.decisionSeconds, auditWaves: parameters.auditWaves });
        return { outcome, samples };
      } finally { qa.advance = originalAdvance; qa.reset = originalReset; }
    }, { job, parameters: baselineSummary.parameters });
    const expected = { ...job }; delete expected.memory; delete expected.section;
    const equal = JSON.stringify(observed.outcome) === JSON.stringify(expected);
    const differenceFields = [...new Set([...Object.keys(expected), ...Object.keys(observed.outcome)])]
      .filter(key => JSON.stringify(expected[key]) !== JSON.stringify(observed.outcome[key]));
    const raw = Buffer.from(JSON.stringify(observed) + '\n');
    const compressed = zlib.gzipSync(raw, { level: 6 });
    if (!zlib.gunzipSync(compressed).equals(raw)) throw Error('Lossless trace verification failed');
    const filename = `${identity}.json.gz`;
    fs.writeFileSync(path.join(output, filename), compressed);
    files.push({ path: filename, uncompressedBytes: raw.length, uncompressedSha256: digest(raw), compressedBytes: compressed.length, compressedSha256: digest(compressed) });
    results.push({ identity, exactOriginalOutcome: equal, differenceFields, samples: observed.samples.length,
      seconds: observed.outcome.seconds, state: observed.outcome.state, wave: observed.outcome.wave, invalid: observed.outcome.invalid });
    // A checkpoint never claims success before context/browser/server teardown.
    json('report.json', { ...metadata, complete: false, stage: 'running', results, errors, files,
      unchangedSource: snapshot.changedFiles().length === 0, pass: false });
    console.log(`${identity}: ${equal ? 'EXACT' : 'MISMATCH'} original outcome; ${observed.samples.length} decision observations`);
    await context.close();
    if (!equal) throw Error(`Observer changed original outcome: ${differenceFields.join(', ')}`);
  }
} catch (error) { errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  try { await browser?.close(); } catch (error) { errors.push({ kind: 'browser-close', message: error.message }); }
  await new Promise(resolve => server.close(resolve));
  const unchangedHarness = digest(fs.readFileSync(path.join(ROOT, 'tools/runtime-balance-validation.mjs'))) === metadata.driverHash
    && digest(fs.readFileSync(path.join(ROOT, 'tools/runtime-policy.mjs'))) === metadata.policyHash;
  const report = { ...metadata, complete: results.length === jobs.length, stage: 'closed', results, errors, files, unchangedHarness,
    unchangedSource: snapshot.changedFiles().length === 0,
    pass: results.length === jobs.length && results.every(result => result.exactOriginalOutcome) && errors.length === 0 && snapshot.changedFiles().length === 0 && unchangedHarness };
  json('report.json', report);
  process.exitCode = report.pass ? 0 : 1;
}
