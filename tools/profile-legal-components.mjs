// Intrusive attribution diagnostic. Its cadence is NOT production performance.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { instrumentPacketComponents } from './experiments/packet-component-instrumentation.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit the exact runtime before component attribution');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const instrumented = instrumentPacketComponents(snapshot.read('src/game.js').toString(), snapshot.read('src/fire-packets.mjs').toString());
const observer = fs.readFileSync(path.join(toolRoot, 'tools/experiments/packet-component-observer.mjs'));
const fixture = fs.readFileSync(path.join(root, 'tools/legal-build-fixture.mjs'));
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `legal-component-profile-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const report = { startedAt: new Date().toISOString(), complete: false, acceptanceEligible: false,
  revision, sourceSha256: snapshot.sha256, servedGameSha256: sha(instrumented.game), servedPacketsSha256: sha(instrumented.packets), fixtureSha256: sha(fixture),
  toolHashes: Object.fromEntries(['tools/profile-legal-components.mjs', 'tools/experiments/packet-component-observer.mjs', 'tools/experiments/packet-component-instrumentation.mjs'].map(file => [file, sha(fs.readFileSync(path.join(toolRoot, file)))])),
  scope: 'Served-only counters and sampled timers around the actual loaded legal-build native combat loop. All logical rounds, damage, RNG and survivor grouping execute. Wrappers/try-finally/counters can prevent inlining and change costs; nested durations overlap. Instrumented cadence is NOT production performance or release acceptance.',
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, cpuThrottlingRate: 1,
  schedule: [{ label: 'counter-only-before', sampleEvery: 0 }, { label: 'sample-one-in-64', sampleEvery: 64 }, { label: 'counter-only-after', sampleEvery: 0 }],
  phaseScope: 'Same evolving native scene, not matched frozen states. Counter-only controls expose call mix without clock calls. Empty calibration retains overhead without subtraction. Original unmodified production CPU profile is separate evidence.',
  phases: [], checks: [], errors: [], console: [], lock,
};
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const progress = phase => { report.phase = phase; save(); console.log(JSON.stringify({ output, phase })); };
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
progress('prepared');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = file === 'src/game.js' ? instrumented.game : file === 'src/fire-packets.mjs' ? instrumented.packets : file === '__diagnostic/packet-component-observer.mjs' ? observer : file === '__legal-build.mjs' ? fixture : snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not in immutable snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
async function observe(page) {
  return page.evaluate(() => {
    const q = __blastlineTest, state = q.getState(), audit = q.projectileAudit();
    return { wallNow: performance.now(), clocks: q.clockAudit(),
      state: { state: state.state, wave: state.wave, waveTime: state.waveTime, bossTime: state.bossTime,
        fireRate: state.fireRate, projectiles: state.projectiles, pierce: state.pierce, troops: state.troops,
        visibleSquad: state.visibleSquad, enemies: state.activeEnemies, bullets: state.bullets,
        boss: state.boss, renderScale: state.renderScale, frenzyTimer: state.frenzyTimer },
      logical: audit.logical, pending: audit.pending, audio: q.audioAudit() };
  });
}
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), customFlags: [], executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium' };
  const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 }), page = await context.newPage();
  page.on('pageerror', error => { report.errors.push(error.stack || error.message); save(); });
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push(`${request.url()}: ${request.failure()?.errorText}`); });
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.console.push({ type: message.type(), text: message.text() }); });
  await installFrameProbe(page);
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn'); report.beforeSetup = await observe(page);
  report.build = await page.evaluate(async () => {
    const core = await import('/src/core.mjs'), { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
    const build = makeLegalAdvancedBuild(core), q = __blastlineTest;
    q.stressScene(); q.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
    q.setUpgradeTiers(build.upgradeTiers); q.setFrenzy(62);
    return { ...build, maximumLines: core.MAX_BUILD_LINES, maximumPicksPerVisit: core.MAX_PICKS_PER_VISIT };
  });
  report.afterSetup = await observe(page);
  check('legalBuildApplied', ['fireRate', 'projectiles', 'pierce', 'troops'].every(key => report.afterSetup.state[key] === report.build.player[key]));
  check('legalPurchaseRules', report.build.lines.length <= report.build.maximumLines && report.build.items <= report.build.itemCap && report.build.purchases.every(p => p.picksThisVisit <= report.build.maximumPicksPerVisit));
  report.warmup = { before: await observe(page), observations: [] }; progress('native-warmup');
  const warmStart = Date.now();
  while (Date.now() - warmStart < 90_000) {
    await page.waitForTimeout(500);
    const clocks = await page.evaluate(() => __blastlineTest.clockAudit()); report.warmup.observations.push(clocks);
    if (clocks.simulationTime - report.warmup.before.clocks.simulationTime >= 6) break;
  }
  report.warmup.after = await observe(page);
  check('loadedNativeWarmupCompleted', report.warmup.after.clocks.simulationTime - report.warmup.before.clocks.simulationTime >= 6);
  for (const phase of report.schedule) {
    const entry = { ...phase, before: await observe(page) }; report.phases.push(entry); progress(phase.label);
    await page.evaluate(sampleEvery => __packetComponentObserver.reset(sampleEvery), phase.sampleEvery);
    entry.frames = await measureFrames(page, 4000);
    entry.components = await page.evaluate(() => __packetComponentObserver.stop());
    entry.after = await observe(page);
    check(`${phase.label}:nativeUnfrozenProgress`, !entry.before.clocks.qaFrozen && !entry.after.clocks.qaFrozen && entry.after.clocks.simulationTime > entry.before.clocks.simulationTime);
    check(`${phase.label}:allUnpacksCopiedAndAllKeysGrouped`, entry.components.stats.unpack.calls > 0 && entry.components.stats.unpack.calls === entry.components.stats.assign.calls && entry.components.stats.key.calls === entry.components.stats.group.calls,
      Object.fromEntries(Object.entries(entry.components.stats).map(([name, stat]) => [name, { calls: stat.calls, sampledCalls: stat.sampledCalls }])));
    check(`${phase.label}:samplingScheduleExact`, Object.values(entry.components.stats).every(stat => stat.sampledCalls === (phase.sampleEvery ? Math.floor(stat.calls / phase.sampleEvery) : 0)));
    progress(`${phase.label}:complete`);
  }
  report.emptyCalibration = await page.evaluate(() => {
    const observer = __packetComponentObserver, results = [];
    for (const sampleEvery of [0, 64]) {
      observer.reset(sampleEvery);
      for (let i = 0; i < 100_000; i++) { const started = observer.begin('empty'); observer.end('empty', started); }
      results.push(observer.stop());
    }
    return { scope: 'Post-measurement empty begin/end loop; retains clock/counter overhead, no cost subtraction.', results };
  });
  await page.screenshot({ path: path.join(output, 'actual-instrumented-legal-after.png') });
  report.final = await observe(page); report.complete = true; await context.close();
} catch (error) { report.errors.push(error.stack || error.message); }
finally {
  if (browser) await browser.close(); await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noConsoleErrors', !report.console.some(message => message.type === 'error'));
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  progress('browser-closed');
}
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded, errors: report.errors }));
if (!report.collectionSucceeded) process.exitCode = 1;
