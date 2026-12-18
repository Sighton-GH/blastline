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
const { installFrameProbe, measureFrames } = await load('tools/browser-metrics.mjs');
const { makeLegalAdvancedBuild } = await load('tools/legal-build-fixture.mjs');
const snapshot = captureRuntimeSnapshot(root);
const file = 'src/combat-geometry.mjs';
const source = snapshot.read(file).toString();
const replace = (text, before, after) => {
  assert.equal(text.split(before).length, 2);
  return text.replace(before, after);
};
const slot = 'const SCREEN_CELL_SIZE = 48;';
const variants = {
  control: source,
  narrow: replace(source, slot, 'const SCREEN_CELL_SIZE = 24;'),
};
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const core = await import(`data:text/javascript;base64,${snapshot.read('src/core.mjs').toString('base64')}`);
const build = makeLegalAdvancedBuild(core);
const synthetic = { fireRate: core.MAX_FIRE_RATE, projectiles: core.MAX_PROJECTILES, bulletSpeed: core.MAX_BULLET_SPEED,
  pierce: core.MAX_PIERCE, ricochet: 3, shock: 3, frost: 3 };
const output = new URL(`./screen-grid-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url);
const report = { acceptanceEligible: false, scope: 'Same full native synthetic and legal stress fixtures; only projected broad-phase cell size differs. Exact 120-step update comparison precedes each short cadence sample.',
  snapshot: snapshot.sha256, sha: Object.fromEntries(Object.entries(variants).map(([key, value]) => [key, sha(value)])),
  size: { width: 1365, height: 768 }, throttle: 4, durationMs: 6000, trials: [], errors: [] };
const save = () => fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
const mime = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png' };
const server = http.createServer((request, response) => {
  const [variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1).split('/');
  const relative = parts.join('/') || 'index.html';
  const data = relative === file ? variants[variant] : snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch();
  report.browser = browser.version();
  report.backend = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const scenario of ['synthetic', 'legal']) {
    let reference;
    for (const variant of ['control', 'narrow', 'narrow', 'control']) {
      const context = await browser.newContext({ viewport: report.size, deviceScaleFactor: 1 });
      try {
        await context.addInitScript(() => { Date.now = () => 1760000000000; });
        const page = await context.newPage();
        page.on('pageerror', error => report.errors.push(error.message));
        await installFrameProbe(page);
        await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
        await page.waitForFunction(() => __blastlineTest?.getState().assetsReady === 'true');
        await page.click('#playBtn');
        const audit = await page.evaluate(({ scenario, build, synthetic }) => {
          const q = __blastlineTest;
          q.freeze(true);
          const start = q.stressScene();
          if (scenario === 'legal') {
            q.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
            q.setUpgradeTiers(build.upgradeTiers);
          } else {
            q.setBuild(synthetic);
            q.setVeterans(60);
          }
          q.setFrenzy(20);
          q.advance(2);
          const { boss, sampleEnemies, gates, telegraphs, enemyBullets, troops, wave, kills, score, skillPoints } = q.getState();
          return { start: [start.visibleSquad, start.activeEnemies, start.boss.phase], boss, sampleEnemies, gates, telegraphs, enemyBullets, troops, wave, kills, score, skillPoints, shots: q.projectileAudit() };
        }, { scenario, build, synthetic });
        assert.deepEqual(audit.start, [60, 180, 3]);
        const auditSha = sha(JSON.stringify(audit));
        reference ??= auditSha;
        assert.equal(auditSha, reference, `${scenario} diverged on ${variant}`);
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.throttle });
        await page.evaluate(() => __blastlineTest.resumeRealtime());
        await page.waitForTimeout(1000);
        const frames = await measureFrames(page, report.durationMs);
        assert.ok(frames.renderedPerRaf >= .98 && frames.simulation.after.bossTime > frames.simulation.before.bossTime);
        report.trials.push({ scenario, variant, auditSha, frames });
        save();
        console.log(scenario, variant, frames.rendered.p50.toFixed(1), frames.rendered.p95.toFixed(1), frames.drawWall.p95?.toFixed(1), frames.rendered.over50);
      } finally {
        await context.close();
      }
    }
  }
} catch (error) {
  report.errors.push(error.stack);
} finally {
  report.changedOnDisk = snapshot.changedFiles();
  save();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  console.log(output.pathname);
  if (report.errors.length) {
    console.error(report.errors);
    process.exitCode = 1;
  }
}
