// Targeted, reproducible before/after renderer comparison. The before revision
// supplies src/game.js; all other files must be unchanged across the comparison.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const beforeRef = execFileSync('git', ['rev-parse', process.argv[2] || 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const before = execFileSync('git', ['show', `${beforeRef}:src/game.js`], { cwd: root, encoding: 'utf8' });
const after = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8');
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `fence-${Date.now()}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const parts = url.pathname.replace(/^\/+/, '').split('/');
  const variant = ['before', 'after'].includes(parts[0]) ? parts.shift() : 'after';
  const relative = parts.join('/') || 'index.html';
  const target = path.resolve(root, relative);
  if (!target.startsWith(`${root}/`)) return response.writeHead(403).end();
  if (relative === 'src/game.js') return response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }).end(variant === 'before' ? before : after);
  fs.readFile(target, (error, data) => {
    response.writeHead(error ? 404 : 200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(error ? error.message : data);
  });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = { beforeRef, browser: browser.version(), sourceHashes: { before: crypto.createHash('sha256').update(before).digest('hex'), after: crypto.createHash('sha256').update(after).digest('hex') }, trials: [], errors: [], notes: 'Same seed909 stress fixture, real rendering, no render skip, no population reduction. Microbenchmarks are diagnostic only; separate8s4x actual-draw samples retain every interval.' };
try {
  for (let round = 0; round < 3; round += 1) {
    for (const variant of round % 2 ? ['after', 'before'] : ['before', 'after']) {
      const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(`${variant}: ${error.message}`));
      await installFrameProbe(page);
      await page.goto(`${base}/${variant}/?qa=1`);
      await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
      await page.click('#playBtn');
      await page.evaluate(() => { __blastlineTest.stressScene(); __blastlineTest.freeze(true); __blastlineTest.advance(4); });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      // Identical frozen state makes the compound-path cost comparable. This
      // diagnostic is not used as a frame-pacing acceptance result.
      const layers = await page.evaluate(() => __blastlineTest.benchmarkLayers(24));
      const trial = { round, variant, layers };
      if (round === 0) {
        await page.evaluate(() => { __blastlineTest.stressScene(); __blastlineTest.freeze(false); });
        await page.waitForTimeout(1000);
        trial.actualFrames = await measureFrames(page, 8000);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await page.goto(`${base}/${variant}/?capture=horde`);
        await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
        await page.screenshot({ path: path.join(output, `${variant}-horde.png`) });
      }
      report.trials.push(trial);
      await context.close();
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.writeFileSync(path.join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ output, errors: report.errors, trials: report.trials.map(trial => ({ round: trial.round, variant: trial.variant, environmentMs: trial.layers.environmentMotion, drawP95: trial.actualFrames?.rendered.p95, over50: trial.actualFrames?.rendered.over50 })) }, null, 2));
if (report.errors.length) process.exitCode = 1;
