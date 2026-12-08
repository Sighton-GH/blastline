import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { captureRuntimeSnapshot } from './validation-snapshot.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const result = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
const ROOT = process.env.BLASTLINE_TEST_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 128 * 1024 * 1024 });
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const before = git('rev-parse', process.env.BLASTLINE_BOSS_IMPACT_BEFORE || 'cc932db00b8a4f5717ffb32d9658519ce7f89848').toString().trim();
const after = git('rev-parse', process.env.BLASTLINE_BOSS_IMPACT_AFTER || 'HEAD').toString().trim();
const current = captureRuntimeSnapshot(ROOT);
function archive(revision) {
  const files = new Map(), manifest = {};
  for (const entry of git('ls-tree', '-rz', revision, '--', 'index.html', 'styles.css', 'src', 'assets').toString().split('\0').filter(Boolean)) {
    const separator = entry.indexOf('\t'), name = entry.slice(separator + 1);
    const [, kind, sha] = entry.slice(0, separator).split(' ');
    if (kind !== 'blob') throw Error(`Unexpected runtime object ${name}`);
    const bytes = current.manifest[name]?.gitBlobSha1 === sha ? current.read(name) : git('show', `${revision}:${name}`);
    const actual = crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if (actual !== sha) throw Error(`Runtime archive mismatch ${name}`);
    files.set(name, bytes); manifest[name] = { bytes: bytes.length, gitBlobSha1: sha, sha256: hash(bytes) };
  }
  return { files, manifest, sha256: hash(JSON.stringify(manifest)) };
}
const variants = { before: archive(before), after: archive(after) };
const toolPath = fileURLToPath(import.meta.url), helperPath = fileURLToPath(new URL('./validation-snapshot.mjs', import.meta.url));
const toolSha256 = hash(fs.readFileSync(toolPath)), helperSha256 = hash(fs.readFileSync(helperPath));
const output = path.join(ROOT, 'docs/visual-audit/recovery-2026-12-07', `boss-impact-${new Date().toISOString().replace(/[:.]/g, '-')}-${after.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const report = { before, after, toolSha256, helperSha256, startedAt: new Date().toISOString(), complete: false, pass: false,
  scope: 'Exact immutable production runtimes. Labelled single-round fixtures create a high-HP boss, expire its real entry card through fixed updates, then fire one actual squad round and inspect its real hit/fade. Separate native automatic-fire fixtures record genuine rAF motion and video with a high-HP boss/protected squad; these are not natural balanced runs, audio listening or performance acceptance. The render probe records actual Canvas sources/alpha and never changes game state or pixels.',
  snapshots: Object.fromEntries(Object.entries(variants).map(([name, value]) => [name, { sha256: value.sha256, manifest: value.manifest }])),
  captures: [], native: [], checks: [], errors: [] };
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report) + '\n');
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
save();

function installProbe() {
  const tagged = new WeakSet(), sourceIds = new WeakMap(), summaries = new WeakMap();
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  const probe = { active: false, calls: [], sources: [] };
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    const boss = tagged.has(image) || /\/boss\.webp(?:[?#]|$)/.test(image?.src || '');
    if (boss) tagged.add(image);
    if (boss && this.canvas.id !== 'game') tagged.add(this.canvas);
    if (probe.active && this.canvas.id === 'game') {
      if (args.length === 4 && args[0] === 0 && args[1] === 0 && args[2] === innerWidth && args[3] === innerHeight) probe.calls = [];
      if (boss && args.length === 8) {
        if (!sourceIds.has(image)) { sourceIds.set(image, probe.sources.length); probe.sources.push(image); }
        const m = this.getTransform();
        probe.calls.push({ sourceId: sourceIds.get(image), width: image.width, height: image.height, args,
          alpha: this.globalAlpha, blend: this.globalCompositeOperation, matrix: [m.a, m.b, m.c, m.d, m.e, m.f] });
      }
    }
    return draw.call(this, image, ...args);
  };
  if (typeof createImageBitmap === 'function') {
    const original = createImageBitmap.bind(globalThis);
    globalThis.createImageBitmap = async (...args) => {
      const result = await original(...args); if (tagged.has(args[0])) tagged.add(result); return result;
    };
  }
  probe.summary = async id => {
    const source = probe.sources[id];
    if (summaries.has(source)) return summaries.get(source);
    const canvas = document.createElement('canvas'); canvas.width = source.width; canvas.height = source.height;
    const g = canvas.getContext('2d'); draw.call(g, source, 0, 0);
    const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    let pixels = 0, red = 0, green = 0, blue = 0, chroma = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 250) {
      pixels++; red += data[i]; green += data[i + 1]; blue += data[i + 2];
      chroma += Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
    }
    const digest = await crypto.subtle.digest('SHA-256', data);
    const result = { width: canvas.width, height: canvas.height, pixels,
      opaqueMeanRgb: [red, green, blue].map(value => pixels ? value / pixels : null), meanChroma: pixels ? chroma / pixels : null,
      rgbaSha256: [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('') };
    summaries.set(source, result); return result;
  };
  globalThis.__bossImpactProbe = probe;
}

let browser = null, workCompleted = false;
const server = http.createServer((request, response) => {
  const parts = decodeURIComponent(new URL(request.url, 'http://local').pathname).replace(/^\/+/, '').split('/');
  const variant = parts.shift(), name = parts.join('/') || 'index.html', bytes = variants[variant]?.files.get(name);
  response.writeHead(bytes ? 200 : 404, { 'Content-Type': /\.m?js$/.test(name) ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.html') ? 'text/html' : 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(bytes || 'Absent from immutable runtime');
});
try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href : 'playwright');
  browser = await chromium.launch({ headless: true, executablePath: process.env.BLASTLINE_CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  report.browser = browser.version();
  async function open(variant, viewport, video = false) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1,
      ...(video ? { recordVideo: { dir: path.join(output, 'video'), size: viewport } } : {}) });
    await context.addInitScript(installProbe);
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push({ variant, viewport, kind: 'page', error: error.stack || error.message }));
    page.on('console', item => { if (item.type() === 'error') report.errors.push({ variant, viewport, kind: 'console', error: item.text() }); });
    page.on('requestfailed', request => report.errors.push({ variant, viewport, kind: 'request', url: request.url(), error: request.failure()?.errorText }));
    page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) report.errors.push({ variant, viewport, kind: 'http', url: response.url(), status: response.status() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    await page.evaluate(() => __blastlineTest.freeze(true)); return { context, page };
  }
  async function capture(page, variant, viewport, label) {
    const observation = await page.evaluate(async () => {
      const q = __blastlineTest, probe = __bossImpactProbe;
      probe.calls = []; probe.active = true; q.drawAtInterpolation(1); probe.active = false;
      const calls = probe.calls.map(call => ({ ...call }));
      const sources = Object.fromEntries(await Promise.all([...new Set(calls.map(call => call.sourceId))].map(async id => [id, await probe.summary(id)])));
      return { state: q.getState(), audit: q.projectileAudit(), visual: q.bossVisualAudit(), calls, sources,
        observedAt: { wallMs: performance.now(), timelineMs: document.timeline.currentTime, simulationSeconds: q.ambient() } };
    });
    const file = `${viewport.width}x${viewport.height}-${variant}-${label}.webp`, requestedAtUtc = new Date().toISOString();
    await page.screenshot({ path: path.join(output, file), type: 'webp', quality: 94 });
    const completedAtUtc = new Date().toISOString(), browserAfter = await page.evaluate(() => ({ wallMs: performance.now(), timelineMs: document.timeline.currentTime, simulationSeconds: __blastlineTest.ambient() }));
    const row = { variant, viewport, label, file, ...observation, screenshot: { requestedAtUtc, completedAtUtc, browserAfter,
      scope: 'State/source observation precedes screenshot request. Actual clocks bound the interval; native rAF can advance during capture.' } };
    report.captures.push(row); save(); return row;
  }
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }, { width: 320, height: 568 }]) for (const variant of ['before', 'after']) {
    const { context, page } = await open(variant, viewport);
    try {
      for (const phase of [1, 3]) {
        await page.evaluate(phase => {
          const q = __blastlineTest;
          q.combatFixture({ boss: { hp: 1e8 * (phase === 1 ? .9 : .2), maxHp: 1e8, phase, attackTimer: 99 },
            player: { troops: 1, veterans: 0, projectiles: 1, power: 1, protectedFor: 60 } });
          q.advance(2.5); q.setBossY(.68); q.setBossPhase(phase);
        }, phase);
        const cold = await capture(page, variant, viewport, `phase-${phase}-cold`);
        const hit = await page.evaluate(() => {
          const q = __blastlineTest, before = q.getState(), beforeHp = q.projectileAudit().boss.hp, emitted = q.fireNow(); let steps = 0;
          // Top-level bossHp is rounded for display. Fractional armor-resisted
          // hits must be observed through the exact combat value.
          while (steps < 120 && q.projectileAudit().boss.hp === beforeHp) { q.advance(1 / 60); steps++; }
          return { before, beforeHp, after: q.getState(), emitted, steps, audit: q.projectileAudit() };
        });
        check(`${variant}:${viewport.width}:${phase}:one-real-hit`, hit.audit.boss.hp < hit.beforeHp && hit.audit.logical.bossHits === 1 && hit.audit.bullets.length === 0, hit);
        const peak = await capture(page, variant, viewport, `phase-${phase}-peak`);
        await page.evaluate(() => __blastlineTest.advance(3 / 60));
        const fade = await capture(page, variant, viewport, `phase-${phase}-fade`);
        const maxAlpha = variant === 'after' ? .12 : .36, expectedColor = variant === 'after' ? [255, 233, 143] : [255, 255, 255];
        check(`${variant}:${viewport.width}:${phase}:actual-armor-and-mask`, cold.calls.length === 3 && peak.calls.length === 6 && fade.calls.length === 6
          && peak.calls.slice(0, 3).every(call => call.alpha === 1) && peak.calls.slice(3).every(call => Math.abs(call.alpha - maxAlpha) < 1e-12)
          && fade.calls.slice(3).every(call => Math.abs(call.alpha - (.085 - 3 / 60) / .085 * maxAlpha) < 1e-12),
        { coldCalls: cold.calls, peakCalls: peak.calls, fadeCalls: fade.calls });
        const mask = peak.sources[peak.calls[3]?.sourceId];
        check(`${variant}:${viewport.width}:${phase}:actual-mask-color`, mask?.pixels > 0 && mask.opaqueMeanRgb.every((value, index) => Math.abs(value - expectedColor[index]) <= 1), mask);
      }
    } finally { await context.close(); }
  }
  for (const row of report.captures.filter(row => row.variant === 'after')) {
    const reference = report.captures.find(before => before.variant === 'before' && before.viewport.width === row.viewport.width && before.label === row.label);
    check(`${row.viewport.width}:${row.label}:combat-state-identical`, JSON.stringify(row.state) === JSON.stringify(reference.state)
      && JSON.stringify(row.audit) === JSON.stringify(reference.audit));
    check(`${row.viewport.width}:${row.label}:base-armor-identical`, row.sources[row.calls[0]?.sourceId]?.rgbaSha256 === reference.sources[reference.calls[0]?.sourceId]?.rgbaSha256);
  }
  for (const variant of ['before', 'after']) {
    const viewport = { width: 1365, height: 768 }, { context, page } = await open(variant, viewport, true);
    try {
      await page.evaluate(() => {
        const q = __blastlineTest;
        q.combatFixture({ autoFire: true, boss: { hp: 2e7, maxHp: 1e8, phase: 3, y: .68, previousY: .68, attackTimer: 99 },
          player: { troops: 24, veterans: 0, projectiles: 2, fireRate: 12, power: 1, protectedFor: 60 } });
        const probe = __bossImpactProbe, record = { running: true, frames: [], startedAt: performance.now() };
        probe.active = true;
        function observe(timestamp) {
          if (!record.running) return;
          const state = q.getState();
          record.frames.push({ timestamp, receivedAt: performance.now(), simulation: q.ambient(), hp: state.boss?.hp ?? null,
            calls: probe.calls.map(call => ({ ...call })), hits: q.projectileAudit().logical.bossHits });
          requestAnimationFrame(observe);
        }
        globalThis.__bossImpactNative = record; q.resumeRealtime(); requestAnimationFrame(observe);
      });
      const pictures = [];
      for (let index = 0; index < 6; index++) {
        await page.waitForTimeout(350);
        const file = `1365x768-${variant}-native-${index}.webp`, startedAt = new Date().toISOString();
        await page.screenshot({ path: path.join(output, file), type: 'webp', quality: 94 });
        pictures.push({ file, startedAt, completedAt: new Date().toISOString() });
      }
      const observations = await page.evaluate(() => {
        __bossImpactNative.running = false; __bossImpactProbe.active = false; __blastlineTest.freeze(true);
        return { ...__bossImpactNative, state: __blastlineTest.getState(), audit: __blastlineTest.projectileAudit() };
      });
      report.native.push({ variant, viewport, pictures, observations });
      const litFrames = observations.frames.filter(frame => frame.calls.length === 6);
      check(`${variant}:native-hits-and-clock`, observations.frames.length > 30 && observations.audit.logical.bossHits > 20
        && observations.frames.at(-1).simulation > observations.frames[0].simulation + 1 && litFrames.length > 10,
      { frames: observations.frames.length, litFrames: litFrames.length, hits: observations.audit.logical.bossHits });
      check(`${variant}:native-actual-feedback-bound`, litFrames.every(frame => frame.calls.slice(3).every(call => call.alpha > 0 && call.alpha <= (variant === 'after' ? .12 : .36) + 1e-12)));
    } finally {
      const video = page.video(); await context.close();
      if (video) fs.renameSync(await video.path(), path.join(output, `${variant}-native.webm`));
    }
    save();
  }
  check('complete-expected-capture-scope', report.captures.length === 36
    && new Set(report.captures.map(row => `${row.variant}:${row.viewport.width}:${row.label}`)).size === 36
    && report.native.length === 2 && new Set(report.native.map(row => row.variant)).size === 2
    && report.native.every(row => row.pictures.length === 6));
  workCompleted = true;
} catch (error) {
  report.errors.push({ kind: 'observer', error: error.stack || String(error) });
} finally {
  if (browser) try { await browser.close(); } catch (error) { report.errors.push({ kind: 'browser-close', error: String(error) }); }
  if (server.listening) try { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  catch (error) { report.errors.push({ kind: 'server-close', error: String(error) }); }
  check('tool-and-helper-unchanged', hash(fs.readFileSync(toolPath)) === toolSha256 && hash(fs.readFileSync(helperPath)) === helperSha256);
  report.complete = workCompleted;
  report.endedAt = new Date().toISOString();
  report.pass = report.complete && report.checks.every(item => item.pass) && !report.errors.length;
  save();
  console.log(JSON.stringify({ output, before, after, complete: report.complete, pass: report.pass, captures: report.captures.length,
    native: report.native.length, checks: report.checks.length, failures: report.checks.filter(item => !item.pass).map(item => item.name), errors: report.errors }));
  process.exitCode = report.pass ? 0 : 1;
}
