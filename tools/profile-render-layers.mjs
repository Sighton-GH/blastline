// DIAGNOSTIC ONLY. Intentionally omits named render layers to attribute cost.
// These samples must never be used to satisfy gameplay/performance acceptance.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { analyzeTrace } from './cpu-profile-analysis.mjs';

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(root);
const matchesRevision = snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
const layers = {
  enemies: 'drawEnemies', furniture: 'drawBridgeFurniture', player: 'drawPlayer',
  playerProjectiles: 'drawPlayerBullets', hostileProjectiles: 'drawEnemyBullets',
  effects: 'drawEffects', environmentMotion: 'drawDynamicEnvironment',
};
let instrumented = snapshot.read('src/game.js').toString();
for (const [layer, functionName] of Object.entries(layers)) {
  const pattern = new RegExp(`function ${functionName}\\([^)]*\\) \\{`);
  if (!pattern.test(instrumented)) throw new Error(`Diagnostic cannot find production renderer ${functionName}`);
  instrumented = instrumented.replace(pattern, match => `${match}\n  if (globalThis.__blastlineSuppressedLayer === '${layer}') return; // DIAGNOSTIC ONLY`);
}
const backgroundCall = 'ctx.drawImage(environmentSnapshot.current() || environmentCanvas, 0, 0, W, H);';
const backdropCall = instrumented.includes('  drawEnvironmentBackdrop();') ? '  drawEnvironmentBackdrop();' : backgroundCall;
if (!instrumented.includes(backdropCall)) throw new Error('Diagnostic cannot identify the static background draw');
instrumented = instrumented.replace(backdropCall, `if (globalThis.__blastlineSuppressedLayer !== 'background') ${backdropCall.trim()} // DIAGNOSTIC ONLY`);
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `layer-diagnostic-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}${matchesRevision ? '' : '-dirty'}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).replace(/^\/+/, '');
  const data = relative === 'src/game.js' ? instrumented : snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not present in the captured runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = {
  generatedAt: new Date().toISOString(), revision, runtimeMatchesRevisionBeforeDiagnosticInstrumentation: matchesRevision,
  acceptanceEligible: false, simulationFrozen: true,
  warning: 'DIAGNOSTIC ONLY: production render layers are intentionally suppressed one at a time. No sample, including complete controls, is release-equivalent because simulation is frozen. Do not use these numbers for acceptance.',
  sourceSnapshot: { servedFrozenRuntime: true, sha256: snapshot.sha256, files: snapshot.manifest },
  instrumentedGameSha256: crypto.createHash('sha256').update(instrumented).digest('hex'),
  browser: browser.version(), executablePath: process.env.BLASTLINE_CHROMIUM_PATH || null,
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, cpuThrottlingRate: 4,
  sampleDurationsMs: { warmup: 250, cadence: 1500, trace: 1500 },
  layerDependencies: { environmentMotion: ['furniture'], enemies: ['ordinaryEnemies', 'boss'] },
  ambientAnimationContinues: true, trials: [], errors: [],
};
try {
  const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.stack || error.message));
  await installFrameProbe(page);
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn');
  report.frozenFixture = await page.evaluate(() => {
    __blastlineTest.stressScene(); __blastlineTest.freeze(true); __blastlineTest.advance(12);
    const label = document.createElement('div'); label.id = 'layerDiagnosticLabel';
    label.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:999999;padding:8px;background:#701b25;color:#fff;font:bold 12px system-ui;pointer-events:none';
    document.body.append(label);
    return __blastlineTest.getState();
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const cases = ['complete', 'enemies', 'furniture', 'complete', 'player', 'playerProjectiles', 'hostileProjectiles', 'effects', 'background', 'environmentMotion', 'complete'];
  for (let index = 0; index < cases.length; index += 1) {
    const suppressed = cases[index];
    await page.evaluate(layer => {
      globalThis.__blastlineSuppressedLayer = layer === 'complete' ? null : layer;
      document.querySelector('#layerDiagnosticLabel').textContent = `DIAGNOSTIC · FROZEN SIMULATION · ${layer === 'complete' ? 'COMPLETE RENDER CONTROL' : `${layer.toUpperCase()} LAYER OMITTED`}`;
    }, suppressed);
    await page.waitForTimeout(250);
    const frames = await measureFrames(page, 1500);
    await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8', transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
    await page.waitForTimeout(1500);
    const completed = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.end');
    const { stream } = await completed;
    const chunks = [];
    while (true) {
      const chunk = await cdp.send('IO.read', { handle: stream });
      chunks.push(Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8'));
      if (chunk.eof) break;
    }
    await cdp.send('IO.close', { handle: stream });
    const trace = Buffer.concat(chunks);
    const name = `${String(index).padStart(2, '0')}-${suppressed}`;
    fs.writeFileSync(path.join(output, `${name}-trace.json.gz`), trace);
    const analysis = analyzeTrace(JSON.parse(zlib.gunzipSync(trace).toString()));
    const highlights = analysis.timings.filter(row => /FinalizeFrame|Snapshot|FireAnimationFrame|RasterTask/.test(row.event));
    report.trials.push({ index, suppressed: suppressed === 'complete' ? null : suppressed, acceptanceEligible: false, cadenceAvailable: suppressed !== 'background', cadenceNote: suppressed === 'background' ? 'The independent production draw probe observes the full-canvas background draw. Omitting that layer removes the probe boundary, so draw cadence is unavailable; retain only trace attribution for this case.' : 'Independent full-canvas background draw boundary.', frames, traceHighlights: highlights });
    if (suppressed === 'complete' && (index === 0 || index === cases.length - 1)) await page.screenshot({ path: path.join(output, `${name}-diagnostic.png`) });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  report.finalState = await page.evaluate(() => __blastlineTest.getState());
  await context.close();
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.writeFileSync(path.join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ output, acceptanceEligible: false, errors: report.errors, trials: report.trials.map(({ index, suppressed, frames, traceHighlights, cadenceAvailable }) => ({ index, suppressed, diagnosticDrawP95: cadenceAvailable ? frames.rendered.p95 : null, traceHighlights: traceHighlights.map(row => ({ ...row, meanMs: row.totalMs / row.count })) })) }, null, 2));
if (report.errors.length) process.exitCode = 1;
