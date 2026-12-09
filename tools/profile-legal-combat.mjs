// Attribution only: the immutable production runtime runs its own native loop.
// No source rewriting, frozen draws, manual simulation advance or reduced work.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { analyzeCpuProfile, analyzeTrace } from './cpu-profile-analysis.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit the exact production runtime before profiling');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const fixtureBytes = fs.readFileSync(path.join(root, 'tools/legal-build-fixture.mjs'));
const cpuOnly = process.argv.includes('--cpu-only');
const skipCadence = cpuOnly || process.argv.includes('--skip-cadence');
const traceCategories = '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8,disabled-by-default-v8.gc';
const ratesArgument = process.argv.find(argument => argument.startsWith('--rates='));
const rates = ratesArgument ? ratesArgument.slice('--rates='.length).split(',').map(Number) : [1, 4];
if (!rates.length || rates.some(rate => ![1, 4].includes(rate)) || new Set(rates).size !== rates.length) throw Error('Use --rates=1, --rates=4 or --rates=1,4');
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  `legal-native-${cpuOnly ? 'cpu' : skipCadence ? 'cpu-trace' : 'profile'}-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const report = {
  startedAt: new Date().toISOString(), complete: false, collectionSucceeded: false, acceptanceEligible: false,
  scope: cpuOnly ? 'Five-second CPU attribution of the actual loaded native legal-build loop after six combat seconds. No frame probe, cadence measurement or trace is collected in this mode. Not production frame-time, release or soak acceptance.' : skipCadence ? 'Separate five-second CPU and four-second Chrome trace attribution of the actual native legal-build loop after six combat seconds. No frame probe or cadence measurement is installed. CPU and trace segments observe different evolving gameplay states. Not production frame-time, release or soak acceptance.' : 'Actual native update/render loop on the unmodified immutable production runtime, using a funded four-line build purchased by makeLegalAdvancedBuild. Native cadence, CPU sampling and Chrome tracing are separate segments. Not natural progression, release performance acceptance or a soak test.',
  revision, sourceSha256: snapshot.sha256, fixtureSha256: sha(fixtureBytes),
  tools: Object.fromEntries(['tools/profile-legal-combat.mjs', 'tools/browser-metrics.mjs', 'tools/cpu-profile-analysis.mjs', 'tools/validation-snapshot.mjs']
    .map(file => [file, sha(fs.readFileSync(path.join(toolRoot, file)))])),
  lock, viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1,
  cpuOnly, skipCadence, caseSchedule: rates, traceCategories: cpuOnly ? null : traceCategories,
  phaseDurations: { warmupTargetCombatSeconds: 6, warmupMaximumWallMs: 90_000, nativeCadenceMs: skipCadence ? 0 : 8_000, cpuSamplingMs: 5_000, chromeTraceMs: cpuOnly ? 0 : 4_000 },
  fixtureOverrides: { formationDensity: 4, protectedFor: 1_000_000, frenzySeconds: 62,
    combatWave: 24, population: 'Same production 180-enemy phase-three stress fixture as the full legal-build gate. Held protection and Frenzy are explicit QA workload conditions.' },
  environment: { platform: os.platform(), arch: os.arch(), cpus: [...new Set(os.cpus().map(cpu => cpu.model))], logicalCpus: os.cpus().length, totalMemory: os.totalmem() },
  cases: [], checks: [], errors: [], httpErrors: [], console: [],
};
const persist = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
const progress = (phase, details = {}) => { report.phase = phase; report.updatedAt = new Date().toISOString(); persist(); console.log(JSON.stringify({ output, phase, ...details })); };
progress('prepared');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = relative === '__legal-build.mjs' ? fixtureBytes : snapshot.read(relative);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(bytes || 'Not present in the immutable runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;

// Phase boundaries only. The existing QA audit builds some temporary records;
// keep it outside cadence/profiler windows and retain its compact result.
async function observe(page) {
  return page.evaluate(() => {
    const q = __blastlineTest, state = q.getState(), audit = q.projectileAudit();
    const multiplicities = {};
    for (const bullet of audit.bullets) {
      const multiplicity = bullet.logicalMultiplicity || 1;
      multiplicities[multiplicity] = (multiplicities[multiplicity] || 0) + 1;
    }
    const ineligible = audit.enemies.filter(enemy => !enemy.dead && enemy.damageEligible === false).length;
    return {
      observedAtUtc: new Date().toISOString(), timeOrigin: performance.timeOrigin,
      wallNow: performance.now(), clocks: q.clockAudit(),
      state: { state: state.state, seed: state.seed, difficulty: state.difficulty, wave: state.wave,
        waveTime: state.waveTime, bossTime: state.bossTime, boss: state.boss, playerX: state.playerX,
        troops: state.troops, visibleSquad: state.visibleSquad, fireRate: state.fireRate,
        projectiles: state.projectiles, pierce: state.pierce, bulletSpeed: state.bulletSpeed,
        power: state.power, upgradeTiers: state.upgradeTiers, formationDensity: state.formationDensity,
        protectedFor: state.protectedFor, frenzyTimer: state.frenzyTimer, renderScale: state.renderScale,
        enemies: state.enemies, activeEnemies: state.activeEnemies, ineligibleEnemies: ineligible,
        bullets: state.bullets, enemyBullets: state.enemyBullets, particles: state.particles,
        floaters: state.floaters, telegraphs: state.telegraphs.length, pool: state.pool,
        kills: state.kills, points: state.skillPoints, score: state.score },
      firing: { pending: audit.pending, completedVolleys: audit.completedVolleys,
        shotsEmitted: audit.shotsEmitted, lastVolley: audit.lastVolley, logical: audit.logical,
        physicalPacketMultiplicityHistogram: multiplicities, hostileCapacity: audit.hostileCapacity },
      audio: q.audioAudit(),
    };
  });
}

async function collectTrace(cdp) {
  const completed = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await completed;
  const chunks = [];
  for (;;) {
    const chunk = await cdp.send('IO.read', { handle: stream });
    chunks.push(Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8'));
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  return Buffer.concat(chunks);
}

try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  const browserCdp = await browser.newBrowserCDPSession();
  report.systemInfo = await browserCdp.send('SystemInfo.getInfo');
  for (const rate of report.caseSchedule) {
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: report.deviceScaleFactor });
    const page = await context.newPage();
    page.on('pageerror', error => { report.errors.push({ rate, kind: 'page', message: error.stack || error.message }); persist(); });
    page.on('console', message => { if (['warning', 'error'].includes(message.type())) report.console.push({ rate, type: message.type(), text: message.text() }); });
    page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ rate, kind: 'request', url: request.url(), error: request.failure()?.errorText }); });
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ rate, url: response.url(), status: response.status() }); });
    if (!skipCadence) await installFrameProbe(page);
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.click('#playBtn');
    const entry = { cpuThrottlingRate: rate, beforeSetup: await observe(page), phases: {}, complete: false };
    report.cases.push(entry); progress(`case:${rate}:before-setup`);
    entry.build = await page.evaluate(async overrides => {
      const core = await import('/src/core.mjs');
      const { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
      const build = makeLegalAdvancedBuild(core);
      const q = __blastlineTest;
      q.stressScene();
      q.setBuild({ ...build.player, formationDensity: overrides.formationDensity, protectedFor: overrides.protectedFor });
      q.setUpgradeTiers(build.upgradeTiers);
      q.setFrenzy(overrides.frenzySeconds);
      return { ...build, rules: { maximumLines: core.MAX_BUILD_LINES, maximumPicksPerVisit: core.MAX_PICKS_PER_VISIT } };
    }, report.fixtureOverrides);
    entry.afterSetup = await observe(page);
    check(`case:${rate}:legalPurchaseRules`, entry.build.lines.length <= entry.build.rules.maximumLines && entry.build.items <= entry.build.itemCap && entry.build.purchases.every(purchase => purchase.picksThisVisit <= entry.build.rules.maximumPicksPerVisit));
    check(`case:${rate}:legalBuildApplied`, ['fireRate', 'projectiles', 'pierce', 'troops'].every(key => entry.afterSetup.state[key] === entry.build.player[key]));
    check(`case:${rate}:unfrozenNativeLoop`, entry.afterSetup.clocks.qaFrozen === false);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    entry.phases.warmup = { before: await observe(page), observations: [] };
    progress(`case:${rate}:native-warmup`);
    const warmWall = Date.now(), simStart = entry.phases.warmup.before.clocks.simulationTime;
    while (Date.now() - warmWall < report.phaseDurations.warmupMaximumWallMs) {
      await page.waitForTimeout(500);
      const clocks = await page.evaluate(() => ({ observedAtUtc: new Date().toISOString(), timeOrigin: performance.timeOrigin, wallNow: performance.now(), ...__blastlineTest.clockAudit() }));
      entry.phases.warmup.observations.push(clocks);
      if (clocks.simulationTime - simStart >= report.phaseDurations.warmupTargetCombatSeconds) break;
    }
    entry.phases.warmup.after = await observe(page);
    entry.phases.warmup.wallDurationMs = Date.now() - warmWall;
    entry.phases.warmup.combatSeconds = entry.phases.warmup.after.clocks.simulationTime - simStart;
    check(`case:${rate}:warmupReachedActualCombatTime`, entry.phases.warmup.combatSeconds >= report.phaseDurations.warmupTargetCombatSeconds,
      { combatSeconds: entry.phases.warmup.combatSeconds, wallDurationMs: entry.phases.warmup.wallDurationMs });
    if (entry.phases.warmup.combatSeconds < report.phaseDurations.warmupTargetCombatSeconds) {
      throw Error(`Native ${rate}x warmup did not reach six combat seconds within the bounded wall timeout; no loaded profile was collected`);
    }

    if (!skipCadence) {
    entry.phases.cadence = { before: await observe(page) }; progress(`case:${rate}:native-cadence`);
    entry.phases.cadence.frames = await measureFrames(page, report.phaseDurations.nativeCadenceMs);
    entry.phases.cadence.after = await observe(page);
    progress(`case:${rate}:native-cadence-complete`, { p95: entry.phases.cadence.frames.raf.p95 });
    }

    entry.phases.cpu = { before: await observe(page) }; progress(`case:${rate}:cpu-sampling`);
    entry.phases.cpu.heapBefore = await cdp.send('Runtime.getHeapUsage');
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    entry.phases.cpu.startRequestedAtUtc = new Date().toISOString();
    await cdp.send('Profiler.start');
    entry.phases.cpu.startAcceptedAtUtc = new Date().toISOString();
    await page.waitForTimeout(report.phaseDurations.cpuSamplingMs);
    entry.phases.cpu.stopRequestedAtUtc = new Date().toISOString();
    const { profile } = await cdp.send('Profiler.stop');
    entry.phases.cpu.stopAcceptedAtUtc = new Date().toISOString();
    await cdp.send('Profiler.disable');
    entry.phases.cpu.heapAfter = await cdp.send('Runtime.getHeapUsage');
    entry.phases.cpu.after = await observe(page);
    const cpuBytes = Buffer.from(JSON.stringify(profile));
    fs.writeFileSync(path.join(output, `cpu-${rate}x.json.gz`), zlib.gzipSync(cpuBytes));
    const cpuAnalysis = analyzeCpuProfile(profile);
    fs.writeFileSync(path.join(output, `cpu-analysis-${rate}x.json`), JSON.stringify(cpuAnalysis, null, 2) + '\n');
    entry.phases.cpu.profileSha256 = sha(cpuBytes);
    entry.phases.cpu.profileTiming = { startTimeMicros: profile.startTime, endTimeMicros: profile.endTime,
      samplerDurationMs: (profile.endTime - profile.startTime) / 1000,
      scope: 'QA boundary clocks/counters include CDP start/stop and observer scheduling; they are not exact sampler-interval counters.' };
    entry.phases.cpu.samples = cpuAnalysis.samples;
    entry.phases.cpu.warning = cpuAnalysis.warning;
    entry.phases.cpu.topFunctions = cpuAnalysis.functions.slice(0, 55);
    entry.phases.cpu.topStacks = cpuAnalysis.stacks.slice(0, 25);
    progress(`case:${rate}:cpu-sampling-complete`);

    if (!cpuOnly) {
    entry.phases.trace = { before: await observe(page) }; progress(`case:${rate}:chrome-trace`);
    entry.phases.trace.heapBefore = await cdp.send('Runtime.getHeapUsage');
    entry.phases.trace.startRequestedAtUtc = new Date().toISOString();
    await cdp.send('Tracing.start', { categories: traceCategories, transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
    entry.phases.trace.startAcceptedAtUtc = new Date().toISOString();
    await page.waitForTimeout(report.phaseDurations.chromeTraceMs);
    entry.phases.trace.stopRequestedAtUtc = new Date().toISOString();
    const traceBytes = await collectTrace(cdp);
    entry.phases.trace.collectionCompletedAtUtc = new Date().toISOString();
    entry.phases.trace.heapAfter = await cdp.send('Runtime.getHeapUsage');
    entry.phases.trace.after = await observe(page);
    fs.writeFileSync(path.join(output, `chrome-trace-${rate}x.json.gz`), traceBytes);
    const traceAnalysis = analyzeTrace(JSON.parse(zlib.gunzipSync(traceBytes)));
    fs.writeFileSync(path.join(output, `trace-analysis-${rate}x.json`), JSON.stringify(traceAnalysis, null, 2) + '\n');
    entry.phases.trace.traceSha256 = sha(traceBytes); entry.phases.trace.events = traceAnalysis.events;
    entry.phases.trace.warning = traceAnalysis.warning; entry.phases.trace.topEvents = traceAnalysis.timings.slice(0, 60);
    }
    entry.finalHeap = await cdp.send('Runtime.getHeapUsage');
    const measuredPhases = cpuOnly ? ['cpu'] : skipCadence ? ['cpu', 'trace'] : ['cadence', 'cpu', 'trace'];
    check(`case:${rate}:allSegmentsAdvanceNativeSimulation`, measuredPhases.every(name => entry.phases[name].after.clocks.simulationTime > entry.phases[name].before.clocks.simulationTime));
    check(`case:${rate}:allSegmentsRemainUnfrozen`, ['warmup', ...measuredPhases].every(name => !entry.phases[name].before.clocks.qaFrozen && !entry.phases[name].after.clocks.qaFrozen));
    if (!skipCadence) check(`case:${rate}:everyCallbackHasCompleteDraw`, entry.phases.cadence.frames.raf.samples > 0 && entry.phases.cadence.frames.drawTimestamps.length === entry.phases.cadence.frames.rafTimestamps.length,
      { drawRatio: entry.phases.cadence.frames.renderedPerRaf, note: 'This collection check is not a frame-time release threshold.' });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.screenshot({ path: path.join(output, `actual-native-legal-${rate}x-after.png`) });
    entry.afterScreenshot = await observe(page); entry.complete = true;
    await context.close(); progress(`case:${rate}:closed`);
  }
  report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noBrowserConsoleErrors', !report.console.some(message => message.type === 'error'), report.console.filter(message => message.type === 'error'));
  check('noHttpErrorResponses', report.httpErrors.length === 0, report.httpErrors);
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  progress('browser-closed', { complete: report.complete, collectionSucceeded: report.collectionSucceeded, errors: report.errors });
}
if (!report.collectionSucceeded) process.exitCode = 1;
