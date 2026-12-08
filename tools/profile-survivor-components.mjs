// Intrusive attribution only. No timing collected here is a release cadence.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { instrumentPacketSurvivorComponents } from './experiments/packet-survivor-instrumentation.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit exact production source before attribution');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const transformed = instrumentPacketSurvivorComponents(snapshot.read('src/game.js').toString(), snapshot.read('src/fire-packets.mjs').toString());
const observerBytes = fs.readFileSync(path.join(toolRoot, 'tools/experiments/packet-survivor-observer.mjs'));
const fixtureBytes = fs.readFileSync(path.join(root, 'tools/legal-build-fixture.mjs'));
const overrides = new Map([
  ['src/game.js', Buffer.from(transformed.game)],
  ['src/fire-packets.mjs', Buffer.from(transformed.packets)],
  ['__diagnostic/packet-survivor-observer.mjs', observerBytes],
  ['__legal-build.mjs', fixtureBytes],
]);
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  `survivor-component-profile-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const servedOverrides = [...overrides].map(([serverPath, bytes]) => ({ serverPath, bytes: bytes.length, sha256: sha(bytes) }));
fs.writeFileSync(path.join(output, 'served-overrides.json'), JSON.stringify(servedOverrides, null, 2) + '\n');
for (const [serverPath, bytes] of overrides) fs.writeFileSync(path.join(output, `served-${serverPath.replaceAll('/', '-')}`), bytes);
const report = {
  startedAt: new Date().toISOString(), complete: false, collectionSucceeded: false, acceptanceEligible: false,
  revision, sourceSha256: snapshot.sha256, fixtureSha256: sha(fixtureBytes), servedOverrides,
  checkedProductionFunctions: transformed.originalFunctions,
  tools: Object.fromEntries(['tools/profile-survivor-components.mjs', 'tools/experiments/packet-survivor-observer.mjs',
    'tools/experiments/packet-survivor-instrumentation.mjs', 'tools/validation-snapshot.mjs']
    .map(file => [file, sha(fs.readFileSync(path.join(toolRoot, file)))])),
  scope: 'Served-only counters and one-in-64 timers around the actual candidate-three native loop. All damage, logical rounds, RNG, routes and effects execute. No frame probe or cadence sample is installed. Wrappers, extra history scans and try/finally can inhibit inlining and change costs; this is not production pacing or release acceptance.',
  comparisonLimits: 'Fresh contexts have identical committed source, legal build, seed and warmup target. Their native timing and evolving state can still differ. Counter-only controls retain the same wrappers and contact-opportunity scans, without per-call timing clocks. Nested timings overlap; selected samples are quantized and can correlate with periodic game work.',
  emptyContactDefinition: 'At resolver entry, bullet is not dead, no current boss exists or bossTime is exactly Infinity, and no hit before the actual t>bossTime break refers to an enemy that is alive, uncharmed and damageEligible!==false. No HP shortcut or skipped work. Count every call plus first-empty index/remaining rounds for each multi-round carrier.',
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, cpuThrottlingRate: 1,
  durations: { warmupCombatSeconds: 6, warmupMaximumWallMs: 90_000, observationWallMs: 4_000 },
  fixtureOverrides: { formationDensity: 4, protectedFor: 1_000_000, frenzySeconds: 62, combatWave: 24,
    population: 'The same production 180-enemy phase-three stress fixture used by the native legal-build comparison.' },
  schedule: [{ label: 'counter-only-before', sampleEvery: 0 }, { label: 'one-in-64-timers', sampleEvery: 64 }, { label: 'counter-only-after', sampleEvery: 0 }],
  cases: [], checks: [], errors: [], httpErrors: [], console: [], lock,
};
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
const progress = phase => { report.phase = phase; report.updatedAt = new Date().toISOString(); save(); console.log(JSON.stringify({ output, phase })); };
progress('prepared');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = overrides.get(file) || snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(bytes || 'Not in the immutable diagnostic snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

async function observe(page) {
  return page.evaluate(() => {
    const q = __blastlineTest, state = q.getState(), audit = q.projectileAudit();
    const multiplicities = {};
    for (const bullet of audit.bullets) {
      const count = bullet.logicalMultiplicity || 1;
      multiplicities[count] = (multiplicities[count] || 0) + 1;
    }
    return { observedAtUtc: new Date().toISOString(), timeOrigin: performance.timeOrigin, wallNow: performance.now(), clocks: q.clockAudit(),
      state: { state: state.state, seed: state.seed, wave: state.wave, waveTime: state.waveTime, bossTime: state.bossTime,
        boss: state.boss, fireRate: state.fireRate, projectiles: state.projectiles, pierce: state.pierce, troops: state.troops,
        visibleSquad: state.visibleSquad, enemies: state.activeEnemies, bullets: state.bullets,
        enemyBullets: state.enemyBullets, particles: state.particles, floaters: state.floaters,
        telegraphs: state.telegraphs.length, renderScale: state.renderScale, frenzyTimer: state.frenzyTimer,
        protectedFor: state.protectedFor, pool: state.pool },
      logical: audit.logical, pending: audit.pending, multiplicities, audio: q.audioAudit() };
  });
}

let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  report.systemInfo = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const [index, phase] of report.schedule.entries()) {
    const entry = { index, ...phase, startedAt: new Date().toISOString(), complete: false };
    report.cases.push(entry); progress(`${phase.label}:setup`);
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
    const page = await context.newPage(), cdp = await context.newCDPSession(page);
    page.on('pageerror', error => { report.errors.push({ index, kind: 'page', message: error.stack || error.message }); save(); });
    page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ index, kind: 'request', url: request.url(), error: request.failure()?.errorText }); });
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ index, url: response.url(), status: response.status() }); });
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.console.push({ index, type: message.type(), text: message.text() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.click('#playBtn'); entry.beforeSetup = await observe(page);
    entry.build = await page.evaluate(async options => {
      const core = await import('/src/core.mjs'), { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
      const build = makeLegalAdvancedBuild(core), q = __blastlineTest;
      q.stressScene(); q.setBuild({ ...build.player, formationDensity: options.formationDensity, protectedFor: options.protectedFor });
      q.setUpgradeTiers(build.upgradeTiers); q.setFrenzy(options.frenzySeconds);
      return { ...build, maximumLines: core.MAX_BUILD_LINES, maximumPicksPerVisit: core.MAX_PICKS_PER_VISIT };
    }, report.fixtureOverrides);
    entry.afterSetup = await observe(page);
    check(`${phase.label}:legalBuildApplied`, ['fireRate', 'projectiles', 'pierce', 'troops'].every(key => entry.afterSetup.state[key] === entry.build.player[key]));
    check(`${phase.label}:legalPurchaseRules`, entry.build.lines.length <= entry.build.maximumLines && entry.build.items <= entry.build.itemCap && entry.build.purchases.every(p => p.picksThisVisit <= entry.build.maximumPicksPerVisit));
    check(`${phase.label}:seed909`, entry.afterSetup.state.seed === 909);
    entry.warmup = { before: await observe(page), observations: [] }; progress(`${phase.label}:native-warmup`);
    const started = Date.now();
    while (Date.now() - started < report.durations.warmupMaximumWallMs) {
      await page.waitForTimeout(500);
      const clocks = await page.evaluate(() => ({ observedAtUtc: new Date().toISOString(), ...__blastlineTest.clockAudit() }));
      entry.warmup.observations.push(clocks);
      if (clocks.simulationTime - entry.warmup.before.clocks.simulationTime >= report.durations.warmupCombatSeconds) break;
    }
    entry.warmup.after = await observe(page); entry.warmup.wallDurationMs = Date.now() - started;
    const loaded = entry.warmup.after.clocks.simulationTime - entry.warmup.before.clocks.simulationTime >= report.durations.warmupCombatSeconds;
    check(`${phase.label}:loadedNativeWarmup`, loaded);
    if (!loaded) throw Error(`${phase.label}: six actual combat seconds were not reached; no loaded observation collected`);

    entry.before = await observe(page); entry.heapBefore = await cdp.send('Runtime.getHeapUsage');
    progress(`${phase.label}:observe`);
    entry.observerStart = await page.evaluate(sampleEvery => {
      __packetSurvivorObserver.reset(sampleEvery);
      return { observedAtUtc: new Date().toISOString(), timeOrigin: performance.timeOrigin, wallNow: performance.now() };
    }, phase.sampleEvery);
    await page.waitForTimeout(report.durations.observationWallMs);
    entry.components = await page.evaluate(() => __packetSurvivorObserver.stop());
    entry.observerStopAcceptedAt = new Date().toISOString();
    entry.heapAfter = await cdp.send('Runtime.getHeapUsage'); entry.after = await observe(page);
    const s = entry.components.stats, c = entry.components.contactOpportunities;
    check(`${phase.label}:nativeUnfrozenProgress`, !entry.before.clocks.qaFrozen && !entry.after.clocks.qaFrozen && entry.after.clocks.simulationTime > entry.before.clocks.simulationTime);
    check(`${phase.label}:componentAccounting`, s.contacts.calls > 0 && s.contacts.calls === s.contactOpportunityScan.calls && s.contacts.calls === c.resolverCalls &&
      s.normalize.calls === s.reset.calls + s.unpack.calls && s.assign.calls === s.unpack.calls &&
      c.packetLogicalCalls === s.reset.calls + s.unpack.calls && c.packetSweeps === s.canReuse.calls &&
      s.logicalCopy.calls <= s.canReuse.calls && s.sameRoute.calls === s.group.calls - s.firstSurvivorCopy.calls &&
      s.key.calls === s.mapGet.calls + s.mapCreate.calls && s.mapSet.calls === s.divergentSurvivorCopy.calls,
      Object.fromEntries(Object.entries(s).map(([name, stat]) => [name, { calls: stat.calls, sampledCalls: stat.sampledCalls }])));
    check(`${phase.label}:samplingScheduleExact`, Object.values(s).every(stat => stat.sampledCalls === (phase.sampleEvery ? Math.floor(stat.calls / phase.sampleEvery) : 0)));
    check(`${phase.label}:emptyTailAccounting`, c.inputAlreadyDead === 0 && c.packetRoundSequenceErrors === 0 && c.tailBecameNonempty === 0 && c.remainingRoundsAtFirstEmpty === c.emptyPacketLogicalCalls, c);
    if (index === report.schedule.length - 1) {
      entry.emptyCalibration = await page.evaluate(() => {
        const results = [];
        for (const sampleEvery of [0, 64]) {
          __packetSurvivorObserver.reset(sampleEvery);
          for (let i = 0; i < 100_000; i++) {
            const started = __packetSurvivorObserver.begin('empty'); __packetSurvivorObserver.end('empty', started);
          }
          results.push(__packetSurvivorObserver.stop());
        }
        return { scope: 'Empty begin/end overhead after observations; no subtraction or production pacing claim.', results };
      });
    }
    await page.screenshot({ path: path.join(output, `${index}-${phase.label}-actual-after.png`) });
    entry.afterScreenshot = await observe(page); entry.complete = true; entry.endedAt = new Date().toISOString();
    await context.close(); progress(`${phase.label}:closed`);
  }
  report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noProductionSourceChange', report.changedOnDisk.length === 0, report.changedOnDisk);
  check('noConsoleErrors', !report.console.some(message => message.type === 'error'));
  check('noHttpErrorResponses', report.httpErrors.length === 0, report.httpErrors);
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  progress('browser-closed');
}
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded, errors: report.errors }));
if (!report.collectionSucceeded) process.exitCode = 1;
