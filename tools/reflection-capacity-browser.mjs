// Source-preserving, deliberately phased hostile-capacity fixture. Real rAF runs
// every measured interval; this is not a naturally acquired build or perf test.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', ['/workspace/scratch/d24462a695cd/browser-validation.lock', process.execPath,
    fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  process.exit(result.status ?? 1);
}
const ROOT = path.resolve(process.env.BLASTLINE_TEST_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const arg = (name, fallback) => { const index = process.argv.indexOf(name); return index < 0 ? fallback : process.argv[index + 1]; };
const followThrough = process.argv.includes('--follow-through');
const output = path.resolve(arg('--output', path.join(ROOT, 'docs/recovery/2026-12-07', `reflection-native-${Date.now()}`)));
if (fs.existsSync(path.join(output, 'report.json')) || fs.existsSync(path.join(output, 'progress.json'))) throw Error('Refusing to overwrite evidence');
const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(pathToFileURL(path.join(ROOT, 'tools/validation-snapshot.mjs')).href);
const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href : 'playwright');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(ROOT);
const matchesGitTree = snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8' }));
if (!matchesGitTree) throw Error('Runtime does not exactly match its committed Git revision');
const fixtureBytes = fs.readFileSync(path.join(ROOT, 'tools/legal-build-fixture.mjs'));
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify(snapshot.manifest, null, 2) + '\n');
const report = { startedAt: new Date().toISOString(), revision, harnessSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  followThrough,
  fixtureSha256: sha(fixtureBytes), snapshot: { sha256: snapshot.sha256, matchesGitTree },
  scope: 'Unmodified production runtime. Funded legal late-run build versus a stationary high-HP Marshal; isolated accepted warnings, real native rAF updates between explicit capture pauses. Not natural progression, human input, performance, or balance acceptance.',
  phaseSelection: 'Desktop warning begins after3fixed steps; portrait after2. These onset phases came from the earlier capacity investigation, whose raw files were lost in rollback. This fresh run independently records its own complete outcome; warning duration remains the production.95 seconds.',
  cases: [], errors: [], requests: [], complete: false, pass: false };
const save = name => fs.writeFileSync(path.join(output, name), JSON.stringify(report) + '\n');
save('progress.json');
const server = http.createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = relative === '__legal-build.mjs' ? fixtureBytes : snapshot.read(relative);
  if (!bytes) return response.writeHead(404).end();
  const mime = /\.m?js$/.test(relative) ? 'text/javascript' : relative.endsWith('.css') ? 'text/css' : relative.endsWith('.html') ? 'text/html' : 'application/octet-stream';
  response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.BLASTLINE_CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  report.browser = await browser.version();
  for (const viewport of [{ width: 1365, height: 768 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => { report.errors.push({ width: viewport.width, message: error.message }); save('progress.json'); });
    page.on('requestfailed', request => report.requests.push({ width: viewport.width, url: request.url(), error: request.failure()?.errorText }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    const build = await page.evaluate(async () => {
      const core = await import('/src/core.mjs');
      const { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
      const initial = makeLegalAdvancedBuild(core);
      let session = { ...core.createCleanRun(909, 'elite'), wave: initial.prerequisites.wave,
        bossesDefeated: initial.prerequisites.bossesDefeated,
        points: initial.prerequisites.suppliedPoints - initial.pointsSpent,
        player: initial.player, upgradeTiers: initial.upgradeTiers, purchaseCounts: initial.purchaseCounts,
        armoryPicks: initial.purchases.at(-1).picksThisVisit };
      let visit = initial.visits;
      const purchases = [...initial.purchases];
      for (let i = 0; i < 90; i++) {
        if (session.armoryPicks >= core.MAX_PICKS_PER_VISIT) { session.armoryPicks = 0; visit += 1; }
        const result = core.purchaseUpgrade(session, 'reinforcements');
        if (!result.ok) throw Error(`Illegal sustained fixture reinforcement: ${result.reason}`);
        session = result.session;
        purchases.push({ id: 'reinforcements', visit, cost: result.cost, picksThisVisit: session.armoryPicks });
      }
      if (visit > session.wave || core.buildLines(session).length > core.MAX_BUILD_LINES || core.buildItemCount(session) > core.itemCapFor(session)) throw Error('Fixture exceeds its progression budget');
      const q = __blastlineTest;
      q.combatFixture({ seed: 703, autoFire: true, player: session.player,
        boss: { archetype: 'marshal', x: 0, y: .75, previousX: 0, previousY: .75,
          hp: 1e9, maxHp: 1e9, dmgGate: 1, attackTimer: 1e9, reflectCount: 0 } });
      q.setDifficulty('elite'); q.setWave(9); q.setUpgradeTiers(session.upgradeTiers);
      q.freeze(true);
      return { ...initial, player: session.player, upgradeTiers: session.upgradeTiers, purchases,
        visits: visit, pointsSpent: initial.prerequisites.suppliedPoints - session.points,
        actualFixtureBoss: { archetype: 'marshal', wave: 9, hp: 1e9, dmgGate: 1, automaticAttackTimer: 1e9 },
        auditIdentityNote: 'combatFixture creates a template first boss before overriding the live Marshal; its existing history labels are template metadata, not the live archetype.' };
    });
    const entry = { viewport, build, snapshots: [], trace: [], complete: false, pass: false };
    report.cases.push(entry); save('progress.json');
    async function capture(label) {
      const state = await page.evaluate(() => { const q = __blastlineTest; q.freeze(true); q.drawAtInterpolation(1);
        const audit = q.projectileAudit();
        // Keep the relevant warning paths and exact physical/admission counts.
        // Player arrays and individual reflections are not this observer's claim.
        delete audit.bullets; delete audit.muzzle;
        audit.hostilePhysicalCount = audit.hostile.length;
        audit.hostileCountsByKind = audit.hostile.reduce((counts, shot) => { counts[shot.kind] = (counts[shot.kind] || 0) + 1; return counts; }, {});
        audit.hostile = audit.hostile.filter(shot => shot.kind === 'hazard' || shot.kind === 'lane');
        const state = q.getState(); delete state.sampleBullet; delete state.sampleBullets;
        return { seconds: q.ambient(), state, audit };
      });
      const file = `${viewport.width}-${label}.png`;
      await page.screenshot({ path: path.join(output, file) });
      entry.snapshots.push({ file, ...state }); save('progress.json');
      return state;
    }
    await page.evaluate(steps => { for (let i = 0; i < steps; i++) __blastlineTest.advance(1 / 60); }, viewport.width === 1365 ? 3 : 2);
    await capture('01-before-warning');
    entry.warning = await page.evaluate(() => {
      const q = __blastlineTest;
      return { at: q.ambient(), duration: .95, accepted: [q.warnLane(0, 'demolition', .95), q.warnLane(2, 'demolition', .95)],
        shotsBefore: q.getState().bossHistory.at(-1).shots };
    });
    await capture('02-warned');
    // Capture genuine native motion at intermediate points. Freezing is solely
    // for stable screenshots; no time, position, health or input is changed.
    const captures = [[.4, '03-warning-motion'], [.88, '04-imminent'], [1.05, '05-after-warning']];
    if (followThrough) captures.push([1.3, '06-shell-motion'], [1.55, '07-approach'], [1.85, '08-intercept']);
    for (const [offset, label] of captures) {
      const rows = await page.evaluate(target => new Promise(resolve => {
        const q = __blastlineTest, rows = [];
        q.freeze(false);
        const tick = () => {
          const state = q.getState(), audit = q.projectileAudit();
          const boss = state.bossHistory.at(-1);
          rows.push({ seconds: q.ambient(), state: state.state, troops: state.troops,
            physical: audit.hostile.length, kinds: audit.hostile.reduce((counts, shot) => { counts[shot.kind] = (counts[shot.kind] || 0) + 1; return counts; }, {}),
            warnings: state.telegraphs,
            boss: { warnings: boss.warnings, shots: boss.shots, firstWarningAt: boss.firstWarningAt, firstShotAt: boss.firstShotAt, hits: boss.hits, damageApplied: boss.damageApplied },
            logical: { returnsDue: audit.logical.returnsDue, returnsEmitted: audit.logical.returnsEmitted, returnsRejectedCapacity: audit.logical.returnsRejectedCapacity, bossHits: audit.logical.bossHits },
            capacity: audit.hostileCapacity || null });
          if (q.ambient() >= target || state.state === 'game-over') { q.freeze(true); resolve(rows); }
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }), entry.warning.at + offset);
      entry.trace.push(...rows); await capture(label);
    }
    const last = entry.snapshots.at(-1), boss = last.state.bossHistory.at(-1);
    entry.observedShots = boss.shots - entry.warning.shotsBefore;
    entry.peakPhysical = Math.max(...entry.trace.map(row => row.physical));
    entry.checks = { bothAccepted: entry.warning.accepted.every(Boolean), bothDelivered: entry.observedShots === 2,
      capRetained: entry.peakPhysical <= 150, remainedAlive: last.state.troops > 0 && last.state.state === 'boss',
      noCancelledPromise: last.state.telegraphs.length === 0 && entry.observedShots === 2 };
    entry.complete = true; entry.pass = Object.values(entry.checks).every(Boolean);
    console.log(JSON.stringify({ width: viewport.width, shots: entry.observedShots, peak: entry.peakPhysical, pass: entry.pass }));
    save('progress.json'); await context.close();
  }
  report.complete = report.cases.length === 2 && report.cases.every(entry => entry.complete);
} catch (error) {
  report.errors.push({ setup: error.stack || error.message });
} finally {
  report.finishedAt = new Date().toISOString(); report.snapshot.changedFiles = snapshot.changedFiles();
  report.pass = report.complete && report.cases.every(entry => entry.pass) && !report.errors.length && !report.requests.length;
  save('report.json'); await browser?.close(); await new Promise(resolve => server.close(resolve));
  console.log(JSON.stringify({ output, complete: report.complete, pass: report.pass, errors: report.errors.length, requests: report.requests.length }));
}
if (!report.pass) process.exitCode = 1;
