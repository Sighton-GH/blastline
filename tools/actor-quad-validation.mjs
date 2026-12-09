// Isolated rendering experiment. No production source is changed on disk.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { summarizeIntervals } from './browser-metrics.mjs';
import { analyzeCpuProfile, analyzeTrace } from './cpu-profile-analysis.mjs';

const lock = '/workspace/scratch/d24462a695cd/browser-validation.lock';
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' },
  });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const toolRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.BLASTLINE_PROFILE_ROOT || toolRoot);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const revision = git('rev-parse', 'HEAD'), snapshot = captureRuntimeSnapshot(root);
if (!snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision))) throw Error('Commit the runtime before running the experiment');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const moduleBytes = fs.readFileSync(path.join(toolRoot, 'tools/experiments/actor-quad-replay.mjs'));
let served = snapshot.read('src/game.js').toString();
for (const name of ['drawEnemies', 'drawPlayer']) {
  const needle = `function ${name}() {`;
  if (served.split(needle).length !== 2) throw Error(`Expected one production ${name}`);
  served = served.replace(needle, `function ${name}Production() {`);
}
const rigNeedle = 'function drawBossRig(';
if (served.split(rigNeedle).length !== 2) throw Error('Expected one production boss rig');
served = served.replace(rigNeedle, 'function drawBossRigProduction(');
const loopNeedle = 'function loop(timestamp) {';
if (served.split(loopNeedle).length !== 2) throw Error('Expected one production loop');
served = `import { createActorCapture } from '/__diagnostic/actor-quad-replay.mjs';\n` +
  served.replace(loopNeedle, `${loopNeedle}\n  if (globalThis.__actorReplayStopped) return;`);
served += `
let actorCapture = null;
function drawEnemies(){return actorCapture ? actorCapture.layer('enemies',drawEnemiesProduction) : drawEnemiesProduction();}
function drawPlayer(){return actorCapture ? actorCapture.layer('player',drawPlayerProduction) : drawPlayerProduction();}
function drawBossRig(...args){return actorCapture ? actorCapture.tag('boss-rig',()=>drawBossRigProduction(...args)) : drawBossRigProduction(...args);}
globalThis.__actorDiagnostic = {
  prepare(){globalThis.__actorReplayStopped=true;qaFrozen=true;setupStressScene();qaFrozen=true;
    for(let i=0;i<180;i++)update(SIM_STEP);ambientTime=12;renderAlpha=1;accumulator=0;draw();
    actorCapture=createActorCapture(ctx);actorCapture.begin();try{draw();}finally{actorCapture.finish();}
    this.raw=actorCapture;actorCapture=null;
    return {state:getStateSnapshot(),simulationTime,ambientTime,renderAlpha,renderQualityScale,
      css:{width:W,height:H},backing:{width:canvas.width,height:canvas.height},contextAttributes:ctx.getContextAttributes()};},
  metadata(){const raw=this.raw;return {commands:raw.commands,omitted:raw.omitted,unsupported:raw.unsupported,
    images:raw.images.map(({image,...metadata})=>metadata)};}
};
`;
const timing = process.argv.includes('--timing');
const atlasExperiment = process.argv.includes('--atlas');
const atlasModuleBytes = atlasExperiment ? fs.readFileSync(path.join(toolRoot, 'tools/experiments/actor-atlas-replay.mjs')) : null;
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07',
  `actor-${atlasExperiment ? 'atlas' : 'quad'}-${timing ? 'timing' : 'pixels'}-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify({ revision, sha256: snapshot.sha256, files: snapshot.manifest }) + '\n');
const report = { startedAt: new Date().toISOString(), complete: false, acceptanceEligible: false, timingRequested: timing, atlasRequested: atlasExperiment,
  scope: 'Exact production enemy/player drawImage stream from a frozen three-second stress scene, including any image-based actor shadows. Non-image paths, text, UI, physics and other layers are omitted from BOTH replays. Frozen image replay is not a game or release-performance gate. No browser launch flags are changed.',
  revision, sourceSha256: snapshot.sha256, servedGameSha256: sha(served), toolSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  replayModuleSha256: sha(moduleBytes), atlasModuleSha256: atlasModuleBytes ? sha(atlasModuleBytes) : null, lock, viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1,
  checks: [], trials: [], profiles: [], synchronizedTrials: [], errors: [], console: [] };
const persist = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
const check = (name, pass, details = null) => report.checks.push({ name, pass: Boolean(pass), details });
const writeDataUrl = (name, url) => {
  if (!url.startsWith('data:image/png;base64,')) throw Error('Expected PNG data URL');
  fs.writeFileSync(path.join(output, name), Buffer.from(url.slice('data:image/png;base64,'.length), 'base64'));
};
persist();
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const file = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
  const data = file === '__diagnostic/actor-quad-replay.mjs' ? moduleBytes : file === '__diagnostic/actor-atlas-replay.mjs' ? atlasModuleBytes : file === 'src/game.js' ? served : snapshot.read(file);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not in frozen runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  report.browser = { version: browser.version(), executable: process.env.BLASTLINE_CHROMIUM_PATH || 'Playwright bundled Chromium', customFlags: [] };
  const browserCdp = await browser.newBrowserCDPSession();
  report.systemInfo = await browserCdp.send('SystemInfo.getInfo');
  const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: report.deviceScaleFactor });
  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.stack || error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) report.console.push({ type: message.type(), text: message.text() }); });
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.errors.push(`request:${request.url()}:${request.failure()?.errorText}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.click('#playBtn');
  report.fixture = await page.evaluate(() => __actorDiagnostic.prepare());
  const metadata = await page.evaluate(() => __actorDiagnostic.metadata());
  fs.writeFileSync(path.join(output, 'image-commands.json'), JSON.stringify(metadata) + '\n');
  report.commandSha256 = sha(JSON.stringify(metadata.commands));
  report.capture = { images: metadata.images, commands: metadata.commands.length, omitted: metadata.omitted, unsupported: metadata.unsupported,
    layers: Object.fromEntries(['enemies', 'player'].map(layer => [layer, metadata.commands.filter(command => command.layer === layer).length])),
    compositeCounts: Object.fromEntries([...new Set(metadata.commands.map(command => command.composite))].map(mode => [mode, metadata.commands.filter(command => command.composite === mode).length])),
    croppedImages: metadata.commands.filter(command => command.args.length === 8).length,
    bossRigImages: metadata.commands.filter(command => command.call === 'boss-rig').length };
  check('captureHasBothProductionActorLayers', report.capture.layers.enemies > 0 && report.capture.layers.player >= 60, report.capture.layers);
  check('captureIncludesCroppedBossRig', report.capture.bossRigImages >= 3 &&
    metadata.commands.filter(command => command.call === 'boss-rig').every(command => command.args.length === 8), report.capture.bossRigImages);
  check('noUnsupportedImageState', metadata.unsupported.length === 0, metadata.unsupported);
  await page.evaluate(() => {
    const label = document.createElement('div'); label.id = 'actorDiagnosticLabel';
    label.textContent = 'DIAGNOSTIC · FULL PRODUCTION FRAME · FROZEN AT 3 SECONDS';
    label.style.cssText = 'position:fixed;z-index:2147483647;bottom:8px;left:8px;padding:7px;background:#701b25;color:white;font:bold 12px system-ui';
    document.body.append(label);
  });
  await page.screenshot({ path: path.join(output, 'full-production-frame.png') });
  persist();
  if (metadata.unsupported.length) throw Error('Exact replay refuses unsupported production image state');
  const pixels = await page.evaluate(async atlasRequested => {
    const helpers = await import('/__diagnostic/actor-quad-replay.mjs');
    const atlasHelpers = atlasRequested ? await import('/__diagnostic/actor-atlas-replay.mjs') : null;
    const raw = __actorDiagnostic.raw, fixture = document.querySelector('#game');
    const width = fixture.width, height = fixture.height;
    const images = await helpers.canonicalImages(raw.images);
    const attributes = fixture.getContext('2d').getContextAttributes();
    const options = { originalImages: true, desynchronized: attributes.desynchronized };
    const original = helpers.canvasReplay(raw.commands, images, width, height, options);
    const canonical = helpers.canvasReplay(raw.commands, images, width, height, { ...options, originalImages: false });
    original.draw(); canonical.draw();
    const originalPixels = helpers.readSurface(original.canvas), canonicalPixels = helpers.readSurface(canonical.canvas);
    const result = { canonicalSourceComparison: helpers.comparePixels(originalPixels.pixels, canonicalPixels.pixels),
      imageHashes: images.map(({ id, pixelSha256 }) => ({ id, pixelSha256 })), canvasAttributes: original.attributes,
      originalPng: originalPixels.canvas.toDataURL(), canonicalPng: canonicalPixels.canvas.toDataURL() };
    globalThis.__actorPixelSurfaces = { canvas: originalPixels.canvas, canonical: canonicalPixels.canvas };
    const gpu = helpers.webglReplay(raw.commands, images, width, height);
    result.webgl = gpu.metadata || gpu;
    if (gpu.available) {
      gpu.draw();
      const gpuPixels = helpers.readSurface(gpu.canvas), originalOpaque = helpers.readSurface(originalPixels.canvas, '#06131e');
      const gpuOpaque = helpers.readSurface(gpuPixels.canvas, '#06131e');
      result.transparentComparison = helpers.comparePixels(originalPixels.pixels, gpuPixels.pixels);
      result.opaqueComparison = helpers.comparePixels(originalOpaque.pixels, gpuOpaque.pixels);
      result.glError = gpu.gl.getError(); result.contextLost = gpu.gl.isContextLost();
      result.gpuPng = gpuPixels.canvas.toDataURL();
      __actorPixelSurfaces.webgl = gpuPixels.canvas;
      // A visibly labeled analytical error image is distinct from screenshots.
      const diff = document.createElement('canvas'); diff.width = width; diff.height = height;
      const d = diff.getContext('2d'), delta = d.createImageData(width, height);
      for (let i = 0; i < delta.data.length; i += 4) {
        const difference = Math.max(...[0, 1, 2].map(c => Math.abs(originalOpaque.pixels[i + c] - gpuOpaque.pixels[i + c])));
        delta.data[i] = Math.min(255, difference * 8); delta.data[i + 3] = 255;
      }
      d.putImageData(delta, 0, 0); result.diffPng = diff.toDataURL();
      if (atlasRequested) {
        let atlasStatic, atlasDynamic;
        try {
          const atlasOptions = { maxTextureSize: gpu.maxTextureSize, maxAtlasSize: 2048, padding: 2 };
          atlasStatic = atlasHelpers.webglAtlasReplay(raw.commands, images, width, height, atlasOptions);
          atlasDynamic = atlasHelpers.webglAtlasReplay(raw.commands, images, width, height, { ...atlasOptions, dynamicVertices: true });
          if (!atlasStatic.available || !atlasDynamic.available) throw Error('Atlas GL context unavailable under unchanged flags');
          const staticAudit = atlasHelpers.atlasPixelAudit(atlasStatic.atlas, images);
          const dynamicAudit = atlasHelpers.atlasPixelAudit(atlasDynamic.atlas, images);
          let destinationsUnchanged = true;
          for (let index = 0; index < raw.commands.length; index++) {
            const before = raw.commands[index], after = atlasStatic.translatedCommands[index], source = images[before.image];
            const a = helpers.normalizeImageRect(source.width, source.height, before.args);
            const b = helpers.normalizeImageRect(atlasStatic.atlas.plan.width, atlasStatic.atlas.plan.height, after.args);
            if (Boolean(a) !== Boolean(b) || (a && ['dx', 'dy', 'dw', 'dh'].some(key => a[key] !== b[key])) ||
                before.image !== after.atlasOriginalImage || before.alpha !== after.alpha || before.composite !== after.composite || before.smoothing !== after.smoothing ||
                before.quality !== after.quality || before.layer !== after.layer || before.call !== after.call ||
                ['a', 'b', 'c', 'd', 'e', 'f'].some(key => before.transform[key] !== after.transform[key])) destinationsUnchanged = false;
          }
          atlasStatic.draw(); const staticPixels = helpers.readSurface(atlasStatic.canvas);
          atlasDynamic.draw(); const dynamicPixels = helpers.readSurface(atlasDynamic.canvas);
          const staticOpaque = helpers.readSurface(staticPixels.canvas, '#06131e');
          result.atlas = { available: true, staticMetadata: atlasStatic.metadata, dynamicMetadata: atlasDynamic.metadata,
            staticSourceAudit: staticAudit, dynamicSourceAudit: dynamicAudit, destinationsUnchanged,
            vsOriginalGlTransparent: helpers.comparePixels(gpuPixels.pixels, staticPixels.pixels),
            vsOriginalGlOpaque: helpers.comparePixels(gpuOpaque.pixels, staticOpaque.pixels),
            vsCanvasTransparent: helpers.comparePixels(originalPixels.pixels, staticPixels.pixels),
            vsCanvasOpaque: helpers.comparePixels(originalOpaque.pixels, staticOpaque.pixels),
            dynamicVsStatic: helpers.comparePixels(staticPixels.pixels, dynamicPixels.pixels),
            staticGlError: atlasStatic.gl.getError(), dynamicGlError: atlasDynamic.gl.getError(),
            staticContextLost: atlasStatic.gl.isContextLost(), dynamicContextLost: atlasDynamic.gl.isContextLost() };
          result.atlasPng = staticPixels.canvas.toDataURL(); result.atlasDynamicPng = dynamicPixels.canvas.toDataURL();
          result.atlasTexturePng = atlasStatic.atlas.canvas.toDataURL();
          const atlasDiff = document.createElement('canvas'); atlasDiff.width = width; atlasDiff.height = height;
          const atlasDiffCtx = atlasDiff.getContext('2d'), atlasDelta = atlasDiffCtx.createImageData(width, height);
          for (let i = 0; i < atlasDelta.data.length; i += 4) {
            let difference = 0;
            for (let c = 0; c < 4; c++) difference = Math.max(difference, Math.abs(gpuOpaque.pixels[i + c] - staticOpaque.pixels[i + c]));
            atlasDelta.data[i] = Math.min(255, difference * 8); atlasDelta.data[i + 3] = 255;
          }
          atlasDiffCtx.putImageData(atlasDelta, 0, 0); result.atlasDiffGlPng = atlasDiff.toDataURL();
          __actorPixelSurfaces.atlas = staticPixels.canvas; __actorPixelSurfaces['atlas-dynamic'] = dynamicPixels.canvas;
        } catch (error) { result.atlas = { available: false, error: error.stack || error.message }; }
        finally { atlasStatic?.dispose?.(); atlasDynamic?.dispose?.(); }
      }
      gpu.dispose();
    }
    globalThis.__actorReplayInputs = { helpers, atlasHelpers, raw, images, width, height, options };
    // Readback surfaces are not reused for timing; neither backend gains a
    // readback-induced mode switch from this pixel-only comparison.
    return result;
  }, atlasExperiment);
  for (const [key, name] of [['originalPng', 'raw-actor-images-canvas.png'], ['canonicalPng', 'raw-actor-images-canonical.png'],
    ['gpuPng', 'raw-actor-images-webgl.png'], ['diffPng', 'analytical-error-8x-red.png'],
    ['atlasPng', 'raw-actor-images-atlas.png'], ['atlasDynamicPng', 'raw-actor-images-atlas-dynamic.png'], ['atlasTexturePng', 'raw-padded-atlas-texture.png'],
    ['atlasDiffGlPng', 'analytical-atlas-vs-original-gl-error-8x-red.png']]) {
    if (pixels[key]) { writeDataUrl(name, pixels[key]); delete pixels[key]; }
  }
  report.pixels = pixels;
  check('canonicalImagesPreserveExactCanvasPixels', pixels.canonicalSourceComparison.changed === 0, pixels.canonicalSourceComparison);
  if (pixels.webgl.available) {
    check('allCapturedImagesBecomeQuads', pixels.webgl.quads === report.capture.commands, { images: report.capture.commands, quads: pixels.webgl.quads });
    check('webglHasNoErrorOrLostContext', pixels.glError === 0 && !pixels.contextLost, { error: pixels.glError, contextLost: pixels.contextLost });
  }
  if (atlasExperiment) {
    check('atlasContextsAvailable', pixels.atlas?.available, pixels.atlas?.error || null);
    if (pixels.atlas?.available) {
      const a = pixels.atlas;
      check('atlasRetainsAllQuadsAndDestinations', a.destinationsUnchanged && a.staticMetadata.quads === report.capture.commands && a.dynamicMetadata.quads === report.capture.commands);
      check('atlasSourcePixelsAndGuardsExact', [a.staticSourceAudit, a.dynamicSourceAudit].every(audit => audit.interiorChangedPixels === 0 && audit.guardChangedPixels === 0), { static: a.staticSourceAudit, dynamic: a.dynamicSourceAudit });
      check('dynamicUploadPreservesStaticAtlasPixels', a.dynamicVsStatic.changed === 0, a.dynamicVsStatic);
      check('atlasHasNoGlErrorOrLostContext', a.staticGlError === 0 && a.dynamicGlError === 0 && !a.staticContextLost && !a.dynamicContextLost);
    }
  }
  // Pixel differences are recorded, not converted into a made-up pass threshold.
  // Visual review decides whether the experiment is worth timing or pursuing.
  report.outcome = pixels.webgl.available ? 'Pixel comparison collected; visual review required.' : 'WebGL context unavailable under the unchanged browser configuration. No timing comparison is possible.';
  persist();
  const pixelModes = pixels.webgl.available ? ['canvas', 'webgl', ...(pixels.atlas?.available ? ['atlas', 'atlas-dynamic'] : [])] : ['canvas'];
  for (const mode of pixelModes) {
    await page.evaluate(mode => {
      document.querySelector('#actorPixelPreview')?.remove();
      for (const child of document.body.children) child.style.display = 'none';
      const stage = document.createElement('div'); stage.id = 'actorPixelPreview';
      stage.style.cssText = 'position:fixed;inset:0;background:#06131e;z-index:2147483646';
      const surface = __actorPixelSurfaces[mode];
      surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; stage.append(surface);
      const label = document.createElement('div');
      label.textContent = `DIAGNOSTIC · ACTOR IMAGE STREAM · ${mode.toUpperCase()} · ALL NON-IMAGE DRAWING OMITTED`;
      label.style.cssText = 'position:fixed;top:8px;left:8px;padding:7px;background:#701b25;color:white;font:bold 12px system-ui';
      stage.append(label); document.body.append(stage);
    }, mode);
    await page.screenshot({ path: path.join(output, `actor-images-${mode}.png`) });
  }
  console.log(JSON.stringify({ phase: 'pixels-complete', output, webglAvailable: pixels.webgl.available,
    commands: report.capture.commands, comparisons: { canonical: pixels.canonicalSourceComparison, opaque: pixels.opaqueComparison } }));
  if (timing && pixels.webgl.available && report.checks.every(value => value.pass)) {
    report.timingScope = 'Fresh replay surfaces; original production image objects on Canvas, same pixel-verified canonical content uploaded once to GL. Contiguous texture/blend batches preserve order. No gl.finish/readback in timed frames. Own native rAF draws every callback; game loop and simulation stopped equally. CPU and trace sampling follow cadence separately. Copy trial copies the combined actor stream once; production interleaves other layers between enemies and player, so an ordered integration can require additional passes/copies.';
    report.timedRendererMetadata = await page.evaluate(atlasEnabled => {
      const { helpers, atlasHelpers, raw, images, width, height, options } = __actorReplayInputs;
      const canvas = helpers.canvasReplay(raw.commands, images, width, height, options);
      const gpu = helpers.webglReplay(raw.commands, images, width, height);
      if (!gpu.available) throw Error('Timed WebGL context became unavailable');
      const atlasOptions = { maxTextureSize: gpu.maxTextureSize, maxAtlasSize: 2048, padding: 2 };
      const atlasStatic = atlasEnabled ? atlasHelpers.webglAtlasReplay(raw.commands, images, width, height, atlasOptions) : null;
      const atlasDynamic = atlasEnabled ? atlasHelpers.webglAtlasReplay(raw.commands, images, width, height, { ...atlasOptions, dynamicVertices: true }) : null;
      if (atlasEnabled && (!atlasStatic.available || !atlasDynamic.available)) throw Error('Timed atlas context became unavailable');
      const copy = document.createElement('canvas'); copy.width = width; copy.height = height;
      const copyCtx = copy.getContext('2d', { alpha: true, colorSpace: 'srgb', desynchronized: options.desynchronized });
      for (const child of document.body.children) child.style.display = 'none';
      const stage = document.createElement('div');
      stage.style.cssText = 'position:fixed;inset:0;background:#06131e;z-index:2147483646';
      document.body.append(stage);
      const label = document.createElement('div');
      label.style.cssText = 'position:fixed;bottom:8px;left:8px;padding:7px;background:#701b25;color:#fff;font:bold 12px system-ui;z-index:2147483647';
      const surfaces = [canvas.canvas, gpu.canvas, atlasStatic?.canvas, atlasDynamic?.canvas, copy].filter(Boolean);
      for (const surface of surfaces) {
        surface.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:none'; stage.append(surface);
      }
      stage.append(label);
      const replay = globalThis.__actorReplay = { canvas, gpu, atlasStatic, atlasDynamic, copy, stage, label, running: false };
      replay.currentGpu = () => replay.mode.startsWith('atlas-dynamic') ? atlasDynamic : replay.mode.startsWith('atlas') ? atlasStatic : gpu;
      replay.select = mode => {
        for (const surface of surfaces) surface.style.display = 'none';
        if (!['canvas', 'webgl', 'copy', ...(atlasEnabled ? ['atlas', 'atlas-dynamic', 'atlas-copy', 'atlas-dynamic-copy'] : [])].includes(mode)) throw Error(`Unknown replay ${mode}`);
        replay.mode = mode;
        const visible = mode === 'canvas' ? canvas.canvas : mode.endsWith('copy') ? copy : replay.currentGpu().canvas;
        if (!visible) throw Error(`Unknown replay ${mode}`);
        visible.style.display = 'block'; label.textContent = `DIAGNOSTIC · ACTOR IMAGES ONLY · ${mode.toUpperCase()} · PATHS / UI / PHYSICS OMITTED`;
        replay.mode = mode;
      };
      replay.draw = () => {
        if (replay.mode === 'canvas') canvas.draw();
        else { const renderer = replay.currentGpu(); renderer.draw(); if (replay.mode.endsWith('copy')) { copyCtx.clearRect(0, 0, width, height); copyCtx.drawImage(renderer.canvas, 0, 0); } }
      };
      replay.completeReadback = () => {
        // A complete RGBA readback forces completion on both APIs. A one-pixel
        // Canvas read could leave other deferred tiles unmeasured. Allocate a
        // fresh GL array just as getImageData returns a fresh Canvas image.
        let pixels;
        if (replay.mode !== 'canvas' && !replay.mode.endsWith('copy')) {
          const renderer = replay.currentGpu();
          pixels = new Uint8Array(width * height * 4);
          renderer.gl.readPixels(0, 0, width, height, renderer.gl.RGBA, renderer.gl.UNSIGNED_BYTE, pixels);
        } else pixels = (replay.mode === 'canvas' ? canvas.ctx : copyCtx).getImageData(0, 0, width, height).data;
        let checksum = 0;
        for (let i = 0; i < pixels.length; i += 4093) checksum = (checksum + pixels[i]) >>> 0;
        return { bytes: pixels.byteLength, checksum };
      };
      replay.sample = (mode, duration, synchronized = false) => new Promise(resolve => {
        if (replay.running) throw Error('Replay already running');
        replay.running = true; replay.select(mode);
        const started = performance.now(), raw = { raf: [], starts: [], submissions: [], durationMs: 0,
          synchronized, readbackCosts: [], completedFrameCosts: [], readbackCount: 0, readbackBytes: 0, readbackChecksum: null };
        function frame(timestamp) {
          raw.raf.push(timestamp); const start = performance.now(); raw.starts.push(start);
          replay.draw(); raw.submissions.push(performance.now() - start);
          if (synchronized) {
            const fenceStart = performance.now(), completed = replay.completeReadback();
            raw.readbackCosts.push(performance.now() - fenceStart);
            raw.completedFrameCosts.push(performance.now() - start);
            raw.readbackCount++; raw.readbackBytes = completed.bytes; raw.readbackChecksum = completed.checksum;
          }
          if (performance.now() - started < duration) requestAnimationFrame(frame);
          else { replay.running = false; raw.durationMs = performance.now() - started; resolve(raw); }
        }
        requestAnimationFrame(frame);
      });
      return { canvas: canvas.attributes, originalGl: gpu.metadata, atlasStatic: atlasStatic?.metadata || null, atlasDynamic: atlasDynamic?.metadata || null };
    }, atlasExperiment);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const compactSummary = values => { const { rawIntervals, ...stats } = summarizeIntervals(values); return stats; };
    const intervals = values => values.slice(1).map((value, index) => value - values[index]);
    const groups = atlasExperiment ? [
      { pair: 'Canvas vs original GL ABBA', modes: ['canvas', 'webgl', 'webgl', 'canvas'] },
      { pair: 'Original GL vs static atlas ABBA', modes: ['webgl', 'atlas', 'atlas', 'webgl'] },
      { pair: 'Static atlas vs rebuilt/uploaded atlas ABBA', modes: ['atlas', 'atlas-dynamic', 'atlas-dynamic', 'atlas'] },
      { pair: 'Original GL copy vs static atlas copy ABBA', modes: ['copy', 'atlas-copy', 'atlas-copy', 'copy'] },
      { pair: 'Static atlas copy vs rebuilt/uploaded atlas copy ABBA', modes: ['atlas-copy', 'atlas-dynamic-copy', 'atlas-dynamic-copy', 'atlas-copy'] },
    ] : [
      { pair: 'Canvas vs direct GL ABBA', modes: ['canvas', 'webgl', 'webgl', 'canvas'] },
      { pair: 'Canvas vs GL-to-Canvas copy ABBA', modes: ['canvas', 'copy', 'copy', 'canvas'] },
    ];
    const schedule = groups.flatMap(({ pair, modes }) => modes.map(mode => ({ pair, mode })));
    report.trialSchedule = schedule;
    for (const [index, { mode, pair }] of schedule.entries()) {
      await page.evaluate(mode => __actorReplay.sample(mode, 500), mode);
      const raw = await page.evaluate(mode => __actorReplay.sample(mode, 4000), mode);
      report.trials.push({ index, pair, mode,
        cpuThrottlingRate: 4, raw, raf: compactSummary(intervals(raw.raf)), drawWall: compactSummary(intervals(raw.starts)), submissions: compactSummary(raw.submissions) });
      persist();
      console.log(JSON.stringify({ phase: 'cadence-trial-complete', index, mode, rafP95: report.trials.at(-1).raf.p95, output }));
    }
    for (const mode of ['canvas', 'webgl', 'copy', ...(atlasExperiment ? ['atlas', 'atlas-dynamic', 'atlas-copy', 'atlas-dynamic-copy'] : [])]) {
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start');
      const cpuFrames = await page.evaluate(mode => __actorReplay.sample(mode, 2500), mode);
      const { profile } = await cdp.send('Profiler.stop'); await cdp.send('Profiler.disable');
      fs.writeFileSync(path.join(output, `${mode}-cpu.json.gz`), zlib.gzipSync(JSON.stringify(profile)));
      const cpu = analyzeCpuProfile(profile);
      fs.writeFileSync(path.join(output, `${mode}-cpu-analysis.json`), JSON.stringify(cpu, null, 2) + '\n');
      await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8',
        transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip' });
      const traceFrames = await page.evaluate(mode => __actorReplay.sample(mode, 2500), mode);
      const completed = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end'); const { stream } = await completed;
      const chunks = [];
      for (;;) { const chunk = await cdp.send('IO.read', { handle: stream }); chunks.push(Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8')); if (chunk.eof) break; }
      await cdp.send('IO.close', { handle: stream }); const bytes = Buffer.concat(chunks);
      fs.writeFileSync(path.join(output, `${mode}-trace.json.gz`), bytes);
      const trace = analyzeTrace(JSON.parse(zlib.gunzipSync(bytes).toString()));
      fs.writeFileSync(path.join(output, `${mode}-trace-analysis.json`), JSON.stringify(trace, null, 2) + '\n');
      report.profiles.push({ mode, cpuFrames, traceFrames, topCpu: cpu.functions.slice(0, 15), topTrace: trace.timings.slice(0, 25) });
      persist();
    }
    report.synchronizedScope = 'Separate completion-fenced diagnostic AFTER all native cadence/profiles: every full draw is followed by a full-surface RGBA readback (Canvas getImageData, GL readPixels, or destination Canvas getImageData after GL copy). Both APIs allocate fresh full-size pixel arrays. These timings include synchronization, readback, allocation and checksum costs and are not native presentation or release-gate measurements.';
    for (const [index, { mode, pair }] of schedule.entries()) {
      await page.evaluate(mode => __actorReplay.sample(mode, 250, true), mode);
      const raw = await page.evaluate(mode => __actorReplay.sample(mode, 1500, true), mode);
      report.synchronizedTrials.push({ index, pair, mode,
        cpuThrottlingRate: 4, raw, raf: compactSummary(intervals(raw.raf)), drawWall: compactSummary(intervals(raw.starts)),
        submissions: compactSummary(raw.submissions), readback: compactSummary(raw.readbackCosts), completedFrame: compactSummary(raw.completedFrameCosts) });
      check(`synchronized:${index}:completeReadbackEveryDraw`, raw.readbackCount === raw.starts.length &&
        raw.readbackBytes === report.fixture.backing.width * report.fixture.backing.height * 4 && raw.readbackCount > 0,
        { draws: raw.starts.length, readbacks: raw.readbackCount, bytes: raw.readbackBytes });
      persist();
      console.log(JSON.stringify({ phase: 'synchronized-trial-complete', index, mode, completedP95: report.synchronizedTrials.at(-1).completedFrame.p95, output }));
    }
    report.final = await page.evaluate(() => ({ glError: __actorReplay.gpu.gl.getError(), contextLost: __actorReplay.gpu.gl.isContextLost(),
      atlas: [__actorReplay.atlasStatic, __actorReplay.atlasDynamic].filter(Boolean).map(renderer => ({ error: renderer.gl.getError(), contextLost: renderer.gl.isContextLost(), metadata: renderer.metadata })),
      state: __blastlineTest.getState(), audio: __blastlineTest.audioAudit() }));
    check('timedContextRemainsValid', report.final.glError === 0 && !report.final.contextLost, report.final);
    if (atlasExperiment) check('timedAtlasContextsRemainValid', report.final.atlas.length === 2 && report.final.atlas.every(renderer => renderer.error === 0 && !renderer.contextLost));
    report.outcome = 'Paired frozen image-only cadence, CPU and trace collected; review visual agreement and end-to-end copy cost. No production change or release claim.';
  }
  report.complete = true;
  await context.close();
} catch (error) { report.errors.push(error.stack || error.message); }
finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  report.endedAt = new Date().toISOString(); report.changedOnDisk = snapshot.changedFiles();
  check('noBrowserConsoleErrors', !report.console.some(message => message.type === 'error'), report.console.filter(message => message.type === 'error'));
  report.collectionSucceeded = report.complete && !report.errors.length && report.checks.every(value => value.pass);
  persist();
}
console.log(JSON.stringify({ output, complete: report.complete, collectionSucceeded: report.collectionSucceeded,
  outcome: report.outcome, errors: report.errors, checks: report.checks.map(({ name, pass }) => ({ name, pass })) }, null, 2));
if (!report.collectionSucceeded) process.exitCode = 1;
