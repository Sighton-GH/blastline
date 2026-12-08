import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { assessBossEntrance } from './boss-entry-observation.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit the runtime before the browser audit');
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `boss-entry-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const report = { revision, runtimeSha256: snapshot.sha256,
  toolSha256: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  scope: 'Immutable actual runtime. Frozen boss entrance fixtures measure the selected rendered rig and real DOM/canvas overlays through native keyboard pause, viewport rotation and Resume. Separate native-rAF approach fixtures exercise actual pause/countdown/rotation/resume timing, disable ordinary auto-fire/spawns, give the boss 1e9 HP and hold player protection for30s solely to observe the unmodified initial warning/shot timing; these are not natural balanced runs or physical-device tests.',
  complete: false, pass: false, checks: [], cases: [], motion: [], errors: [], failedRequests: [], httpErrors: [] };
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify(snapshot.manifest, null, 2) + '\n');
const persist = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details) => report.checks.push({ name, pass: Boolean(pass), details });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://local').pathname).replace(/^\/+/, '') || 'index.html';
  const bytes = snapshot.read(name);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(bytes || 'Not in captured runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
report.browser = browser.version();
const url = `http://127.0.0.1:${server.address().port}`;
async function pageFor(context, label, query) {
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push({ label, kind: 'page', message: error.message }));
  page.on('console', message => { if (message.type() === 'error') report.errors.push({ label, kind: 'console', message: message.text() }); });
  page.on('requestfailed', request => report.failedRequests.push({ label, url: request.url(), error: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ label, status: response.status(), url: response.url() }); });
  await page.goto(`${url}/?${query}`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page;
}
async function observe(page) {
  return page.evaluate(() => {
    const q = __blastlineTest, b = q.visibilityAudit().bannerBounds;
    const occluders = [...document.querySelectorAll('#hud, #floatingStats, #bossHud, #frenzyBadge')]
      .filter(element => !element.hidden && !element.classList.contains('hidden'))
      .filter(element => { const style = getComputedStyle(element); return style.display !== 'none' && style.visibility !== 'hidden'; })
      .map(element => ({ ...element.getBoundingClientRect().toJSON(), source: `DOM:${element.id}` }))
      .filter(rect => rect.width > 0 && rect.height > 0);
    if (b) occluders.push({ left: b.left - .75, right: b.right + .75, top: b.top - .75, bottom: b.bottom + .75, source: 'canvas banner with stroke' });
    return { state: q.getState(), visual: q.bossVisualAudit(), occluders, viewport: { width: innerWidth, height: innerHeight },
      backing: { width: document.querySelector('#game').width, height: document.querySelector('#game').height }, clock: q.clockAudit() };
  });
}
async function picture(page, filename) {
  const started = Date.now();
  await page.screenshot({ path: path.join(output, filename), type: 'webp', quality: 92 });
  return { file: filename, screenshotStartedAt: started, screenshotFinishedAt: Date.now() };
}
const sameEncounter = (a, b) => a.boss?.hp === b.boss?.hp && a.boss?.maxHp === b.boss?.maxHp
  && a.boss?.phase === b.boss?.phase && a.boss?.attackSerial === b.boss?.attackSerial && a.bossTime === b.bossTime
  && ['attackTimer', 'invulnTimer', 'stridePhase', 'dmgGate', 'archetype'].every(key => a.boss?.[key] === b.boss?.[key]);
persist();
try {
  const viewports = [[390, 844, 1], [1365, 768, 1], [320, 568, 1], [360, 800, 1], [390, 664, 1],
    [430, 932, 1], [768, 1024, 1], [1024, 768, 1], [1280, 720, 1], [1440, 900, 1], [1920, 1080, 1],
    [320, 568, 2], [390, 844, 2], [1365, 768, 2]];
  for (const [width, height, deviceScaleFactor] of viewports) {
    const name = `${width}x${height}-dpr${deviceScaleFactor}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: height > width });
    const page = await pageFor(context, name, 'capture=boss-entrance');
    const initial = await observe(page);
    const entrance = assessBossEntrance(initial.state.boss, initial.visual, initial.viewport, initial.occluders);
    check(`${name}:visibleEntrance`, entrance.pass, entrance);
    const entry = { name, initial, entrance, pictures: [await picture(page, `${name}-entry.webp`)] };
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => __blastlineTest.getState().state === 'paused');
    const paused = await observe(page);
    await page.setViewportSize({ width: height, height: width });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const rotated = await observe(page);
    check(`${name}:pauseRotatePreservesEncounter`, rotated.state.state === 'paused' && sameEncounter(paused.state, rotated.state), { before: paused.state.boss, after: rotated.state.boss });
    await page.locator('#resumeBtn').click();
    await page.waitForFunction(() => __blastlineTest.getState().state === 'boss');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const resumed = await observe(page);
    const after = assessBossEntrance(resumed.state.boss, resumed.visual, resumed.viewport, resumed.occluders);
    check(`${name}:resumeVisibleAndPreserved`, after.pass && sameEncounter(initial.state, resumed.state)
      && resumed.state.boss.y >= initial.state.boss.y, { after, before: initial.state.boss, resumed: resumed.state.boss });
    entry.paused = paused; entry.rotated = rotated; entry.resumed = resumed;
    entry.pictures.push(await picture(page, `${name}-rotated-resumed.webp`));
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const returned = await observe(page);
    const back = assessBossEntrance(returned.state.boss, returned.visual, returned.viewport, returned.occluders);
    check(`${name}:returnRotationNeverRewinds`, back.pass && sameEncounter(initial.state, returned.state)
      && returned.state.boss.y >= resumed.state.boss.y, back);
    entry.returned = returned; entry.pictures.push(await picture(page, `${name}-returned.webp`));
    report.cases.push(entry); persist(); await context.close();
  }
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
    const label = `${viewport.width}x${viewport.height}-native-approach`;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await pageFor(context, label, 'qa=1');
    const initial = await page.evaluate(() => {
      const q = __blastlineTest;
      q.combatFixture({ boss: { hp: 1e9, maxHp: 1e9, phase: 1 }, player: { protectedFor: 30 } });
      const state = q.getState();
      const observation = { samples: [], firstWarning: null, firstShot: null, running: true, started: performance.now() };
      function sample(now) {
        if (!observation.running) return;
        const state = q.getState(), audit = q.projectileAudit();
        const row = { wallMs: now - observation.started, state: state.state, simulationTime: q.ambient(), bossTime: state.bossTime,
          boss: state.boss, warnings: state.telegraphs, hostiles: audit.hostile, pose: q.bossVisualAudit() };
        observation.samples.push(row);
        if (state.telegraphs.length) observation.firstWarning ??= row;
        if (audit.hostile.some(shot => !shot.dead)) observation.firstShot ??= row;
        requestAnimationFrame(sample);
      }
      globalThis.__bossEntryNativeObserver = observation;
      q.freeze(false); requestAnimationFrame(sample); return state;
    });
    // Unlike the frozen rotation fixtures above, this uses native advancing
    // physics and establishes that actual Pause stops time and Resume restarts it.
    await page.waitForFunction(() => __blastlineTest.ambient() > .15);
    await page.keyboard.press('Escape');
    const pauseStart = await page.evaluate(() => ({ state: __blastlineTest.getState(), time: __blastlineTest.ambient() }));
    await page.waitForTimeout(220);
    const pauseEnd = await page.evaluate(() => ({ state: __blastlineTest.getState(), time: __blastlineTest.ambient() }));
    check(`${label}:nativePauseStopsPhysics`, pauseStart.state.state === 'paused' && pauseEnd.state.state === 'paused'
      && pauseEnd.time === pauseStart.time && sameEncounter(pauseStart.state, pauseEnd.state), { pauseStart, pauseEnd });
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const pausedRotated = await page.evaluate(() => __blastlineTest.getState());
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const pausedReturned = await page.evaluate(() => __blastlineTest.getState());
    check(`${label}:nativePausedRotationPreservesCountdown`, sameEncounter(pauseEnd.state, pausedRotated)
      && sameEncounter(pauseEnd.state, pausedReturned) && pausedRotated.state === 'paused' && pausedReturned.state === 'paused',
      { before: pauseEnd.state.boss, rotated: pausedRotated.boss, returned: pausedReturned.boss });
    await page.locator('#resumeBtn').click();
    await page.waitForFunction(time => __blastlineTest.ambient() >= time + .1, pauseEnd.time);
    const resumeState = await page.evaluate(() => ({ state: __blastlineTest.getState(), time: __blastlineTest.ambient() }));
    check(`${label}:nativeResumeRestartsPhysics`, resumeState.state.state === 'boss' && resumeState.time > pauseEnd.time, { pauseEnd, resumeState });
    const pictures = [];
    for (let index = 0; index < 9; index++) {
      await page.waitForTimeout(250);
      pictures.push(await picture(page, `${label}-${index}.webp`));
    }
    const observations = await page.evaluate(() => {
      __bossEntryNativeObserver.running = false; __blastlineTest.freeze(true);
      return { ...__bossEntryNativeObserver, productionBossHistory: __blastlineTest.getState().bossHistory };
    });
    check(`${label}:nativeClockProgresses`, observations.samples.length > 30 && observations.samples.at(-1).simulationTime > 2, { samples: observations.samples.length, last: observations.samples.at(-1)?.simulationTime });
    const history = observations.productionBossHistory.at(-1);
    check(`${label}:initialWarningTiming`, Math.abs((history?.firstWarningAt ?? -1) - 1.05) < 1e-9,
      { actualUpdateEvent: history?.firstWarningAt, firstRafObservation: observations.firstWarning?.bossTime, expected: 1.05,
        scope: 'Production event time gates correctness; rAF observation can occur after several catch-up steps.' });
    check(`${label}:initialShotTiming`, Math.abs((history?.firstShotAt ?? -1) - 119 / 60) < 1e-9,
      { actualUpdateEvent: history?.firstShotAt, firstRafObservation: observations.firstShot?.bossTime, expected: 119 / 60 });
    report.motion.push({ label, viewport, initial, observations, pictures }); persist(); await context.close();
  }
  report.complete = true;
} finally {
  report.pass = report.complete && report.checks.every(item => item.pass) && !report.errors.length && !report.failedRequests.length && !report.httpErrors.length;
  report.changedRuntimeFiles = snapshot.changedFiles(); persist();
  await browser.close(); await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify({ output, complete: report.complete, pass: report.pass, checks: report.checks.length,
    failures: report.checks.filter(item => !item.pass), errors: report.errors, failedRequests: report.failedRequests, httpErrors: report.httpErrors }));
}
if (!report.pass) process.exitCode = 1;
