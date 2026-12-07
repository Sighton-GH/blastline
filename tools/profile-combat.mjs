import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';
import { analyzeCpuProfile, analyzeTrace } from './cpu-profile-analysis.mjs';

const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(root);
const matchesRevision = snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `profile-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}${matchesRevision ? '' : '-dirty'}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname).replace(/^\/+/, '');
  const data = snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not present in the captured runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = {
  generatedAt: new Date().toISOString(), revision, runtimeMatchesRevision: matchesRevision,
  scope: 'Eight-second live 4x stress timing, followed by separate CPU sampling and Chrome main/raster/compositor tracing. Diagnostic, not full stress/soak acceptance.',
  sourceSnapshot: { capturedAt: snapshot.capturedAt, sha256: snapshot.sha256, servedFrozenRuntime: true, files: snapshot.manifest },
  profilerToolSha256: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  browser: { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium' },
  environment: { platform: os.platform(), arch: os.arch(), cpus: [...new Set(os.cpus().map(cpu => cpu.model))], logicalCpus: os.cpus().length, totalMemory: os.totalmem() },
  errors: [],
};
try {
  const browserCdp = await browser.newBrowserCDPSession();
  report.systemInfo = await browserCdp.send('SystemInfo.getInfo').catch(error => ({ unavailable: error.message }));
  const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.stack || error.message));
  page.on('console', message => { if (message.type() === 'error') report.errors.push(`console: ${message.text()}`); });
  await installFrameProbe(page);
  await page.goto(`${base}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn');
  await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
  report.stressStart = await page.evaluate(() => __blastlineTest.stressScene());
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(1000);
  report.frames = await measureFrames(page, 8000);
  report.cpuStart = await page.evaluate(() => __blastlineTest.getState());
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  await page.waitForTimeout(3000);
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.send('Profiler.disable');
  fs.writeFileSync(path.join(output, 'cpu-profile.json'), `${JSON.stringify(profile)}\n`);
  const analysis = analyzeCpuProfile(profile);
  fs.writeFileSync(path.join(output, 'cpu-analysis.json'), `${JSON.stringify(analysis, null, 2)}\n`);
  report.topCpuFunctions = analysis.functions.slice(0, 35);
  report.traceStart = await page.evaluate(() => __blastlineTest.getState());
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
  const traceBytes = Buffer.concat(chunks);
  fs.writeFileSync(path.join(output, 'chrome-trace.json.gz'), traceBytes);
  const traceAnalysis = analyzeTrace(JSON.parse(zlib.gunzipSync(traceBytes).toString()));
  fs.writeFileSync(path.join(output, 'trace-analysis.json'), `${JSON.stringify(traceAnalysis, null, 2)}\n`);
  report.topTraceEvents = traceAnalysis.timings.slice(0, 50);
  report.finalState = await page.evaluate(() => __blastlineTest.getState());
  report.audio = await page.evaluate(() => __blastlineTest.audioAudit?.() || null);
  report.heap = await cdp.send('Runtime.getHeapUsage');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.screenshot({ path: path.join(output, 'stress.png') });
  await context.close();
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.sourceSnapshot.changedOnDiskDuringRun = snapshot.changedFiles();
  fs.writeFileSync(path.join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ output, errors: report.errors, renderedP95: report.frames?.rendered.p95, renderedOver50: report.frames?.rendered.over50, drawRatio: report.frames?.renderedPerRaf, topCpuFunctions: report.topCpuFunctions?.slice(0, 15), topTraceEvents: report.topTraceEvents?.slice(0, 20) }, null, 2));
if (report.errors.length) process.exitCode = 1;
