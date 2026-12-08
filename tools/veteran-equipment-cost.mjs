// Complete-scene frozen-render A/B/B/A diagnostic. No production layer is omitted.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { analyzeTrace } from './cpu-profile-analysis.mjs';

const lock = process.env.BLASTLINE_BROWSER_LOCK || path.join(os.tmpdir(), 'blastline-browser.lock');
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const refs = { baseline: process.env.BLASTLINE_BASELINE_REF, candidate: process.env.BLASTLINE_CANDIDATE_REF };
if (!refs.baseline || !refs.candidate) throw Error('Explicit baseline and candidate commit refs are required');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const runtimeRoots = ['index.html', 'styles.css', 'src', 'assets/blastline', 'assets/favicon.svg', 'assets/portrait.webp'];
const sources = {};
for (const [variant, ref] of Object.entries(refs)) {
  const revision = git('rev-parse', '--verify', ref + '^{commit}');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-veteran-' + variant + '-'));
  const archive = execFileSync('git', ['archive', revision, ...runtimeRoots], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', directory], { input: archive });
  const snapshot = captureRuntimeSnapshot(directory, runtimeRoots);
  if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Archived runtime mismatch: ' + variant);
  sources[variant] = { revision, directory, snapshot };
}
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  'veteran-equipment-cost-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + sources.candidate.revision.slice(0, 12));
fs.mkdirSync(output, { recursive: true });
const schedule = [
  { label: 'portrait', viewport: { width: 390, height: 844 } },
  { label: 'landscape', viewport: { width: 1365, height: 768 } },
].flatMap(view => ['baseline', 'candidate', 'candidate', 'baseline'].map((variant, pairIndex) => ({ ...view, variant, pairIndex })));
const report = {
  startedAt: new Date().toISOString(), complete: false, acceptanceEligible: false, lock,
  scope: 'Full production renderer with sixty actual veteran bodies,180 enemies,phase-three boss,real projectiles and warnings. A/B/B/A at both required viewports. Combat is deliberately frozen to compare identical prepared geometry; ambient animation continues. This is an art-cost diagnostic, not natural play, native simulation profiling, or release acceptance.',
  comparisonLimits: 'Each trial records separate untraced and traced cadence windows; the latter includes Chrome tracing overhead. Neither window is release-equivalent because frozen simulation excludes live update/collision work. Startup records include browser scheduling and cold context/network work; paired values are observations, not a universal startup budget. Post-GC JS heap and prepared image-pixel counts do not measure total ImageBitmap/GPU/native graphics memory.',
  toolSha256: hash(fs.readFileSync(fileURLToPath(import.meta.url))),
  helpers: Object.fromEntries(['tools/browser-metrics.mjs', 'tools/validation-snapshot.mjs', 'tools/cpu-profile-analysis.mjs'].map(file => [file, hash(fs.readFileSync(path.join(toolRoot, file)))])),
  sources: Object.fromEntries(Object.entries(sources).map(([variant, entry]) => [variant, { revision: entry.revision, runtimeSha256: entry.snapshot.sha256 }])),
  cpuThrottle: 4, deviceScaleFactor: 1, sampleMs: 4000, untracedSampleMs: 4000, warmupMs: 350,
  schedule, trials: [], checks: [], errors: [], httpErrors: [], console: [],
};
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => { report.checks.push({ name, pass: Boolean(pass), details }); save(); };
const progress = phase => { report.phase = phase; report.updatedAt = new Date().toISOString(); save(); console.log(JSON.stringify({ output, phase })); };
report.runtimeDiffPaths = git('diff', '--name-only', sources.baseline.revision, sources.candidate.revision, '--', 'index.html', 'styles.css', 'src', 'assets').split('\n').filter(Boolean);
fs.writeFileSync(path.join(output, 'runtime-diff.patch'), git('diff', sources.baseline.revision, sources.candidate.revision, '--', 'index.html', 'styles.css', 'src', 'assets') + '\n');
for (const [variant, entry] of Object.entries(sources)) fs.writeFileSync(path.join(output, 'runtime-manifest-' + variant + '.json'),
  JSON.stringify({ revision: entry.revision, sha256: entry.snapshot.sha256, files: entry.snapshot.manifest }) + '\n');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
for (const entry of Object.values(sources)) {
  entry.server = http.createServer((request, response) => {
    const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
    const data = entry.snapshot.read(file);
    response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data || 'Absent from immutable runtime');
  });
  await new Promise(resolve => entry.server.listen(0, '127.0.0.1', resolve));
}
const observe = page => page.evaluate(() => {
  const q = __blastlineTest, state = q.getState(), audit = q.projectileAudit();
  return { state, clocks: q.clockAudit(), equipment: q.veteranEquipmentAudit?.() || null, surfaces: q.surfaceAudit(),
    logical: audit.logical, pending: audit.pending,
    renderFixture: { boss: audit.boss,
      enemies: audit.enemies.map(enemy => [enemy.type, enemy.x, enemy.y, enemy.hp, enemy.shield, enemy.dead, enemy.charmed]),
      bullets: audit.bullets.map(bullet => [bullet.x, bullet.y, bullet.previousX, bullet.previousY,
        bullet.originX, bullet.originY, bullet.vx, bullet.vy, bullet.kind, bullet.radius, bullet.power,
        bullet.logicalMultiplicity, bullet.criticalCount, bullet.shooter, bullet.barrel]),
      muzzle: audit.muzzle, warnings: state.telegraphs },
    packetHistogram: audit.bullets.reduce((values, bullet) => {
      const count = bullet.logicalMultiplicity || 1; values[count] = (values[count] || 0) + 1; return values;
    }, {}),
    canvas: { width: document.querySelector('#game').width, height: document.querySelector('#game').height,
      attributes: document.querySelector('#game').getContext('2d').getContextAttributes(),
      domCanvasCount: document.querySelectorAll('canvas').length },
  };
});
async function traceEnd(cdp, filename) {
  const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await complete, chunks = [];
  while (true) {
    const chunk = await cdp.send('IO.read', { handle: stream });
    chunks.push(Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8'));
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  fs.writeFileSync(filename, Buffer.concat(chunks));
}
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  report.systemInfo = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const [index, trial] of schedule.entries()) {
    const source = sources[trial.variant], entry = { index, ...trial, startedAt: new Date().toISOString(), complete: false };
    report.trials.push(entry); progress('trial-' + index + '-setup');
    const context = await browser.newContext({ viewport: trial.viewport, deviceScaleFactor: 1 }), page = await context.newPage();
    page.on('pageerror', error => report.errors.push({ index, kind: 'page', message: error.stack || error.message }));
    page.on('requestfailed', request => {
      if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ index, kind: 'request', url: request.url(), error: request.failure()?.errorText });
    });
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ index, url: response.url(), status: response.status() }); });
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.console.push({ index, type: message.type(), text: message.text() }); });
    await installFrameProbe(page);
    const startup = Date.now();
    await page.goto('http://127.0.0.1:' + source.server.address().port + '/?qa=1');
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    entry.startupObservedWallMs = Date.now() - startup;
    entry.startupPageClockMs = await page.evaluate(() => performance.now());
    await page.click('#playBtn');
    entry.fixture = await page.evaluate(() => {
      const q = __blastlineTest;
      q.stressScene(); const veterans = q.setVeterans(90);
      q.freeze(true); q.setWaveTime(.2); const emitted = q.fireNow(); q.drawAtInterpolation(1);
      const label = document.createElement('div');
      label.textContent = 'DIAGNOSTIC · FROZEN COMBAT · ALL RENDER LAYERS';
      label.style.cssText = 'position:fixed;bottom:5px;left:5px;z-index:99999;padding:4px;background:#421d29;color:#fff;font:10px system-ui;pointer-events:none';
      document.body.append(label);
      return { veterans, emitted };
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    entry.heapAfterStartupGc = await cdp.send('Runtime.getHeapUsage');
    entry.before = await observe(page);
    entry.fixtureSha256 = hash(JSON.stringify(entry.before.renderFixture));
    const firstMatchingViewport = report.trials.find(previous => previous !== entry && previous.label === entry.label && previous.fixtureSha256);
    check('trial-' + index + '-same-frozen-geometry', !firstMatchingViewport || entry.fixtureSha256 === firstMatchingViewport.fixtureSha256,
      { actual: entry.fixtureSha256, counterpart: firstMatchingViewport?.fixtureSha256 || null });
    check('trial-' + index + '-sixty-veterans', entry.before.state.visibleSquad === 60 && entry.fixture.veterans === 90,
      { visible: entry.before.state.visibleSquad, veterans: entry.fixture.veterans });
    check('trial-' + index + '-complete-stress-fixture', entry.before.state.activeEnemies === 180 && entry.before.state.boss?.phase === 3 && entry.before.state.telegraphs.length >= 2 && entry.before.state.bullets > 0,
      { enemies: entry.before.state.activeEnemies, boss: entry.before.state.boss, warnings: entry.before.state.telegraphs.length, bullets: entry.before.state.bullets });
    check('trial-' + index + '-bounded-equipment', trial.variant === 'baseline' ? entry.before.equipment === null
      : entry.before.equipment?.surfaces === 112 && entry.before.equipment?.pixels <= 4_000_000, entry.before.equipment);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.cpuThrottle });
    await page.waitForTimeout(report.warmupMs);
    entry.untracedStartedAt = new Date().toISOString(); progress('trial-' + index + '-untraced-cadence');
    entry.untracedFrames = await measureFrames(page, report.untracedSampleMs);
    entry.untracedFrames.collectedDuringTracing = false;
    entry.untracedEndedAt = new Date().toISOString();
    check('trial-' + index + '-untraced-complete-render-every-callback', entry.untracedFrames.raf.samples > 0 &&
      entry.untracedFrames.drawTimestamps.length === entry.untracedFrames.rafTimestamps.length,
      { raf: entry.untracedFrames.rafTimestamps.length, draw: entry.untracedFrames.drawTimestamps.length });
    entry.sampleStartedAt = new Date().toISOString(); progress('trial-' + index + '-traced-cadence');
    await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8',
      transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
    entry.frames = await measureFrames(page, report.sampleMs);
    entry.frames.collectedDuringTracing = true;
    entry.traceFile = 'trial-' + index + '-' + trial.label + '-' + trial.variant + '-trace.json.gz';
    await traceEnd(cdp, path.join(output, entry.traceFile));
    entry.sampleEndedAt = new Date().toISOString();
    entry.after = await observe(page);
    check('trial-' + index + '-frozen-combat', entry.before.clocks.qaFrozen && entry.after.clocks.qaFrozen &&
      entry.before.clocks.simulationTime === entry.after.clocks.simulationTime, { before: entry.before.clocks, after: entry.after.clocks });
    check('trial-' + index + '-same-population', ['visibleSquad', 'activeEnemies', 'bullets', 'enemyBullets', 'particles'].every(key => entry.before.state[key] === entry.after.state[key]));
    check('trial-' + index + '-complete-render-every-callback', entry.frames.raf.samples > 0 && entry.frames.drawTimestamps.length === entry.frames.rafTimestamps.length,
      { raf: entry.frames.rafTimestamps.length, draw: entry.frames.drawTimestamps.length });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    entry.screenshot = 'trial-' + index + '-' + trial.label + '-' + trial.variant + '.png';
    await page.screenshot({ path: path.join(output, entry.screenshot) });
    await context.close(); entry.complete = true; entry.closedAt = new Date().toISOString(); progress('trial-' + index + '-closed');
  }
  report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close();
  for (const source of Object.values(sources)) await new Promise(resolve => source.server.close(resolve));
  report.browserClosedAt = new Date().toISOString(); progress('browser-closed');
}
for (const entry of report.trials) if (entry.traceFile) {
  const analysis = analyzeTrace(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(output, entry.traceFile))).toString()));
  entry.traceHighlights = analysis.timings.filter(row => /FinalizeFrame|Snapshot|FireAnimationFrame|RasterTask/.test(row.event));
}
check('no-unexpected-browser-errors', !report.errors.length && !report.httpErrors.length && !report.console.some(message => message.type === 'error'));
check('all-eight-trials-complete', report.trials.length === 8 && report.trials.every(trial => trial.complete));
report.collectionSucceeded = report.complete && report.checks.every(item => item.pass);
report.endedAt = new Date().toISOString(); progress('analysis-complete');
for (const source of Object.values(sources)) fs.rmSync(source.directory, { recursive: true, force: true });
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded,
  trials: report.trials.map(entry => ({ index: entry.index, variant: entry.variant, viewport: entry.label,
    untracedP95: entry.untracedFrames?.rendered.p95, tracedP95: entry.frames?.rendered.p95, startupObservedWallMs: entry.startupObservedWallMs, heap: entry.heapAfterStartupGc, equipment: entry.before?.equipment,
    traceHighlights: entry.traceHighlights })),
  failures: report.checks.filter(item => !item.pass), errors: report.errors }));
if (!report.collectionSucceeded) process.exitCode = 1;

