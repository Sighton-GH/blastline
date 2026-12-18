// Immutable A/B/B/A native profiling. No source instrumentation or frozen work.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';

const lock = '/tmp/blastline-browser.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
const refs = { baseline: process.env.BLASTLINE_BASELINE_REF || 'e67fc33e148e359f235374d1417b0d4bf92b9e5a', candidate: process.env.BLASTLINE_CANDIDATE_REF };
if (!refs.candidate) throw Error('Set BLASTLINE_CANDIDATE_REF to a committed candidate; the counterpart is explicit');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const snapshots = {}, archiveDirectories = [];
const roots = ['index.html', 'styles.css', 'src', 'assets/blastline', 'assets/favicon.svg', 'assets/portrait.webp'];
const fixture = fs.readFileSync('/tmp/blastline-veteran-fixture/legal-veteran-build.mjs');
for (const [name, ref] of Object.entries(refs)) {
  const revision = git('rev-parse', '--verify', `${ref}^{commit}`);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), `blastline-legal-${name}-`)); archiveDirectories.push(directory);
  const archive = execFileSync('git', ['archive', revision, ...roots], { cwd: root, maxBuffer: 128 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', directory], { input: archive });
  const snapshot = captureRuntimeSnapshot(directory, roots);
  if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error(`Archived ${name} runtime does not match Git`);
  snapshots[name] = { revision, directory, snapshot, fixture };
}
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `veteran-legal-native-abba-${new Date().toISOString().replace(/[:.]/g, '-')}-${snapshots.candidate.revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const schedule = [1, 4].flatMap(rate => ['baseline', 'candidate', 'candidate', 'baseline'].map((variant, pairIndex) => ({ variant, rate, pairIndex })));
const report = { startedAt: new Date().toISOString(), complete: false, acceptanceEligible: false,
  scope: 'Unmodified committed production runtime; native live veteran-intensive legal build A/B/B/A at1x and4x, fresh context and six actual combat seconds of warmup per trial. Eight-second samples are diagnostic and do not replace the complete stress/soak acceptance gate.',
  comparisonLimits: 'Each independent native run evolves according to its actual callback timing. Snapshots retain starting/ending bodies, packet multiplicities, queues and clocks; this is not a frozen or state-identical renderer benchmark. Effects, audio, physics and complete scene draws remain enabled.',
  lock, toolSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  helpers: Object.fromEntries(['tools/browser-metrics.mjs', 'tools/validation-snapshot.mjs'].map(file => [file, sha(fs.readFileSync(path.join(toolRoot, file)))])),
  sources: Object.fromEntries(Object.entries(snapshots).map(([name, entry]) => [name, { requestedRef: refs[name], revision: entry.revision, sourceSha256: entry.snapshot.sha256, fixtureSha256: sha(entry.fixture) }])),
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1,
  durations: { warmupCombatSeconds: 6, warmupMaximumWallMs: 90_000, nativeSampleMs: 8_000 },
  fixtureOverrides: { formationDensity: 4, protectedFor: 1_000_000, frenzySeconds: 62, combatWave: 24, population: 'Production 180-enemy phase-three stress fixture; same explicit held protection/Frenzy conditions as the full legal-build validator.' },
  schedule, trials: [], checks: [], errors: [], httpErrors: [], console: [], host: { cpus: os.cpus(), totalMemory: os.totalmem(), freeMemory: os.freemem(), release: os.release() },
};
for (const [name, entry] of Object.entries(snapshots)) fs.writeFileSync(path.join(output, `runtime-manifest-${name}.json`), JSON.stringify({ revision: entry.revision, sha256: entry.snapshot.sha256, files: entry.snapshot.manifest }) + '\n');
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const progress = phase => { report.phase = phase; report.updatedAt = new Date().toISOString(); save(); console.log(JSON.stringify({ output, phase })); };
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
report.runtimeDiffPaths = git('diff', '--name-only', snapshots.baseline.revision, snapshots.candidate.revision, '--', 'index.html', 'styles.css', 'src', 'assets').split('\n').filter(Boolean);
fs.writeFileSync(path.join(output, 'runtime-diff.patch'), git('diff', snapshots.baseline.revision, snapshots.candidate.revision, '--', 'index.html', 'styles.css', 'src', 'assets') + '\n');
check('sameLegalBuildFixtureBytes', sha(snapshots.baseline.fixture) === sha(snapshots.candidate.fixture));
progress('prepared');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
for (const entry of Object.values(snapshots)) {
  entry.server = http.createServer((request, response) => {
    const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
    const bytes = file === '__legal-build.mjs' ? entry.fixture : entry.snapshot.read(file);
    response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not present in immutable archive');
  });
  await new Promise(resolve => entry.server.listen(0, '127.0.0.1', resolve));
}
async function observe(page) {
  return page.evaluate(() => {
    const q = __blastlineTest, state = q.getState(), audit = q.projectileAudit();
    const packetCounts = {};
    for (const bullet of audit.bullets) { const count = bullet.logicalMultiplicity || 1; packetCounts[count] = (packetCounts[count] || 0) + 1; }
    return { observedAtUtc: new Date().toISOString(), timeOrigin: performance.timeOrigin, wallNow: performance.now(), clocks: q.clockAudit(),
      state: { state: state.state, seed: state.seed, wave: state.wave, waveTime: state.waveTime, bossTime: state.bossTime, boss: state.boss,
        fireRate: state.fireRate, projectiles: state.projectiles, pierce: state.pierce, troops: state.troops,
        visibleSquad: state.visibleSquad, veteranTiers: state.upgradeTiers.veteranTraining, power: state.power, upgrades: state.upgradeTiers,
        enemies: state.activeEnemies, bullets: state.bullets, enemyBullets: state.enemyBullets, particles: state.particles,
        floaters: state.floaters, telegraphs: state.telegraphs.length, renderScale: state.renderScale,
        frenzyTimer: state.frenzyTimer, protectedFor: state.protectedFor, pool: state.pool },
      firing: { logical: audit.logical, pending: audit.pending, physicalPacketMultiplicityHistogram: packetCounts,
        completedVolleys: audit.completedVolleys, shotsEmitted: audit.shotsEmitted, hostileCapacity: audit.hostileCapacity },
      audio: q.audioAudit(), surfaces: q.surfaceAudit() };
  });
}
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  report.systemInfo = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const [index, trial] of schedule.entries()) {
    const source = snapshots[trial.variant], counterpart = trial.variant === 'baseline' ? 'candidate' : 'baseline';
    const entry = { index, ...trial, startedAtUtc: new Date().toISOString(), revision: source.revision, counterpartRevision: snapshots[counterpart].revision, complete: false };
    report.trials.push(entry); progress(`trial:${index}:${trial.variant}:${trial.rate}x:setup`);
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 }), page = await context.newPage();
    page.on('pageerror', error => { report.errors.push({ index, message: error.stack || error.message }); save(); });
    page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ index, request: request.url(), error: request.failure()?.errorText }); });
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ index, url: response.url(), status: response.status() }); });
    page.on('console', message => { if (['warning', 'error'].includes(message.type())) report.console.push({ index, type: message.type(), text: message.text() }); });
    await installFrameProbe(page); await page.goto(`http://127.0.0.1:${source.server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true'); await page.click('#playBtn');
    entry.beforeSetup = await observe(page);
    entry.build = await page.evaluate(async overrides => {
      const core = await import('/src/core.mjs'), { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
      const build = makeLegalAdvancedBuild(core), q = __blastlineTest;
      q.stressScene(); q.setBuild({ ...build.player, formationDensity: overrides.formationDensity, protectedFor: overrides.protectedFor });
      q.setUpgradeTiers(build.upgradeTiers); q.setFrenzy(overrides.frenzySeconds);
      return { ...build, maximumLines: core.MAX_BUILD_LINES, maximumPicksPerVisit: core.MAX_PICKS_PER_VISIT };
    }, report.fixtureOverrides);
    entry.afterSetup = await observe(page);
    check(`trial:${index}:purchasedBuildRules`, entry.build.lines.length <= entry.build.maximumLines && entry.build.items <= entry.build.itemCap && entry.build.purchases.every(p => p.picksThisVisit <= entry.build.maximumPicksPerVisit));
    check(`trial:${index}:buildApplied`, ['fireRate', 'projectiles', 'pierce', 'troops'].every(key => entry.afterSetup.state[key] === entry.build.player[key]));
    check(`trial:${index}:veteranDenseSetup`, entry.build.player.veterans === 63 &&
      entry.afterSetup.state.visibleSquad >= 60 && entry.afterSetup.state.enemies === 180 &&
      entry.afterSetup.state.telegraphs === 2 && entry.afterSetup.state.boss.phase === 3, entry.afterSetup.state);
    check(`trial:${index}:stressSeed909`, entry.afterSetup.state.seed === 909, { seed: entry.afterSetup.state.seed });
    const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: trial.rate });
    entry.warmup = { before: await observe(page), observations: [] }; progress(`trial:${index}:native-warmup`);
    const started = Date.now();
    while (Date.now() - started < report.durations.warmupMaximumWallMs) {
      await page.waitForTimeout(500);
      const clocks = await page.evaluate(() => ({ wallNow: performance.now(), ...__blastlineTest.clockAudit() })); entry.warmup.observations.push(clocks);
      if (clocks.simulationTime - entry.warmup.before.clocks.simulationTime >= report.durations.warmupCombatSeconds) break;
    }
    entry.warmup.after = await observe(page); entry.warmup.wallDurationMs = Date.now() - started;
    check(`trial:${index}:loadedNativeWarmup`, entry.warmup.after.clocks.simulationTime - entry.warmup.before.clocks.simulationTime >= report.durations.warmupCombatSeconds);
    entry.before = await observe(page); progress(`trial:${index}:native-sample`);
    entry.sampleRequestedAtUtc = new Date().toISOString();
    entry.frames = await measureFrames(page, report.durations.nativeSampleMs);
    entry.sampleReturnedAtUtc = new Date().toISOString();
    entry.after = await observe(page);
    check(`trial:${index}:nativeProgressWithoutFreeze`, !entry.before.clocks.qaFrozen && !entry.after.clocks.qaFrozen && entry.after.clocks.simulationTime > entry.before.clocks.simulationTime);
    check(`trial:${index}:completeDrawEveryCallback`, entry.frames.raf.samples > 0 && entry.frames.drawTimestamps.length === entry.frames.rafTimestamps.length, { ratio: entry.frames.renderedPerRaf });
    entry.heap = await cdp.send('Runtime.getHeapUsage');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.screenshot({ path: path.join(output, `trial-${index}-${trial.variant}-${trial.rate}x-after.png`) });
    entry.afterScreenshot = await observe(page); entry.complete = true;
    await context.close(); entry.closedAtUtc = new Date().toISOString(); progress(`trial:${index}:closed`);
  }
  report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close();
  for (const entry of Object.values(snapshots)) await new Promise(resolve => entry.server.close(resolve));
  report.endedAt = new Date().toISOString();
  check('noConsoleErrors', !report.console.some(message => message.type === 'error'));
  check('noHttpErrorResponses', report.httpErrors.length === 0, report.httpErrors);
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  progress('browser-closed');
  for (const directory of archiveDirectories) fs.rmSync(directory, { recursive: true, force: true });
}
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded, errors: report.errors }));
if (!report.collectionSucceeded) process.exitCode = 1;
