import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot } from './validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from './browser-metrics.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const beforeRef = execFileSync('git', ['rev-parse', process.argv[2] || 'fbad3a1'], { cwd: root, encoding: 'utf8' }).trim();
const pixelsOnly = process.argv.includes('--pixels-only');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(root);
const beforeGame = execFileSync('git', ['show', `${beforeRef}:src/game.js`], { cwd: root, maxBuffer: 2 * 1024 * 1024 });
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `combat-text-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(output, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/text-grid.html') return response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><style>body{margin:0;background:#081c2b}canvas{display:block}</style><canvas width="1440" height="920"></canvas>');
  const parts = decodeURIComponent(url.pathname).replace(/^\/+/, '').split('/');
  const variant = ['before', 'after'].includes(parts[0]) ? parts.shift() : 'after';
  const relative = parts.join('/') || 'index.html';
  const bytes = variant === 'before' && relative === 'src/game.js' ? beforeGame : snapshot.read(relative);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(bytes || 'Not present in the captured candidate');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
const report = {
  generatedAt: new Date().toISOString(), beforeRef, workingRevision: revision,
  browser: browser.version(), sourceSnapshot: { servedFrozenRuntime: true, sha256: snapshot.sha256, files: snapshot.manifest },
  gameHashes: { before: crypto.createHash('sha256').update(beforeGame).digest('hex'), after: snapshot.manifest['src/game.js'].sha256 },
  errors: [], trials: [],
  scope: pixelsOnly ? 'Text-cache pixel comparison only; no performance claim.' : 'Targeted text-cache comparison: two real 8-second 4x stress samples and rendered text/screenshot inspection. Not a full stress/soak acceptance run.',
};
try {
  for (const variant of pixelsOnly ? [] : ['before', 'after']) {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(`${variant}: ${error.message}`));
    await installFrameProbe(page);
    await page.goto(`${base}/${variant}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.click('#playBtn');
    await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
    await page.evaluate(() => __blastlineTest.stressScene());
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(1000);
    const frames = await measureFrames(page, 8000);
    await page.evaluate(() => { __blastlineTest.stressScene(); __blastlineTest.freeze(true); __blastlineTest.advance(4); });
    const layers = await page.evaluate(() => __blastlineTest.benchmarkLayers(12));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.screenshot({ path: path.join(output, `${variant}-stress.png`) });
    report.trials.push({ variant, frames, layers });
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${base}/text-grid.html`);
  report.pixelComparison = await page.evaluate(async () => {
    const { createCombatTextCache } = await import('/after/src/combat-text.mjs');
    const cache = createCombatTextCache();
    const canvas = document.querySelector('canvas');
    const board = canvas.getContext('2d');
    board.fillStyle = '#081c2b'; board.fillRect(0, 0, canvas.width, canvas.height);
    board.fillStyle = '#d9efff'; board.font = '700 24px system-ui';
    board.fillText('Native outlined text', 50, 44); board.fillText('Cached stroke + fill layers', 770, 44);
    const cases = [
      ['BREACH', '#ff6a5e', 17, 1], ['PROTECTED', '#9df0ff', 15, .6],
      ['+42 POINTS', '#ffe06b', 10, 1], ['−17', '#ff8d8d', 22, .25],
      ['PHASE 3', '#ffb25f', 25, 1], ['BOSS DOWN', '#ffd56a', 34, .8],
      ['HOLD to tighten your formation', '#91ebff', 19, .5],
      ['gyp · ×3', '#fff07a', 18, 1], ['BREACH', '#ff6a5e', 12.7, .1],
    ];
    const results = [];
    const bounds = context => {
      const data = context.getImageData(0, 0, 680, 80).data;
      let left = 680; let right = -1; let top = 80; let bottom = -1; let alpha = 0;
      for (let y = 0; y < 80; y += 1) for (let x = 0; x < 680; x += 1) {
        const a = data[(y * 680 + x) * 4 + 3]; alpha += a;
        if (a > 8) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
      }
      return { left, right, top, bottom, alpha };
    };
    for (let index = 0; index < cases.length; index += 1) {
      const [text, color, size, alpha] = cases[index];
      const surfaces = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = 680; c.height = 80; return c; });
      for (let variant = 0; variant < 2; variant += 1) {
        const target = surfaces[variant].getContext('2d');
        target.globalAlpha = alpha; target.lineCap = 'round';
        if (variant) cache.draw(target, text, color, size, 340, 58);
        else {
          target.font = `1000 ${size}px system-ui`; target.textAlign = 'center'; target.textBaseline = 'alphabetic';
          target.lineWidth = Math.max(.6, size * .14); target.strokeStyle = 'rgba(0,0,0,.48)'; target.fillStyle = color;
          target.strokeText(text, 340, 58); target.fillText(text, 340, 58);
        }
        board.drawImage(surfaces[variant], 20 + variant * 720, 72 + index * 90);
      }
      board.fillStyle = '#86a9c3'; board.font = '12px system-ui';
      board.fillText(`${size} px · alpha ${alpha}`, 25, 82 + index * 90);
      board.fillText(`${size} px · alpha ${alpha}`, 745, 82 + index * 90);
      results.push({ text, color, size, alpha, native: bounds(surfaces[0].getContext('2d')), cached: bounds(surfaces[1].getContext('2d')) });
    }
    return { cases: results, cache: cache.audit(), note: 'Native and cached antialiasing may differ; identical content, centered alphabetic anchors, stroke and fade layers are compared. Review actual text-grid.png; these geometry observations do not assign a visual score.' };
  });
  await page.screenshot({ path: path.join(output, 'text-grid.png') });
  await context.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.writeFileSync(path.join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ output, errors: report.errors, trials: report.trials.map(({ variant, frames, layers }) => ({ variant, renderedP95: frames.rendered.p95, renderedOver50: frames.rendered.over50, drawRatio: frames.renderedPerRaf, effectsDiagnosticMs: layers.effects })), textCases: report.pixelComparison?.cases }, null, 2));
if (report.errors.length) process.exitCode = 1;
