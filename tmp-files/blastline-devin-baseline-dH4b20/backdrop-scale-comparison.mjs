import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
const load = file => import(pathToFileURL(path.join(root, file)));
const { captureRuntimeSnapshot } = await load('tools/validation-snapshot.mjs');
const { measureFrames } = await load('tools/browser-metrics.mjs');
const { installFrozenVisualClock } = await load('tools/frozen-visual-clock.mjs');
const snapshot = captureRuntimeSnapshot(root);
const control = snapshot.read('src/game.js').toString();
const backdrop = '  ctx.drawImage(environmentSnapshot.current() || environmentCanvas, 0, 0, W, H);';
assert.equal(control.split(backdrop).length, 2);
const candidate = control.replace('function draw() {', `let backingImage = null, backingSource = null, backingDpr = 0, backingBuilds = 0;
function drawCachedBackdrop() {
  const source = environmentSnapshot.current();
  if (!source || DPR === backgroundDpr) {
    ctx.drawImage(source || environmentCanvas, 0, 0, W, H);
    return;
  }
  if (backingSource !== source || backingDpr !== DPR || backingImage.width !== canvas.width || backingImage.height !== canvas.height) {
    backingImage ||= new OffscreenCanvas(1, 1);
    backingImage.width = canvas.width;
    backingImage.height = canvas.height;
    const target = backingImage.getContext('2d');
    target.setTransform(DPR, 0, 0, DPR, 0, 0);
    target.drawImage(source, 0, 0, W, H);
    backingSource = source;
    backingDpr = DPR;
    backingBuilds += 1;
    canvas.dataset.backdropBuilds = backingBuilds;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(backingImage, 0, 0, backingImage.width, backingImage.height);
  ctx.restore();
}

function draw() {`).replace(backdrop, '  drawCachedBackdrop();');
const variants = { control, candidate };
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const mime = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png' };
const server = http.createServer((request, response) => {
  const [variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const data = file === 'src/game.js' ? variants[variant] : snapshot.read(file);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const output = new URL(`./backdrop-cache-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url);
const report = {
  acceptanceEligible: false,
  scope: 'Ordinary dense 4x diagnostic. Candidate caches the resized backdrop at the backing resolution; all layers and simulation remain active. The draw probe recognizes the single full-background paint in either coordinate space.',
  snapshot: snapshot.sha256, game: Object.fromEntries(Object.entries(variants).map(([key, code]) => [key, hash(code)])),
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, throttle: 4,
  milliseconds: 6000, trials: [], pixels: [], errors: [],
};
let browser;
try {
  browser = await chromium.launch();
  report.browser = browser.version();
  report.backend = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const variant of ['control', 'candidate', 'candidate', 'control']) {
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      const probe = globalThis.__blastlineFrameProbe = { active: false, draws: [], drawWallTimes: [] };
      const original = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (probe.active && this.canvas.id === 'game' && args.length === 5 && args[1] === 0 && args[2] === 0 &&
          ((args[3] === innerWidth && args[4] === innerHeight) || (args[3] === this.canvas.width && args[4] === this.canvas.height))) {
          probe.draws.push(document.timeline.currentTime ?? performance.now());
          probe.drawWallTimes.push(performance.now());
        }
        return original.apply(this, args);
      };
    });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
      await page.waitForFunction(() => __blastlineTest.getState().assetsReady === 'true');
      await page.click('#playBtn');
      const setup = await page.evaluate(() => __blastlineTest.stressScene());
      assert.ok(setup.visibleSquad >= 60 && setup.activeEnemies >= 180 && setup.boss.phase === 3);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.throttle });
      await page.waitForTimeout(2000);
      const frames = await measureFrames(page, report.milliseconds);
      const builds = Number(await page.locator('#game').getAttribute('data-backdrop-builds'));
      assert.ok(frames.renderedPerRaf >= .98 && frames.simulation.after.bossTime > frames.simulation.before.bossTime);
      if (variant === 'candidate') assert.ok(builds > 0, 'the measured path must use the cache');
      report.trials.push({ variant, builds, frames });
      console.log(variant, frames.rendered.p95, frames.rendered.over50, frames.renderScale, frames.entities);
    } finally {
      await context.close();
    }
  }
  for (const [width, height, deviceScaleFactor] of [[1365, 768, 1], [390, 844, 2], [320, 568, 1], [844, 390, 1.25]]) {
    for (const scene of ['dense', 'boss-phase-3']) {
      const pngs = {};
      let pixelContext;
      try {
        for (const variant of ['control', 'candidate']) {
          await pixelContext?.close();
          pixelContext = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
          await pixelContext.addInitScript(installFrozenVisualClock);
          const page = await pixelContext.newPage();
          await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1&capture=${scene}`);
          await page.waitForFunction(() => __blastlineTest?.surfaceAudit().environment.ready);
          await page.evaluate(() => {
            const q = __blastlineTest;
            q.simulateFrameTimes(50, 100);
            q.drawAtInterpolation(1);
          });
          if (variant === 'candidate') assert.ok(Number(await page.locator('#game').getAttribute('data-backdrop-builds')) > 0);
          pngs[variant] = await page.locator('#game').evaluate(canvas => canvas.toDataURL());
        }
        const delta = await pixelContext.pages()[0].evaluate(async pngs => {
          const read = async url => {
            const image = new Image();
            image.src = url;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(image, 0, 0);
            return ctx.getImageData(0, 0, image.width, image.height).data;
          };
          const a = await read(pngs.control), b = await read(pngs.candidate);
          if (a.length !== b.length) throw new Error('Canvas sizes differ');
          let changed = 0, max = 0, sum = 0;
          for (let i = 0; i < a.length; i += 4) {
            const d = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]), Math.abs(a[i+3]-b[i+3]));
            changed += Number(d > 0);
            max = Math.max(max, d);
            sum += d;
          }
          return { pixels: a.length / 4, changed, max, mean: sum / (a.length / 4) };
        }, pngs);
        report.pixels.push({ width, height, deviceScaleFactor, scene, ...delta });
        console.log(report.pixels.at(-1));
        if (delta.changed > 0) for (const [variant, png] of Object.entries(pngs)) {
          fs.writeFileSync(new URL(`./backdrop-${report.game.candidate.slice(0, 12)}-${width}-${deviceScaleFactor}-${scene}-${variant}.png`, import.meta.url), Buffer.from(png.split(',')[1], 'base64'));
        }
      } finally {
        await pixelContext?.close();
      }
    }
  }
} catch (error) {
  report.errors.push(error.stack);
} finally {
  report.changedOnDisk = snapshot.changedFiles();
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  console.log(output.pathname);
  if (report.errors.length) {
    console.error(report.errors);
    process.exitCode = 1;
  }
}
