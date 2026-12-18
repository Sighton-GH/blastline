import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'file:///media/bryan/OptiData1/VS%20Code/Personal%20Projects/blastline/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot } from 'file:///media/bryan/OptiData1/VS%20Code/Personal%20Projects/blastline/tools/validation-snapshot.mjs';
import { installFrozenVisualClock } from 'file:///media/bryan/OptiData1/VS%20Code/Personal%20Projects/blastline/tools/frozen-visual-clock.mjs';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const snapshot = captureRuntimeSnapshot(root);
const candidate = snapshot.read('src/game.js').toString();
const prior = execFileSync('git', ['show', '141a7e6:src/game.js'], { cwd: root, encoding: 'utf8' });
const range = (source, first, after) => {
  const start = source.indexOf(first), end = source.indexOf(after, start);
  if (start < 0 || end < 0) throw new Error(`Missing range: ${first} .. ${after}`);
  return source.slice(start, end);
};
let baseline = candidate;
for (const [first, after] of [['function traceWaterRegions(', 'function drawPerspectiveOceanTexture('],
  ['function drawBridgeFurniture(', 'function drawStaticEnvironment('],
  ['function drawBoats(', 'function drawHomeHero(']]) {
  const replacement = first === 'function drawBoats('
    ? range(prior, '// Boats live in the water channels:', after)
    : range(prior, first, after);
  baseline = baseline.replace(range(candidate, first, after), replacement);
}
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
  const bytes = name !== 'src/game.js' ? snapshot.read(name)
    : url.searchParams.get('variant') === 'original' ? baseline : candidate;
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const hash = source => crypto.createHash('sha256').update(source).digest('hex');
const report = { runtime: snapshot.sha256, original: hash(baseline), candidate: hash(candidate), browser: browser.version(), cases: [] };
try {
  for (const [width, height, dpr] of [[1365, 768, 1], [390, 844, 2], [320, 568, 1], [844, 390, 1.25]]) {
    for (const scene of ['dense', 'boss-phase-3']) {
      const frames = {};
      for (const variant of ['original', 'candidate']) {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
        await context.addInitScript(installFrozenVisualClock);
        await context.route('**/src/game.js', route => route.continue({ url: `${base}/src/game.js?variant=${variant}` }));
        const page = await context.newPage();
        await page.goto(`${base}/?qa=1&capture=${scene}`);
        await page.waitForFunction(() => __blastlineTest?.getState().assetsReady === 'true');
        const data = await page.evaluate(() => {
          const q = __blastlineTest;
          q.forceBoat(-1, .65); q.forceBoat(1, .82);
          q.drawAtInterpolation(1);
          const canvas = document.querySelector('#game');
          return canvas.toDataURL('image/png').split(',')[1];
        });
        frames[variant] = data;
        await context.close();
      }
      const page = await browser.newPage();
      const diff = await page.evaluate(async frames => {
        const read = async base64 => {
          const image = new Image();
          image.src = `data:image/png;base64,${base64}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          return { width: image.width, height: image.height, data: ctx.getImageData(0, 0, image.width, image.height).data };
        };
        const a = await read(frames.original), b = await read(frames.candidate);
        if (a.width !== b.width || a.height !== b.height) throw new Error('Backing dimensions differ');
        let changed = 0, max = 0, total = 0, left = a.width, top = a.height, right = -1, bottom = -1;
        for (let i = 0; i < a.data.length; i += 4) {
          const delta = Math.max(...[0, 1, 2, 3].map(channel => Math.abs(a.data[i + channel] - b.data[i + channel])));
          if (!delta) continue;
          changed++; max = Math.max(max, delta); total += delta;
          const x = (i / 4) % a.width, y = Math.floor(i / 4 / a.width);
          left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
        }
        return { changed, max, meanAbsolutePerPixel: total / (a.width * a.height),
          bounds: changed ? { left, top, right, bottom } : null, pixels: a.width * a.height };
      }, frames);
      const row = { width, height, dpr, scene, ...diff };
      if (diff.changed) {
        for (const [name, bytes] of Object.entries(frames)) {
          fs.writeFileSync(new URL(`./bridge-${width}-${dpr}-${scene}-${name}.png`, import.meta.url), Buffer.from(bytes, 'base64'));
        }
      }
      report.cases.push(row);
      console.log(JSON.stringify(row));
      await page.close();
    }
  }
} finally {
  fs.writeFileSync(new URL('./bridge-parity.json', import.meta.url), JSON.stringify(report, null, 2));
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
