import fs from 'node:fs';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from '/tmp/blastline-resumed/tools/browser-metrics.mjs';

const roots = { control: '/tmp/blastline-resumed', cache: '/tmp/blastline-water-cache' };
const report = { trials: [], pixels: [], errors: [], sources: {}, scope: 'Short, live 4× CPU diagnostic. Both revisions preserve the full stress scene. Frozen capture comparison additionally checks pixel equality across viewport changes.' };
const snapshots = {};
for (const [name, cwd] of Object.entries(roots)) {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  const snapshot = captureRuntimeSnapshot(cwd);
  if (!snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))) throw Error(name + ' runtime differs from Git');
  snapshots[name] = snapshot;
  report.sources[name] = { revision, sha256: snapshot.sha256 };
}
const mime = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const [kind, ...parts] = new URL(req.url, 'http://local').pathname.slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = snapshots[kind]?.read(file);
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = kind => `http://127.0.0.1:${server.address().port}/${kind}/`;
const ready = page => page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
const browser = await chromium.launch();
report.browser = browser.version();
const save = () => fs.writeFileSync('/tmp/blastline-water-ab.json', JSON.stringify(report, null, 2));
function watch(page, kind) { page.on('pageerror', error => report.errors.push({ kind, error: error.message })); }
try {
  for (const kind of ['control', 'cache', 'cache', 'control']) {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 } });
    try {
      const page = await context.newPage(); watch(page, kind); await installFrameProbe(page);
      await page.goto(url(kind) + '?qa=1'); await ready(page); await page.click('#playBtn');
      await page.evaluate(() => __blastlineTest.stressScene());
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.waitForTimeout(900);
      const frames = await measureFrames(page, 6000);
      report.trials.push({ kind, frames });
      save();
    } finally { await context.close(); }
  }
  for (const kind of ['control', 'cache']) for (const dpr of [1, 2]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr });
    try {
      const page = await context.newPage(); watch(page, kind);
      await page.addInitScript(() => {
        const native = requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => native(() => callback(1000));
      });
      await page.goto(url(kind) + '?capture=dense'); await ready(page);
      for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport);
        const result = await page.evaluate(async () => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const q = __blastlineTest, pixels = document.querySelector('#game');
          q.drawAtInterpolation(1);
          return { mask: q.waterMaskAudit(), width: pixels.width, height: pixels.height, data: pixels.toDataURL() };
        });
        const { data, ...geometry } = result;
        report.pixels.push({ kind, dpr, viewport, ...geometry, sha256: createHash('sha256').update(data).digest('hex') });
      }
    } finally { await context.close(); }
  }
} catch (error) { report.errors.push(error.stack); }
finally { await browser.close(); server.close(); save(); }
const pixels = report.pixels.filter(row => row.kind === 'cache').map(row => {
  const control = report.pixels.find(other => other.kind === 'control' && other.dpr === row.dpr && other.viewport.width === row.viewport.width);
  return { dpr: row.dpr, viewport: row.viewport, mask: row.mask, equal: row.sha256 === control?.sha256 };
});
console.log(JSON.stringify({ errors: report.errors, trials: report.trials.map(({ kind, frames }) => ({ kind, p95: frames.rendered.p95, over50: frames.rendered.over50, ratio: frames.renderedPerRaf })), pixels }, null, 2));
if (report.errors.length || report.trials.length !== 4 || pixels.length !== 4 || pixels.some(row => !row.equal || row.mask.maxDeckAlpha !== 0 || row.mask.minWaterAlpha !== 255)) process.exitCode = 1;
