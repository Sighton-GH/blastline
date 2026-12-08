// Real production fireBurst/drawPlayer paths; deterministic poses and native
// keyboard motion are labelled separately. This is not a performance test.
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
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (child.error) throw child.error; process.exit(child.status ?? 1);
}
const root = path.resolve(process.env.BLASTLINE_MUZZLE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: root, encoding: 'utf8' }))) throw Error('Muzzle validation requires a committed runtime');
const label = process.argv.find(x => x.startsWith('--label='))?.slice(8) || 'review';
if (!/^[a-z0-9-]+$/.test(label)) throw Error('Use a simple output label');
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `muzzle-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const report = { startedAt: new Date().toISOString(), revision, runtimeSha256: snapshot.sha256, complete: false, acceptanceEligible: false,
  toolSha256: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'), lock,
  scope: 'Actual production firing and complete drawing. Frozen labelled poses establish exact emitted-barrel alignment. Ordered native ArrowRight observations use a QA volley trigger at the captured pose; they are not an unmodified natural run. Canvas command observers delegate every original command; no production source is rewritten.',
  checks: [], poses: [], captures: [], errors: [], httpErrors: [], console: [] };
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => { report.checks.push({ name, pass: Boolean(pass), details }); save(); };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html'), bytes = snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not in immutable snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
async function pose(page, name, fixture = null) {
  const result = await page.evaluate(async fixture => {
    const q = __blastlineTest, { createProjection, projectGround } = await import('/src/projection.mjs');
    if (fixture) q.combatFixture({ player: { troops: 1, veterans: fixture.veteran ? 1 : 0, projectiles: 1, fireRate: 10, _visualLean: fixture.lean } });
    q.freeze(true);
    const before = q.projectileAudit().bullets.length, emitted = q.fireNow()[0];
    const audit = q.projectileAudit(), projection = createProjection(innerWidth, innerHeight);
    const origins = audit.bullets.slice(before).map(bullet => ({ barrel: bullet.barrel,
      ...projectGround(projection, bullet.originX, bullet.originY), world: { x: bullet.originX, y: bullet.originY } }));
    __muzzleCommands = { cores: [], halos: [] };
    __captureMuzzles = true; try { q.drawAtInterpolation(1); } finally { __captureMuzzles = false; }
    const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d'), scale = canvas.width / innerWidth;
    const pixels = origins.map(p => ({ barrel: p.barrel, rgba: Array.from(ctx.getImageData(Math.round(p.x * scale) - 1, Math.round(p.y * scale) - 1, 3, 3).data) }));
    const leanFromOrigins = origins.length === 2 ? Math.atan2(origins[1].y - origins[0].y, origins[1].x - origins[0].x) : null;
    return { emitted, origins, commands: __muzzleCommands, pixels, state: q.getState(), leanFromOrigins,
      flashAudit: q.muzzleFlashAudit?.() || null };
  }, fixture);
  report.poses.push({ name, ...result });
  const expected = result.origins.length;
  check(`${name}:complete-volley`, expected > 0 && expected === result.emitted, { expected, emitted: result.emitted });
  for (const kind of ['cores', 'halos']) {
    const commands = result.commands[kind];
    check(`${name}:${kind}-match-emitted-barrels`, commands.length === expected && result.origins.every(origin => commands.some(command => Math.hypot(origin.x - command.x, origin.y - command.y) < 1e-6)),
      { emittedOrigins: result.origins, actualCommands: commands });
  }
  const file = `${name}.png`; await page.screenshot({ path: path.join(output, file) }); report.captures.push(file); save();
  return result;
}

try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), customFlags: [] };
  for (const [viewportLabel, viewport] of [['portrait', { width: 390, height: 844 }], ['landscape', { width: 1365, height: 768 }]]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 }), page = await context.newPage();
    page.on('pageerror', error => report.errors.push({ viewportLabel, kind: 'page', message: error.stack || error.message }));
    page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ viewportLabel, kind: 'request', url: request.url(), error: request.failure()?.errorText }); });
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ viewportLabel, url: response.url(), status: response.status() }); });
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) report.console.push({ viewportLabel, type: message.type(), text: message.text() }); });
    await page.addInitScript(() => {
      globalThis.__captureMuzzles = false; globalThis.__muzzleCommands = { cores: [], halos: [] };
      const arc = CanvasRenderingContext2D.prototype.arc, drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.arc = function(x, y, r, ...rest) {
        if (__captureMuzzles && this.canvas.id === 'game' && typeof this.fillStyle === 'string' && this.fillStyle.toLowerCase() === '#fff3a8') __muzzleCommands.cores.push({ x, y, radius: r, alpha: this.globalAlpha });
        return arc.call(this, x, y, r, ...rest);
      };
      CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
        if (__captureMuzzles && this.canvas.id === 'game' && image.width === 64 && image.height === 64 && args.length === 4 && this.globalCompositeOperation === 'lighter' && Math.abs(this.globalAlpha - .7) < 1e-6) {
          __muzzleCommands.halos.push({ x: args[0] + args[2] / 2, y: args[1] + args[3] / 2, width: args[2], height: args[3], alpha: this.globalAlpha });
        }
        return drawImage.call(this, image, ...args);
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.locator('#playBtn').click();
    for (const [name, veteran, lean] of [['ordinary-still', false, 0], ['veteran-still', true, 0], ['veteran-left-lean', true, -.06], ['veteran-right-lean', true, .06]]) {
      await pose(page, `${viewportLabel}-${name}`, { veteran, lean });
    }
    await page.evaluate(() => { __blastlineTest.combatFixture({ autoFire: true, player: { troops: 1, veterans: 1, projectiles: 1, fireRate: 10, protectedFor: 100 } }); __blastlineTest.freeze(false); });
    const initialX = await page.evaluate(() => __blastlineTest.getState().playerX);
    await page.keyboard.down('ArrowRight');
    const motion = [];
    for (let frame = 0; frame < 3; frame++) {
      await page.waitForTimeout(75);
      motion.push(await pose(page, `${viewportLabel}-native-right-${frame}`));
      await page.evaluate(() => __blastlineTest.freeze(false));
    }
    await page.keyboard.up('ArrowRight'); await page.evaluate(() => __blastlineTest.freeze(true));
    check(`${viewportLabel}:native-input-produced-motion-and-lean`, motion.at(-1).state.playerX > initialX + .03 && motion.every(p => Math.abs(p.leanFromOrigins) > .001),
      { initialX, samples: motion.map(p => ({ playerX: p.state.playerX, lean: p.leanFromOrigins })) });
    await context.close();
  }
  report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close(); await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noBrowserErrors', report.errors.length === 0 && report.httpErrors.length === 0 && !report.console.some(x => x.type === 'error'));
  check('noRuntimeSourceChange', report.changedOnDisk.length === 0, report.changedOnDisk);
  report.pass = report.complete && report.checks.every(c => c.pass); save();
}
console.log(JSON.stringify({ output, complete: report.complete, pass: report.pass, failedChecks: report.checks.filter(c => !c.pass).map(c => c.name), errors: report.errors }));
if (!report.pass) process.exitCode = 1;
