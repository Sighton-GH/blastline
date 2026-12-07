// DIAGNOSTIC ONLY: same fixed scene, alternating canonical vector lamp artwork
// and cached artwork. Simulation is frozen; no sample satisfies acceptance.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { loadRejectedLampExperiment } from './lamp-experiment-fixture.mjs';
import { summarizeIntervals } from './browser-metrics.mjs';
import { analyzeTrace } from './cpu-profile-analysis.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { metadata, after: snapshot } = loadRejectedLampExperiment(root);
const revision = metadata.prototypeRevision;
const matchesRevision = snapshot.sha256 === metadata.prototypeRuntimeSha256;
let game = snapshot.read('src/game.js').toString();
const importTarget = "import { createLampSpriteCache } from './lamp-sprites.mjs';";
const callTarget = 'lampSprites.draw(target, p.x, p.y, projectedPixels(sceneProjection, y, 1), -side);';
const functionBoundary = 'function drawStaticEnvironment(target) {';
if (![importTarget, callTarget, functionBoundary].every(target => game.includes(target))) throw new Error('Lamp diagnostic source anchors changed; inspect before instrumenting');
game = game.replace(importTarget, "import { createLampSpriteCache, drawVectorLamp } from './lamp-sprites.mjs';")
  .replace(callTarget, "if (globalThis.__lampDiagnosticVector) drawVectorLamp(target, p.x, p.y, projectedPixels(sceneProjection, y, 1), -side); else " + callTarget)
  .replace(functionBoundary, `const diagnosticFurniture = drawBridgeFurniture;
drawBridgeFurniture = function(target) {
  const start = performance.now();
  diagnosticFurniture(target);
  if (globalThis.__lampFurnitureTimes) globalThis.__lampFurnitureTimes.push(performance.now() - start);
};
${functionBoundary}`);
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `lamp-alternating-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).replace(/^\/+/, '');
  const data = relative === 'src/game.js' ? game : snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not present in the frozen runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = {
  generatedAt: new Date().toISOString(), revision, runtimeMatchesArchivedPrototypeBeforeInstrumentation: matchesRevision, archivedExperiment: metadata, runnerRevision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  acceptanceEligible: false, simulationFrozen: true, ambientAnimationContinues: true,
  warning: 'DIAGNOSTIC ONLY. Frozen simulation with injected same-page vector/cache dispatch and measured furniture submission. Frame cadence is not an acceptance sample. Canvas finalization events remain inclusive.',
  sourceSnapshot: { servedFrozenRuntime: true, sha256: snapshot.sha256, files: snapshot.manifest },
  instrumentedGameSha256: crypto.createHash('sha256').update(game).digest('hex'),
  browser: browser.version(), executablePath: process.env.BLASTLINE_CHROMIUM_PATH || null,
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, cpuThrottlingRate: 4,
  trials: [], errors: [],
};
try {
  const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.stack || error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn');
  report.startState = await page.evaluate(() => {
    __blastlineTest.stressScene(); __blastlineTest.freeze(true); __blastlineTest.advance(12);
    const label = document.createElement('div'); label.id = 'lampDiagnosticLabel';
    label.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:999999;padding:8px;background:#701b25;color:#fff;font:bold 12px system-ui;pointer-events:none';
    document.body.append(label);
    return __blastlineTest.getState();
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(1000);
  for (const [index, mode] of ['vector', 'cached', 'cached', 'vector', 'vector', 'cached'].entries()) {
    await page.evaluate(mode => {
      globalThis.__lampDiagnosticVector = mode === 'vector';
      document.querySelector('#lampDiagnosticLabel').textContent = `DIAGNOSTIC · FROZEN SIMULATION · ${mode.toUpperCase()} LAMP ARTWORK`;
    }, mode);
    await page.waitForTimeout(300);
    await page.evaluate(() => { globalThis.__lampFurnitureTimes = []; });
    await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8', transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
    await page.waitForTimeout(2000);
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
    const bytes = Buffer.concat(chunks);
    const filename = `${String(index).padStart(2, '0')}-${mode}`;
    fs.writeFileSync(path.join(output, `${filename}-trace.json.gz`), bytes);
    const analysis = analyzeTrace(JSON.parse(zlib.gunzipSync(bytes).toString()));
    const furnitureSamples = await page.evaluate(() => { const values = __lampFurnitureTimes; globalThis.__lampFurnitureTimes = null; return values; });
    const state = await page.evaluate(() => __blastlineTest.getState());
    report.trials.push({ index, mode, acceptanceEligible: false, furnitureSubmission: summarizeIntervals(furnitureSamples), state, traceHighlights: analysis.timings.filter(row => /FinalizeFrame|Snapshot|FireAnimationFrame|RasterTask/.test(row.event)) });
    if (index < 2) await page.screenshot({ path: path.join(output, `${filename}-diagnostic.png`) });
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
console.log(JSON.stringify({ output, errors: report.errors, trials: report.trials.map(({ index, mode, furnitureSubmission, traceHighlights }) => ({ index, mode, furnitureMedian: furnitureSubmission.p50, furnitureP95: furnitureSubmission.p95, trace: traceHighlights.map(row => ({ ...row, meanMs: row.totalMs / row.count })) })) }, null, 2));
if (report.errors.length) process.exitCode = 1;
