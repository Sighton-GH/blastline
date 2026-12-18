import fs from 'node:fs';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';
import { installFrameProbe, measureFrames } from '/tmp/blastline-resumed/tools/browser-metrics.mjs';

const kind = process.argv[2];
const root = '/tmp/blastline-control-01a256bd';
const variants = { control: root, candidate: kind === 'shock' ? '/tmp/blastline-shock-arcs-01a256bd' : '/tmp/blastline-contact-pruning' };
const output = `/tmp/blastline-exact-${kind}-ab.json`;
const report = { kind, sources: {}, trials: [], errors: [], acceptanceEligible: false, scope: 'Short alternating complete browser draws, unchanged actor counts and unchanged gameplay settings within each workload.' };
const snapshots = {};
for (const [name, cwd] of Object.entries(variants)) {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  const snapshot = captureRuntimeSnapshot(cwd);
  if (!snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))) throw Error(name + ' differs from Git');
  snapshots[name] = snapshot;
  report.sources[name] = { revision, sha256: snapshot.sha256 };
}
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const [variant, ...parts] = new URL(req.url, 'http://local').pathname.slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = snapshots[variant]?.read(file);
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
function save() { fs.writeFileSync(output, JSON.stringify(report, null, 2)); }
try {
  for (const [index, variant] of ['control', 'candidate', 'candidate', 'control'].entries()) {
    const browserServer = await chromium.launchServer({ timeout: 20_000 });
    let watchdog;
    try {
      const browser = await chromium.connect(browserServer.wsEndpoint(), { timeout: 10_000 });
      report.browser = browser.version();
      const context = await browser.newContext({ viewport: { width: 1365, height: 768 } });
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push({ index, variant, error: error.stack }));
      const cdp = await context.newCDPSession(page);
      await Promise.race([
        (async () => {
          await installFrameProbe(page);
          await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
          await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
          await page.evaluate(async kind => {
            const q = __blastlineTest;
            q.stressScene();
            if (kind === 'shock') {
              const core = await import('./src/core.mjs');
              q.setBuild({ fireRate: core.MAX_FIRE_RATE, projectiles: core.MAX_PROJECTILES, bulletSpeed: core.MAX_BULLET_SPEED, pierce: core.MAX_PIERCE, ricochet: 3, shock: 3, frost: 3 });
              q.setVeterans(60);
              q.setFrenzy(14);
            }
          }, kind);
          await page.waitForTimeout(1000);
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
          const frames = await measureFrames(page, 7000);
          report.trials.push({ variant, frames });
          save();
          if (kind === 'shock') {
            const arcCount = await page.evaluate(() => {
              const q = __blastlineTest;
              q.freeze(true);
              return q.arcFlashCount();
            });
            report.trials.at(-1).arcCountAtCapture = arcCount;
            save();
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
            await page.screenshot({ path: `/tmp/blastline-exact-shock-${index}-${variant}.png` });
          }
        })(),
        new Promise((_, reject) => { watchdog = setTimeout(() => reject(Error('Trial stalled')), 40_000); }),
      ]);
    } catch (error) { report.errors.push({ index, variant, error: error.stack }); }
    finally { clearTimeout(watchdog); save(); await browserServer.kill(); }
  }
} finally { server.close(); save(); }
console.log(JSON.stringify({ kind, errors: report.errors, trials: report.trials.map(({ variant, frames, arcCountAtCapture }) => ({ variant, p95: frames.rendered.p95, wallP95: frames.drawWall.p95, over50: frames.rendered.over50, ratio: frames.renderedPerRaf, arcCountAtCapture })) }, null, 2));
if (report.errors.length || report.trials.length !== 4) process.exitCode = 1;
