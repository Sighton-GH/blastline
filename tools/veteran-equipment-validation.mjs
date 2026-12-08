// Targeted dry-weapon raster proof. All live Canvas commands delegate unchanged;
// this is a correctness/art fixture, never a frame-pacing benchmark.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const lock = process.env.BLASTLINE_BROWSER_LOCK || '/tmp/blastline-browser.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const root = path.resolve(process.env.BLASTLINE_VETERAN_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
// Freeze all assets referenced by the playable page together with its source.
const runtimeRoots = ['index.html', 'styles.css', 'src', 'assets/blastline', 'assets/favicon.svg', 'assets/portrait.webp'];
const snapshot = captureRuntimeSnapshot(root, runtimeRoots);
if (!snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: root, encoding: 'utf8' }))) throw Error('Veteran art proof requires a committed runtime');
const label = process.argv.find(arg => arg.startsWith('--label='))?.slice(8) || 'review';
if (!/^[a-z0-9-]+$/.test(label)) throw Error('Use a simple output label');
const matcherSource = fs.readFileSync(new URL('./veteran-canvas-match.mjs', import.meta.url));
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `veteran-equipment-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'veteran-canvas-match.mjs'), matcherSource);
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const report = { startedAt: new Date().toISOString(), revision, runtimeSha256: snapshot.sha256,
  toolSha256: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  matcherSha256: crypto.createHash('sha256').update(matcherSource).digest('hex'),
  complete: false, acceptanceEligible: false, lock, checks: [], poses: [], captures: [], errors: [], httpErrors: [], console: [], blockedAssets: [],
  scope: 'Dry weapon screenshots precede actual fireBurst calls. Recorded production drawImage sources/transforms are sampled directly; projected bores must match both actual emitted origins both before and during the documented firing recoil. Native ArrowRight poses use real rAF/keyboard motion with firing disabled between labelled QA volley triggers. Missing-image context intentionally aborts all36 player-frame requests and distinguishes them from unexpected errors. No production source rewrite or draw omission.' };
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => { report.checks.push({ name, pass: Boolean(pass), details }); save(); };
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const bytes = file === '_validation/veteran-canvas-match.mjs' ? matcherSource : snapshot.read(file);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes || 'Not in immutable snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;

async function capturePose(page, name, options = null, shootingCapture = false) {
  const dry = await page.evaluate(options => {
    const q = __blastlineTest;
    if (options) {
      q.combatFixture({ player: { troops: options.troops || 1, veterans: options.troops || 1,
        formationDensity: options.troops > 1 ? 4 : 0, projectiles: 1, protectedFor: 0, _visualLean: options.lean || 0 } });
      if (options.role) q.setUpgradeTiers({ [options.role]: 1 });
      q.setWaveTime(options.clock || 0);
    }
    q.freeze(true); __veteranDraws = []; __recordVeteranDraws = true;
    try { q.drawAtInterpolation(1); } finally { __recordVeteranDraws = false; }
    return { state: q.getState(), flashes: q.muzzleFlashAudit?.().flashes || [], commandCount: __veteranDraws.length,
      cache: q.veteranEquipmentAudit?.() || null };
  }, options);
  const dryFile = `${name}-dry.png`;
  await page.screenshot({ path: path.join(output, dryFile) }); report.captures.push(dryFile);
  const proof = await page.evaluate(async includeFiring => {
    const q = __blastlineTest, { createProjection, projectGround } = await import('/src/projection.mjs');
    const { SQUAD_MUZZLE_ANCHORS } = await import('/src/projectiles.mjs');
    const { compareCanvasMuzzlePair } = await import('/_validation/veteran-canvas-match.mjs');
    const prior = q.projectileAudit().bullets.length, emitted = q.fireNow()[0];
    const bullets = q.projectileAudit().bullets.slice(prior), projection = createProjection(innerWidth, innerHeight);
    const canvas = document.querySelector('#game'), screenContext = canvas.getContext('2d'), finalMatrix = screenContext.getTransform(), dpr = finalMatrix.a;
    const groups = new Map();
    for (const bullet of bullets) {
      const group = groups.get(bullet.shooter) || [];
      group.push({ barrel: bullet.barrel, ...projectGround(projection, bullet.originX, bullet.originY) });
      groups.set(bullet.shooter, group);
    }
    function sourcePixels(image) {
      let data = __veteranPixelCache.get(image);
      if (!data) {
        const copy = document.createElement('canvas'); copy.width = image.width; copy.height = image.height;
        const target = copy.getContext('2d'); target.drawImage(image, 0, 0);
        data = target.getImageData(0, 0, copy.width, copy.height).data;
        __veteranPixelCache.set(image, data);
      }
      return data;
    }
    const luminance = p => .2126 * p[0] + .7152 * p[1] + .0722 * p[2];
    function portPixels(image, frame, barrel) {
      const anchor = SQUAD_MUZZLE_ANCHORS[frame], h = image.height;
      const x = image.width / 2 + (anchor.x + barrel * .055) * h, y = (1 + anchor.y) * h;
      const inside = x - .023 * h >= 0 && x + .023 * h < image.width && y - .012 * h >= 0 && y + .012 * h < h;
      if (!inside) return { x, y, inside, legible: false };
      const data = sourcePixels(image), aperture = [], rim = [];
      const radiusX = .024 * h + .5, radiusY = .012 * h + .5;
      for (let iy = Math.max(0, Math.floor(y - radiusY)); iy <= Math.min(h - 1, Math.ceil(y + radiusY)); iy++)
        for (let ix = Math.max(0, Math.floor(x - radiusX)); ix <= Math.min(image.width - 1, Math.ceil(x + radiusX)); ix++) {
          const dx = Math.abs(ix + .5 - x), dy = Math.abs(iy + .5 - y);
          const offset = (iy * image.width + ix) * 4, pixel = Array.from(data.slice(offset, offset + 4));
          if (pixel[3] < 224) continue;
          if (dx <= .013 * h + .5 && dy <= .007 * h + .5) aperture.push({ x: ix, y: iy, rgba: pixel });
          if (dx >= .013 * h && dx <= radiusX && dy <= radiusY) rim.push({ x: ix, y: iy, rgba: pixel });
        }
      const darkPixel = aperture.reduce((best, pixel) => !best || luminance(pixel.rgba) < luminance(best.rgba) ? pixel : best, null);
      const brightPixel = rim.reduce((best, pixel) => !best || luminance(pixel.rgba) > luminance(best.rgba) ? pixel : best, null);
      const dark = darkPixel ? luminance(darkPixel.rgba) : null;
      const bright = brightPixel ? luminance(brightPixel.rgba) : null;
      return { x, y, inside, dark, bright, contrast: dark == null || bright == null ? null : bright - dark,
        darkPixel, brightPixel, apertureSamples: aperture.length, rimSamples: rim.length,
        legible: dark != null && bright != null && dark <= 110 && bright >= 110 && bright - dark >= 30 };
    }
    function findActorDraws(expected, height) {
      const matches = [];
      let nearest = null;
      for (const command of __veteranDraws) {
        if (command.args.length !== 4 || Math.abs(command.args[3] - height) > 1e-6) continue;
        for (let frame = 0; frame < 4; frame++) {
          const alignment = compareCanvasMuzzlePair(command.args, command.transform, dpr, expected, SQUAD_MUZZLE_ANCHORS[frame]);
          const error = alignment.rawError, projected = alignment.projected;
          if (Number.isFinite(error) && (!nearest || error < nearest.error)) nearest = { frame, projected, error, alignment,
            transform: command.transform, args: command.args, source: { width: command.image.width, height: command.image.height } };
          if (alignment.match) matches.push({ command, frame, projected, error, alignment });
        }
      }
      return { matches, nearest };
    }
    const actors = [];
    for (const [shooter, ports] of groups) {
      ports.sort((a, b) => a.barrel - b.barrel);
      if (ports.length !== 2 || ports[0].barrel !== -1 || ports[1].barrel !== 1) { actors.push({ shooter, ports, pair: false }); continue; }
      const height = Math.hypot(ports[1].x - ports[0].x, ports[1].y - ports[0].y) / .11;
      const expected = ports.map(p => ({ ...p, y: p.y - height * .012 }));
      const { matches, nearest } = findActorDraws(expected, height);
      const matched = matches.length === 1 ? matches[0] : null;
      const screenPixels = expected.map(p => ({ barrel: p.barrel, x: p.x, y: p.y,
        rgba: Array.from(screenContext.getImageData(Math.round(p.x * dpr) - 1, Math.round(p.y * dpr) - 1, 3, 3).data) }));
      actors.push({ shooter, pair: true, height, expected, matches: matches.length, nearest, screenPixels,
        ...(matched ? { source: { width: matched.command.image.width, height: matched.command.image.height },
          frame: matched.frame, projected: matched.projected, error: matched.error, alignment: matched.alignment,
          ports: [-1, 1].map(barrel => ({ barrel, ...portPixels(matched.command.image, matched.frame, barrel) })) } : {}) });
    }
    const firing = [];
    if (includeFiring) {
      __veteranDraws = []; __recordVeteranDraws = true;
      try { q.drawAtInterpolation(1); } finally { __recordVeteranDraws = false; }
      for (const actor of actors) {
        if (!actor.pair) continue;
        const { matches, nearest } = findActorDraws(groups.get(actor.shooter), actor.height);
        firing.push({ shooter: actor.shooter, matches: matches.length, nearest, alignment: matches[0]?.alignment });
      }
    }
    return { emitted, bullets: bullets.length, actors, firing, cache: q.veteranEquipmentAudit?.() || null, dpr,
      finalMatrix: [finalMatrix.a, finalMatrix.b, finalMatrix.c, finalMatrix.d, finalMatrix.e, finalMatrix.f] };
  }, shootingCapture);
  const entry = { name, dry, ...proof }; report.poses.push(entry);
  check(`${name}:dry-weapon-without-flash-cover`, dry.flashes.length === 0, dry.flashes);
  check(`${name}:complete-twin-volley`, proof.emitted > 0 && proof.emitted === proof.bullets && proof.actors.length > 0 && proof.actors.every(a => a.pair), { emitted: proof.emitted, bullets: proof.bullets, actors: proof.actors.length });
  check(`${name}:actual-image-transforms-match-native-representation`, proof.actors.every(a => a.matches === 1 && a.alignment?.match && a.alignment.precisionError <= 1e-6),
    proof.actors.map(a => ({ shooter: a.shooter, matches: a.matches, rawError: a.error, model: a.alignment?.model, precisionError: a.alignment?.precisionError })));
  const boreSummary = proof.actors.map(actor => ({ shooter: actor.shooter,
    ports: actor.ports?.map(({ barrel, inside, dark, bright, contrast, legible }) => ({ barrel, inside, dark, bright, contrast, legible })) }));
  check(`${name}:both-uncropped-metal-bores-visible`, proof.actors.every(a => a.ports?.every(p => p.inside && p.legible)), boreSummary);
  if (shootingCapture) {
    check(`${name}:recoiled-art-matches-actual-fired-origins`, proof.firing.length === proof.actors.length &&
      proof.firing.every(actor => actor.matches === 1 && actor.alignment?.match && actor.alignment.precisionError <= 1e-6),
      proof.firing.map(actor => ({ shooter: actor.shooter, matches: actor.matches, rawError: actor.alignment?.rawError,
        precisionError: actor.alignment?.precisionError })));
    const file = `${name}-firing.png`; await page.screenshot({ path: path.join(output, file) }); report.captures.push(file);
  }
  save(); return entry;
}

async function createPage(viewportLabel, viewport, deviceScaleFactor = 1, missing = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor }), page = await context.newPage();
  const controlled = url => missing && /\/assets\/blastline\/characters\/player-run-[^/]+\.webp$/.test(url);
  if (missing) await page.route('**/assets/blastline/characters/player-run-*.webp', route => { report.blockedAssets.push(route.request().url()); return route.abort('failed'); });
  page.on('pageerror', error => report.errors.push({ viewportLabel, kind: 'page', message: error.stack || error.message }));
  page.on('requestfailed', request => { if (!controlled(request.url()) && request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push({ viewportLabel, kind: 'request', url: request.url(), error: request.failure()?.errorText }); });
  page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ viewportLabel, url: response.url(), status: response.status() }); });
  page.on('console', message => {
    if (!['error', 'warning'].includes(message.type())) return;
    const url = message.location()?.url || '';
    report.console.push({ viewportLabel, type: message.type(), text: message.text(), url, expectedMissingAsset: controlled(url) });
  });
  await page.addInitScript(() => {
    globalThis.__recordVeteranDraws = false; globalThis.__veteranDraws = []; globalThis.__veteranPixelCache = new WeakMap();
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (__recordVeteranDraws && this.canvas.id === 'game') {
        const m = this.getTransform(); __veteranDraws.push({ image, args, transform: [m.a, m.b, m.c, m.d, m.e, m.f] });
      }
      return drawImage.call(this, image, ...args);
    };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => ['true', 'partial'].includes(globalThis.__blastlineTest?.getState().assetsReady));
  const readiness = await page.evaluate(() => __blastlineTest.getState().assetsReady);
  check(`${viewportLabel}:expected-asset-readiness`, readiness === (missing ? 'partial' : 'true'), readiness);
  await page.locator('#playBtn').click();
  return { context, page };
}

try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), customFlags: [] };
  for (const [label, viewport, dpr] of [['portrait', { width: 390, height: 844 }, 1], ['landscape', { width: 1365, height: 768 }, 1], ['small-high-dpr', { width: 320, height: 568 }, 2]]) {
    const { context, page } = await createPage(label, viewport, dpr);
    const count = label === 'small-high-dpr' ? 2 : 4;
    for (let frame = 0; frame < count; frame++) await capturePose(page, `${label}-frame-${frame}`, { clock: frame / 10, lean: [0, -.06, .06, 0][frame] }, frame === 0);
    await capturePose(page, `${label}-small-lean-positive`, { clock: .2, lean: .0005 });
    await capturePose(page, `${label}-small-lean-negative`, { clock: .1, lean: -.0005 });
    if (label === 'portrait') {
      const roles = ['damage', 'fireRate', 'multishot', 'armor', 'piercing', 'criticalChance', 'projectileSpeed', 'ricochet'];
      for (const role of roles) for (let frame = 0; frame < 4; frame++)
        await capturePose(page, `${label}-role-${role}-frame-${frame}`, { role, clock: frame / 10, lean: [0, -.06, .06, 0][frame] });
    }
    if (label === 'small-high-dpr') {
      const compact = await capturePose(page, `${label}-sixty-veterans`, { troops: 90, clock: .2, lean: .045 });
      const microActors = compact.actors.filter(actor => actor.source?.height === 80).length;
      check(`${label}:actual-micro-art-used-under-crowd`, microActors > 0, { microActors, actors: compact.actors.length });
    }
    if (label !== 'small-high-dpr') {
      await capturePose(page, `${label}-sixty-veterans`, { troops: 90, clock: .2, lean: .045 });
      await page.evaluate(() => { __blastlineTest.combatFixture({ player: { troops: 1, veterans: 1, projectiles: 1, protectedFor: 0 } }); __blastlineTest.freeze(false); });
      const initialX = await page.evaluate(() => __blastlineTest.getState().playerX), samples = [];
      await page.keyboard.down('ArrowRight');
      for (let frame = 0; frame < 3; frame++) {
        await page.waitForTimeout(150);
        await page.waitForFunction(() => !__blastlineTest.muzzleFlashAudit().flashes.length);
        samples.push(await capturePose(page, `${label}-native-right-${frame}`, null, frame === 2));
        await page.evaluate(() => __blastlineTest.freeze(false));
      }
      await page.keyboard.up('ArrowRight'); await page.evaluate(() => __blastlineTest.freeze(true));
      check(`${label}:native-input-moved-the-weapon`, samples.at(-1).dry.state.playerX > initialX + .03,
        { initialX, positions: samples.map(s => s.dry.state.playerX) });
    }
    const audit = await page.evaluate(() => __blastlineTest.veteranEquipmentAudit?.() || null);
    check(`${label}:bounded-prepared-equipment`, audit?.full === 36 && audit?.lod === 36 && audit?.micro === 36 && audit?.fallback === 4 && audit?.surfaces === 112 && audit?.pixels <= 4_000_000, audit);
    await context.close();
  }
  const { context, page } = await createPage('missing-player-art', { width: 390, height: 844 }, 1, true);
  for (let frame = 0; frame < 4; frame++) await capturePose(page, `missing-player-art-frame-${frame}`, { clock: frame / 10, lean: frame % 2 ? .06 : -.06 }, frame === 0);
  const fallback = await page.evaluate(() => __blastlineTest.veteranEquipmentAudit?.() || null);
  check('missing-player-art:four-bounded-equipment-surfaces', fallback?.full === 0 && fallback?.lod === 0 && fallback?.micro === 0 && fallback?.fallback === 4 && fallback?.surfaces === 4 && fallback?.pixels <= 200_000, fallback);
  check('missing-player-art:all-thirty-six-requests-explicitly-blocked', new Set(report.blockedAssets).size === 36, { count: report.blockedAssets.length, unique: new Set(report.blockedAssets).size });
  await context.close(); report.complete = true;
} catch (error) { report.errors.push({ kind: 'runner', message: error.stack || error.message }); }
finally {
  if (browser) await browser.close(); await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noUnexpectedBrowserErrors', !report.errors.length && !report.httpErrors.length && !report.console.some(c => c.type === 'error' && !c.expectedMissingAsset));
  check('noRuntimeSourceChange', report.changedOnDisk.length === 0, report.changedOnDisk);
  report.pass = report.complete && report.checks.every(c => c.pass); save();
}
console.log(JSON.stringify({ output, complete: report.complete, pass: report.pass, failedChecks: report.checks.filter(c => !c.pass).map(c => c.name), errors: report.errors }));
if (!report.pass) process.exitCode = 1;
