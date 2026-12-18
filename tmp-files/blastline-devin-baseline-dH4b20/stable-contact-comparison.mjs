import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const scratch = path.dirname(new URL(import.meta.url).pathname);
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
const fromRoot = file => import(pathToFileURL(path.join(root, file)));
const { captureRuntimeSnapshot } = await fromRoot('tools/validation-snapshot.mjs');
const { installFrameProbe, measureFrames } = await fromRoot('tools/browser-metrics.mjs');
const { makeLegalAdvancedBuild } = await fromRoot('tools/legal-build-fixture.mjs');
const snapshot = captureRuntimeSnapshot(root);
const core = await import(`data:text/javascript;base64,${snapshot.read('src/core.mjs').toString('base64')}`);
const build = makeLegalAdvancedBuild(core);
const baseline = snapshot.read('src/game.js').toString();
const recovery = 'bc74fed6ad27bfd14e4661b39958ca610679035d';
const recovered = execFileSync('git', ['show', `${recovery}:src/game.js`], { cwd: '/tmp/blastline-stable-contact-review', encoding: 'utf8' });
const start = recovered.indexOf('// Repeated rounds may share their route');
const end = recovered.indexOf('function collidePlayerBullets()', start);
assert.ok(start >= 0 && end > start);
function once(source, needle, replacement) {
  assert.equal(source.split(needle).length, 2, `Expected one occurrence: ${needle}`);
  return source.replace(needle, replacement);
}
const stable = [
  ['projectedBossHitTime, completeBurstSize }', 'projectedBossHitTime, completeBurstSize, groupedHitDamage }'],
  ['const collisionDamage = {};', 'const collisionDamage = {};\nconst stableContactScratch = [];'],
  ['function collidePlayerBullets()', `${recovered.slice(start, end)}function collidePlayerBullets()`],
  ['    if(!cost)continue;\n    const reuseLogicalState', '    if(!cost)continue;\n    if(resolveStablePacketContacts(bullet,hits,bossTime))continue;\n    const reuseLogicalState'],
].reduce((source, [needle, replacement]) => once(source, needle, replacement), baseline);
const variants = { baseline, stable };
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const filename = `stable-contact-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
const output = path.join(scratch, filename);
const executablePath = process.env.BLASTLINE_CHROMIUM_PATH;
const report = { scope: 'Diagnostic only. The legal advanced workload is identical across ABBA trials. Only the recovered stable-contact fast path changes. Unmodified full scene and real simulation after controlled setup.',
  snapshot: snapshot.sha256, recovery, script: sha(fs.readFileSync(new URL(import.meta.url))),
  gameHashes: Object.fromEntries(Object.entries(variants).map(([name, source]) => [name, sha(source)])),
  executablePath, viewport: { width: 1365, height: 768 }, throttle: 4, trials: [], errors: [] };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const [variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = file === 'src/game.js' ? variants[variant] : snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
let referenceAudit;
const save = () => fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
try {
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  report.browserVersion = browser.version();
  report.systemInfo = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  for (const variant of ['baseline', 'stable', 'stable', 'baseline']) {
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push(error.message));
      await installFrameProbe(page);
      await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
      await page.waitForFunction(() => __blastlineTest.getState().assetsReady === 'true');
      await page.locator('#playBtn').click();
      const { initial, audit } = await page.evaluate(build => {
        const q = __blastlineTest;
        const initial = q.stressScene();
        q.freeze(true);
        q.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
        q.setUpgradeTiers(build.upgradeTiers);
        q.setFrenzy(20);
        q.advance(2);
        return { initial, audit: q.projectileAudit() };
      }, build);
      assert.ok(initial.visibleSquad >= 60 && initial.activeEnemies >= 180 && initial.boss.phase === 3);
      const auditHash = sha(JSON.stringify(audit));
      referenceAudit ??= audit;
      if (auditHash !== sha(JSON.stringify(referenceAudit))) {
        report.divergence = { variant, trial: report.trials.length, reference: referenceAudit, audit };
        assert.deepEqual(audit, referenceAudit, '120 fixed steps must retain exact observed combat state');
      }
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.throttle });
      await page.evaluate(() => __blastlineTest.resumeRealtime());
      await page.waitForTimeout(1000);
      const frames = await measureFrames(page, 8000);
      assert.ok(frames.renderedPerRaf >= .98 && frames.simulation.after.bossTime > frames.simulation.before.bossTime);
      report.trials.push({ variant, auditHash, frames });
      save();
      console.log(JSON.stringify({ variant, p50: frames.rendered.p50, p95: frames.rendered.p95, over50: frames.rendered.over50, entities: frames.entities }));
    } finally {
      await context.close();
    }
  }
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  report.changedOnDisk = snapshot.changedFiles();
  save();
  console.log(output);
  if (report.errors.length) {
    console.error(report.errors.map(error => error.split('\n')[0]).join('\n'));
    process.exitCode = 1;
  }
}
