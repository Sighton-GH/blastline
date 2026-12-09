import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { assessBossEntrance } from './boss-entry-observation.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
assert.ok(snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision)), 'Commit the runtime before this audit');
const output = path.resolve(root, 'docs/visual-audit/recovery-2026-12-07',
  `boss-rigs-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const report = { revision, runtimeSha256: snapshot.sha256, complete: false, pass: false,
  scope: 'Fixed-step, immutable production boss visuals and combat spot checks; not natural play or frame timing.',
  cases: [], errors: [], failures: [] };
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname).slice(1) || 'index.html';
  const bytes = snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store' }).end(bytes || 'Not in snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  report.browser = browser.version();
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }, { width: 844, height: 390 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width !== 1365 });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', entry => { if (entry.type() === 'error') report.errors.push(entry.text()); });
    page.on('response', response => { if (response.status() >= 400) report.errors.push(`${response.status()} ${response.url()}`); });
    page.on('requestfailed', request => {
      const error = request.failure()?.errorText;
      if (error !== 'net::ERR_ABORTED') report.errors.push(`${error} ${request.url()}`);
    });
    for (const [wave, id] of [[3, 'juggernaut'], [6, 'reaper'], [9, 'marshal'], [12, 'engine']]) {
      const label = `${viewport.width}x${viewport.height}-${id}`, entry = { label, checks: [] };
      report.cases.push(entry);
      const check = (name, pass, detail) => {
        entry.checks.push({ name, pass: Boolean(pass), detail });
        if (!pass) report.failures.push(`${label}:${name}`);
      };
      const picture = suffix => page.screenshot({ path: path.join(output, `${label}-${suffix}.webp`), type: 'webp', quality: 88 });
      await page.goto(`http://127.0.0.1:${server.address().port}/?capture=boss-entrance&bossWave=${wave}`);
      await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
      const initial = await page.evaluate(() => {
        const q = __blastlineTest;
        const occluders = [...document.querySelectorAll('#hud, #floatingStats, #bossHud, #frenzyBadge')]
          .filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect().toJSON());
        const banner = q.visibilityAudit().bannerBounds;
        if (banner) occluders.push({ left: banner.left - .75, right: banner.right + .75,
          top: banner.top - .75, bottom: banner.bottom + .75 });
        return { boss: q.getState().boss, visual: q.bossVisualAudit(), occluders };
      });
      const fit = assessBossEntrance(initial.boss, initial.visual, viewport, initial.occluders);
      check('entry', fit.pass && initial.boss.archetype === id, fit);
      check('selected-art', id === 'juggernaut' ? initial.visual.pose.rig === null
        : initial.visual.pose.rig?.asset === { reaper: 'bossReaper', marshal: 'bossMarshal', engine: 'bossEngine' }[id]);
      await picture('entry');
      const combat = await page.evaluate(async wave => {
        const q = __blastlineTest;
        const { createProjection, projectGround } = await import('/src/projection.mjs');
        q.reset(613);
        q.freeze(true);
        q.setWave(wave);
        q.setTroops(1);
        q.setBuild({ protectedFor: 60, _shot: 1e6 });
        const setup = q.forceBoss();
        q.setBossHp(setup.boss.maxHp);
        q.setBossY(.62);
        q.drawAtInterpolation(1);
        const start = q.bossVisualAudit();
        for (let step = 0; step < 132 && !q.getState().enemyBullets; step++) q.advance(1 / 60);
        q.drawAtInterpolation(1);
        const end = q.bossVisualAudit(), state = q.getState();
        const shot = q.projectileAudit().hostile.find(bullet => bullet.kind === 'lane');
        const projection = createProjection(innerWidth, innerHeight);
        const origin = shot ? projectGround(projection, shot.originX, shot.originY) : null;
        const barrelDist = origin ? Math.min(...end.muzzles.map(muzzle => Math.hypot(origin.x - muzzle.screenX, origin.y - muzzle.screenY))) : null;
        const started = q.projectileAudit().boss.hp;
        q.fireNow();
        for (let step = 0; step < 120 && q.getState().boss?.hp === started; step++) q.advance(1 / 60);
        const contacted = q.projectileAudit();
        q.setBossPhase(3);
        q.drawAtInterpolation(1);
        const phase = q.getState().boss.phase;
        return { barrelDist, shot, startLift: start.pose.liftL - start.pose.liftR, endLift: end.pose.liftL - end.pose.liftR,
          firstWarningAt: state.bossHistory.at(-1)?.firstWarningAt, phase, hp: contacted.boss?.hp, started,
          logicalHits: contacted.logical.bossHits };
      }, wave);
      check('walk', Math.abs(combat.startLift - combat.endLift) > .03, { start: combat.startLift, end: combat.endLift });
      check('warning-and-fire', Number.isFinite(combat.barrelDist) && combat.barrelDist < 1e-6
        && Math.abs(combat.firstWarningAt - 1.05) < 1e-8, combat);
      check('real-damage', combat.hp < combat.started && combat.logicalHits > 0, combat);
      check('phase-change', combat.phase >= 2, combat.phase);
      await picture('phase');
      await page.evaluate(() => {
        const q = __blastlineTest;
        q.defeatBoss();
        q.advance(.2);
        q.drawAtInterpolation(1);
      });
      await picture('defeat');
      const result = await page.evaluate(() => {
        const q = __blastlineTest;
        q.advance(1.5);
        return { state: q.getState().state, outcome: q.getState().bossHistory.at(-1)?.outcome, cards: document.querySelectorAll('.reward-card').length };
      });
      check('reward-after-defeat', result.state === 'armory' && result.outcome === 'defeated' && result.cards > 0, result);
      save();
    }
    await context.close();
  }
  report.complete = true;
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
report.changedOnDisk = snapshot.changedFiles();
report.pass = report.complete && report.errors.length === 0 && report.failures.length === 0 && report.changedOnDisk.length === 0;
save();
console.log(JSON.stringify({ output, revision, pass: report.pass, cases: report.cases.length,
  checks: report.cases.reduce((n, item) => n + item.checks.length, 0), failures: report.failures, errors: report.errors }));
process.exitCode = report.pass ? 0 : 1;
