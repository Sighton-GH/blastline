import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { analyzeTrace } from './cpu-profile-analysis.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const beforeRef = execFileSync('git', ['rev-parse', process.argv[2] || '10f8ad1'], { cwd: root, encoding: 'utf8' }).trim();
const pixelsOnly = process.argv.includes('--pixels-only');
const snapshot = captureRuntimeSnapshot(root);
const beforeFiles = new Map(['src/game.js', 'src/actor-render.mjs'].map(file => [file, execFileSync('git', ['show', `${beforeRef}:${file}`], { cwd: root, maxBuffer: 2 * 1024 * 1024 })]));
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `bitmaps-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const parts = decodeURIComponent(url.pathname).replace(/^\/+/, '').split('/');
  const variant = ['before', 'after'].includes(parts[0]) ? parts.shift() : 'after';
  const relative = parts.join('/') || 'index.html';
  const data = variant === 'before' && beforeFiles.has(relative) ? beforeFiles.get(relative) : snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not present in the frozen runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = {
  generatedAt: new Date().toISOString(), beforeRef, browser: browser.version(),
  scope: pixelsOnly ? 'Immutable source-image pixel comparison only, including specialist identities and unsupported-API fallback. No performance claim.' : 'Immutable source-image experiment: paired eight-second 4x stress timing, separate Chrome trace windows, deterministic frozen pixel comparison and unsupported-API fallback. Not full acceptance.',
  sourceSnapshot: { servedFrozenRuntime: true, sha256: snapshot.sha256, files: snapshot.manifest },
  beforeOverrideSha256: Object.fromEntries([...beforeFiles].map(([file, data]) => [file, crypto.createHash('sha256').update(data).digest('hex')])),
  trials: [], captures: [], errors: [],
};
const imageData = {};
const ready = async page => {
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
try {
  for (const variant of pixelsOnly ? [] : ['before', 'after']) {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(`${variant}: ${error.message}`));
    await installFrameProbe(page);
    const started = Date.now();
    await page.goto(`${base}/${variant}/?qa=1`);
    await ready(page);
    const readyMs = Date.now() - started;
    await page.click('#playBtn');
    await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
    await page.evaluate(() => __blastlineTest.stressScene());
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(1000);
    const frames = await measureFrames(page, 8000);
    await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8', transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
    await page.waitForTimeout(3000);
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
    fs.writeFileSync(path.join(output, `${variant}-chrome-trace.json.gz`), bytes);
    const trace = analyzeTrace(JSON.parse(zlib.gunzipSync(bytes).toString()));
    fs.writeFileSync(path.join(output, `${variant}-trace-analysis.json`), `${JSON.stringify(trace, null, 2)}\n`);
    const surfaceAudit = await page.evaluate(() => __blastlineTest.surfaceAudit?.() || null);
    const heap = await cdp.send('Runtime.getHeapUsage');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.screenshot({ path: path.join(output, `${variant}-live-stress.png`) });
    if (variant === 'after') {
      await page.setViewportSize({ width: 390, height: 844 });
      await ready(page);
      await page.screenshot({ path: path.join(output, 'after-resized-stress.png') });
      report.resizeAudit = await page.evaluate(() => __blastlineTest.surfaceAudit());
    }
    report.trials.push({ variant, readyMs, frames, surfaceAudit, heap, traceHighlights: trace.timings.filter(row => /FinalizeFrame|Snapshot|FireAnimationFrame|RasterTask/.test(row.event)) });
    await context.close();
  }

  // The real rAF scheduler still runs. A constant animation timestamp freezes
  // ambient water/light phases solely for paired pixels; timing contexts above
  // use native timestamps and ordinary simulation without this fixture.
  for (const [label, viewport, mode] of [
    ['landscape-horde', { width: 1365, height: 768 }, 'horde'],
    ['portrait-horde', { width: 390, height: 844 }, 'horde'],
    ['landscape-boss', { width: 1365, height: 768 }, 'boss-phase-3'],
    ['landscape-identities', { width: 1365, height: 768 }, 'horde'],
  ]) for (const variant of ['before', 'after']) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(`${variant}-${label}: ${error.message}`));
    await page.addInitScript(() => { const native = requestAnimationFrame.bind(window); window.requestAnimationFrame = callback => native(() => callback(1000)); });
    await page.goto(`${base}/${variant}/?capture=${mode}`);
    await ready(page);
    if (label === 'landscape-identities') {
      await page.evaluate(() => {
        __blastlineTest.combatFixture({ player: { troops: 3 }, enemies: [
          { type: 'sprinter', lane: 0, x: -.58, y: .76 },
          { type: 'reflector', lane: 1, x: 0, y: .76 },
          { type: 'reflector', lane: 2, x: .58, y: .76, reflectedOnce: true },
          { type: 'swarmer', lane: 1, x: 0, y: .54 },
        ] });
        __blastlineTest.drawAtInterpolation(1);
      });
      await ready(page);
    }
    await page.screenshot({ path: path.join(output, `${variant}-${label}.png`) });
    imageData[`${variant}-${label}`] = await page.locator('#game').evaluate(canvas => canvas.toDataURL());
    report.captures.push({ variant, label, viewport, state: await page.evaluate(() => __blastlineTest.getState()), surfaces: await page.evaluate(() => __blastlineTest.surfaceAudit?.() || null) });
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => { globalThis.createImageBitmap = undefined; const native = requestAnimationFrame.bind(window); window.requestAnimationFrame = callback => native(() => callback(1000)); });
  await page.goto(`${base}/after/?capture=horde`);
  await ready(page);
  await page.screenshot({ path: path.join(output, 'fallback-landscape-horde.png') });
  imageData['fallback-landscape-horde'] = await page.locator('#game').evaluate(canvas => canvas.toDataURL());
  report.fallbackAudit = await page.evaluate(() => __blastlineTest.surfaceAudit());
  report.pixelComparisons = await page.evaluate(async images => {
    async function pixels(data) {
      const image = new Image(); image.src = data; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const result = [];
    for (const [before, after] of [
      ['before-landscape-horde', 'after-landscape-horde'], ['before-portrait-horde', 'after-portrait-horde'],
      ['before-landscape-boss', 'after-landscape-boss'], ['before-landscape-horde', 'fallback-landscape-horde'],
      ['before-landscape-identities', 'after-landscape-identities'],
    ]) {
      const a = await pixels(images[before]); const b = await pixels(images[after]);
      let changedPixels = 0; let maxChannelDifference = 0; let absoluteDifference = 0;
      for (let offset = 0; offset < a.length; offset += 4) {
        let changed = false;
        for (let channel = 0; channel < 4; channel += 1) {
          const delta = Math.abs(a[offset + channel] - b[offset + channel]);
          if (delta) changed = true;
          maxChannelDifference = Math.max(maxChannelDifference, delta); absoluteDifference += delta;
        }
        if (changed) changedPixels += 1;
      }
      result.push({ before, after, changedPixels, totalPixels: a.length / 4, maxChannelDifference, meanChannelDifference: absoluteDifference / a.length });
    }
    return result;
  }, imageData);
  await context.close();
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.writeFileSync(path.join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ output, errors: report.errors, trials: report.trials.map(({ variant, frames, surfaceAudit, traceHighlights, readyMs }) => ({ variant, readyMs, renderedP95: frames.rendered.p95, over50: frames.rendered.over50, surfaceAudit, traceHighlights })), pixelComparisons: report.pixelComparisons, fallback: report.fallbackAudit }, null, 2));
if (report.errors.length) process.exitCode = 1;
