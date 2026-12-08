// Classify real native contact work. Instrumented cadence is not performance evidence.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit the exact runtime before observing');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const observer = fs.readFileSync(path.join(toolRoot, 'tools/experiments/contact-shape-observer.mjs'));
const fixture = fs.readFileSync(path.join(root, 'tools/legal-build-fixture.mjs'));
const anchor = '    budget-=cost;';
const original = snapshot.read('src/game.js').toString();
if (original.split(anchor).length !== 2) throw Error('Expected one admitted-contact budget anchor');
const game = "import { inspectContactShape } from '/__contact-shapes.mjs';\n" +
  original.replace(anchor, anchor + '\n    inspectContactShape(bullet,hits,bossTime);');
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  `contact-shapes-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
fs.writeFileSync(path.join(output, 'observer.mjs'), observer);
const report = { startedAt: new Date().toISOString(), complete: false, acceptanceEligible: false,
  scope: 'Served-only read-only counters on admitted contacts in native legal-build combat. Counters add work and can change JIT/timing. This report contains no performance acceptance result.',
  revision, sourceSha256: snapshot.sha256, servedGameSha256: sha(game), observerSha256: sha(observer), fixtureSha256: sha(fixture),
  toolSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1, cpuThrottlingRate: 1,
  fixtureOverrides: { formationDensity: 4, protectedFor: 1_000_000, frenzySeconds: 62 },
  phases: [], checks: [], errors: [], console: [], lock };
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const progress = phase => { report.phase = phase; save(); console.log(JSON.stringify({ output, phase })); };
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = file === 'src/game.js' ? game : file === '__contact-shapes.mjs' ? observer : file === '__legal-build.mjs' ? fixture : snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not in immutable snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser, collected = false;
async function observe(page) {
  return page.evaluate(() => ({ wallNow: performance.now(), clocks: __blastlineTest.clockAudit(),
    state: __blastlineTest.getState(), audit: __blastlineTest.projectileAudit().logical }));
}
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: 1 }), page = await context.newPage();
  page.on('pageerror', error => { report.errors.push({ kind: 'page', message: error.stack || error.message }); save(); });
  page.on('requestfailed', request => report.errors.push({ kind: 'request', url: request.url(), message: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) report.errors.push({ kind: 'http', url: response.url(), status: response.status() }); });
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) report.console.push({ type: message.type(), text: message.text() }); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => __blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn');
  report.build = await page.evaluate(async overrides => {
    const core = await import('/src/core.mjs'), { makeLegalAdvancedBuild } = await import('/__legal-build.mjs');
    const build = makeLegalAdvancedBuild(core), q = __blastlineTest;
    q.stressScene(); q.setBuild({ ...build.player, formationDensity: overrides.formationDensity, protectedFor: overrides.protectedFor });
    q.setUpgradeTiers(build.upgradeTiers); q.setFrenzy(overrides.frenzySeconds);
    return { ...build, maximumLines: core.MAX_BUILD_LINES, maximumPicksPerVisit: core.MAX_PICKS_PER_VISIT };
  }, report.fixtureOverrides);
  report.afterSetup = await observe(page);
  check('legalPurchaseRules', report.build.lines.length <= report.build.maximumLines && report.build.items <= report.build.itemCap && report.build.purchases.every(p => p.picksThisVisit <= report.build.maximumPicksPerVisit));
  progress('native-warmup');
  const start = Date.now(), simStart = report.afterSetup.clocks.simulationTime;
  while (Date.now() - start < 90_000) {
    await page.waitForTimeout(500);
    const now = await page.evaluate(() => __blastlineTest.clockAudit().simulationTime);
    if (now - simStart >= 6) break;
  }
  report.afterWarmup = await observe(page);
  check('loadedNativeWarmup', report.afterWarmup.clocks.simulationTime - simStart >= 6);
  if (!report.checks.at(-1).pass) throw Error('Loaded native warmup failed');
  for (let index = 0; index < 3; index++) {
    const entry = { index, before: await observe(page) }; report.phases.push(entry); progress(`counting:${index}`);
    await page.evaluate(() => __contactShapes.reset());
    await page.waitForTimeout(4000);
    entry.counters = await page.evaluate(() => __contactShapes.stop());
    entry.after = await observe(page);
    check(`phase:${index}:nativeProgress`, !entry.before.clocks.qaFrozen && !entry.after.clocks.qaFrozen && entry.after.clocks.simulationTime > entry.before.clocks.simulationTime);
    check(`phase:${index}:observedContacts`, entry.counters.logicalContactUpperBound > 0);
  }
  await context.close(); collected = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.complete = collected; report.endedAt = new Date().toISOString();
  check('noRuntimeChangesOnDisk', snapshot.changedFiles().length === 0);
  check('noConsoleErrors', !report.console.some(message => message.type === 'error'));
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  progress('browser-closed');
}
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded, errors: report.errors }));
if (!report.collectionSucceeded) process.exitCode = 1;
