import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const fromRoot = file => import(pathToFileURL(path.join(root, file)));
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
const { captureRuntimeSnapshot } = await fromRoot('tools/validation-snapshot.mjs');
const { installFrameProbe, measureFrames } = await fromRoot('tools/browser-metrics.mjs');
const { analyzeCpuProfile } = await fromRoot('tools/cpu-profile-analysis.mjs');
const core = await fromRoot('src/core.mjs');
const { makeLegalAdvancedBuild } = await fromRoot('tools/legal-build-fixture.mjs');
const legal = makeLegalAdvancedBuild(core);
const snapshot = captureRuntimeSnapshot(root);
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const candidate = snapshot.read('src/game.js').toString();
function once(source, needle, replacement) {
  assert.equal(source.split(needle).length, 2, `Expected one occurrence: ${needle}`);
  return source.replace(needle, replacement);
}

// Reconstruct the earlier full scan without changing any other runtime bytes.
const first = '        let arc = shockTargets?.get(enemy);';
const last = '        if (arc) {';
assert.equal(candidate.split(first).length, 2);
const begin = candidate.indexOf(first), end = candidate.indexOf(last, begin);
assert.ok(end > begin);
const before = [
  [candidate.slice(begin, end), `        let arc = null; let arcBest = .42;
        for (const other of run.enemies) {
          if (other.dead || other.charmed || other.damageEligible === false || other.id === enemy.id || other.y < engageWorldY) continue;
          const d = Math.abs(other.x - enemy.x) + Math.abs(other.y - enemy.y) * .6;
          if (d < arcBest) { arcBest = d; arc = other; }
        }
`],
  ['historyCache=null,shockTargets=null)', 'historyCache=null)'],
  ['  // Positions stay fixed for this sweep; newly spawned enemies cannot be hit yet.\n  let shockTargets=null;\n', ''],
  ['    if(cost && bullet.shock>0)shockTargets ||= new Map();\n', ''],
  ['resolveProjectileContacts(bullet,hits,bossTime,bullet,null,shockTargets)', 'resolveProjectileContacts(bullet,hits,bossTime,bullet)'],
  ['resolveProjectileContacts(logical,hits,bossTime,bullet,historyCache,shockTargets)', 'resolveProjectileContacts(logical,hits,bossTime,bullet,historyCache)'],
].reduce((source, [needle, replacement]) => once(source, needle, replacement), candidate);

const variants = { before, candidate };
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  `devin-shock-comparison-${new Date().toISOString().replace(/[:.]/g, '-')}-${snapshot.sha256.slice(0, 12)}`);
fs.mkdirSync(output);
const report = {
  scope: 'Diagnostic only: frozen setup, then live 4x cadence of the identical synthetic build with before/candidate/candidate/before Shock targeting. CPU profiling follows separate from the cadence windows. Legal build is candidate-only attribution. All renderers, effects, and actors remain enabled.',
  runtime: snapshot.sha256, gameSha256: Object.fromEntries(Object.entries(variants).map(([key, bytes]) => [key, sha(bytes)])),
  scriptSha256: sha(fs.readFileSync(new URL(import.meta.url))), viewport: { width: 1365, height: 768 },
  cpuThrottle: 4, warmupSteps: 120, trials: [], errors: [],
};
function save() { fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n'); }
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const [variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = file === 'src/game.js' ? variants[variant] : snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  report.browser = browser.version();
  const browserCdp = await browser.newBrowserCDPSession();
  report.systemInfo = await browserCdp.send('SystemInfo.getInfo');
  const trials = [['before', 'synthetic'], ['candidate', 'synthetic'], ['candidate', 'synthetic'], ['before', 'synthetic'], ['candidate', 'legal']];
  for (const [index, [variant, kind]] of trials.entries()) {
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(`${index}:${error.message}`));
      await installFrameProbe(page);
      await page.goto(`${url}/${variant}/?qa=1`);
      await page.waitForFunction(() => __blastlineTest.getState().assetsReady === 'true');
      await page.locator('#playBtn').click();
      const warm = await page.evaluate(({ kind, build, maximum }) => {
        const q = __blastlineTest;
        const initial = q.stressScene();
        q.freeze(true);
        if (kind === 'synthetic') {
          q.setBuild({ ...maximum, ricochet: 3, shock: 3, frost: 3 });
          q.setVeterans(60);
        } else {
          q.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
          q.setUpgradeTiers(build.upgradeTiers);
        }
        q.setFrenzy(20);
        q.advance(2);
        return { initial, after: q.getState(), clock: q.clockAudit() };
      }, { kind, build: legal, maximum: { fireRate: core.MAX_FIRE_RATE, projectiles: core.MAX_PROJECTILES, bulletSpeed: core.MAX_BULLET_SPEED, pierce: core.MAX_PIERCE } });
      assert.ok(warm.initial.visibleSquad >= 60 && warm.initial.activeEnemies >= 180 && warm.initial.boss?.phase === 3 && warm.initial.telegraphs.length >= 2);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.cpuThrottle });
      await page.evaluate(() => __blastlineTest.resumeRealtime());
      const frames = await measureFrames(page, 6000);
      assert.ok(frames.renderedPerRaf >= .98 && frames.simulation.after.bossTime > frames.simulation.before.bossTime);
      const trial = { index, variant, kind, warm, frames };
      report.trials.push(trial);
      save();
      console.log(JSON.stringify({ variant, kind, p95: frames.rendered.p95, over50: frames.rendered.over50, ratio: frames.renderedPerRaf, entities: frames.entities }));
      if (index === 0 || index === 1 || kind === 'legal') {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
        await cdp.send('Profiler.start');
        await page.waitForTimeout(3000);
        const { profile } = await cdp.send('Profiler.stop');
        await cdp.send('Profiler.disable');
        fs.writeFileSync(path.join(output, `cpu-${index}.json`), JSON.stringify(profile) + '\n');
        fs.writeFileSync(path.join(output, `cpu-${index}-analysis.json`), JSON.stringify(analyzeCpuProfile(profile), null, 2) + '\n');
      }
    } finally {
      await context.close();
    }
  }
} catch (error) {
  report.errors.push(error.stack || error.message);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  report.changedOnDisk = snapshot.changedFiles();
  save();
  console.log(JSON.stringify({ output, errors: report.errors }));
}
