import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { installFrameProbe, measureFrames, normalizeRefreshQuantization, summarizeFrameWindow } from './browser-metrics.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { makeLegalAdvancedBuild } from './legal-build-fixture.mjs';
import { writeValidationCheckpoint } from './validation-checkpoint.mjs';
import { assessBossEntrance } from './boss-entry-observation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REVISION = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const SNAPSHOT = captureRuntimeSnapshot(ROOT);
const RUNTIME_MATCHES_REVISION = snapshotMatchesGitTree(SNAPSHOT, execFileSync('git', ['ls-tree', '-r', REVISION], { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
const DIRTY = !RUNTIME_MATCHES_REVISION || Boolean(execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ROOT, encoding: 'utf8' }).trim());
// The catalog assertions and browser must use the same captured implementation.
const CORE = await import(`data:text/javascript;base64,${SNAPSHOT.read('src/core.mjs').toString('base64')}`);
const { SHOP_CATALOG } = CORE;
const FIRST_ARMORY_IDS = ['reinforcements', 'damage', 'heavyOrdnance', 'fireRate', 'armor'];
const WAVE_TWO_ARMORY_IDS = [...FIRST_ARMORY_IDS, 'piercing', 'criticalChance', 'extraLife'];
const WAVE_THREE_ARMORY_IDS = [...WAVE_TWO_ARMORY_IDS, 'multishot', 'projectileSpeed', 'logistics'];
const RUN_ID = `${new Date().toISOString().replace(/[:.]/g, '-')}-${REVISION.slice(0, 12)}${DIRTY ? '-dirty' : ''}`;
const OUTPUT_NAME = `recovery-2026-12-07/${process.env.BLASTLINE_RUN_LABEL ? `${process.env.BLASTLINE_RUN_LABEL}-` : ''}${RUN_ID}`;
const OUTPUT = path.join(ROOT, 'docs', 'visual-audit', OUTPUT_NAME);
const FULL_SOAK = process.env.BLASTLINE_FULL_SOAK === '1';
const PERF_ONLY = process.argv.includes('--perf-only');
const FUNCTIONAL_ONLY = process.argv.includes('--functional-only');
const CAPTURES_ONLY = process.argv.includes('--captures-only');
const BROWSER_NAME = process.env.BLASTLINE_BROWSER || 'chromium';
const STRESS_DURATION_MS = FULL_SOAK ? 60_000 : 8_000;
const SOAK_DURATION_MS = FULL_SOAK ? 300_000 : 15_000;
const NORMAL_DURATION_MS = FULL_SOAK ? 8_000 : 3_000;
fs.mkdirSync(OUTPUT, { recursive: true });

const MIME = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.md', 'text/markdown; charset=utf-8'],
  ['.png', 'image/png'], ['.svg', 'image/svg+xml'], ['.webp', 'image/webp'],
]);

const server = http.createServer((request, response) => {
  const requestPath = new URL(request.url, 'http://127.0.0.1').pathname;
  const relative = decodeURIComponent(requestPath === '/' ? '/index.html' : requestPath).replace(/^\/+/, '');
  const target = path.resolve(ROOT, relative);
  if (!target.startsWith(`${ROOT}${path.sep}`)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  const captured = SNAPSHOT.read(relative);
  if (captured) {
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': MIME.get(path.extname(target)) || 'application/octet-stream' });
    response.end(captured);
    return;
  }
  if (SNAPSHOT.owns(relative)) {
    response.writeHead(404).end('Not present in the runtime snapshot');
    return;
  }
  fs.readFile(target, (error, data) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end(error.message);
      return;
    }
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': MIME.get(path.extname(target)) || 'application/octet-stream' });
    response.end(data);
  });
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});

const baseURL = `http://127.0.0.1:${server.address().port}`;
const engine = { chromium, firefox, webkit }[BROWSER_NAME];
if (!engine) throw new Error(`Unsupported browser: ${BROWSER_NAME}`);
const launchOptions = {
  headless: true,
  ...(process.env.BLASTLINE_CHROMIUM_PATH && BROWSER_NAME === 'chromium' ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}),
};
const browser = await engine.launch(launchOptions);
const browserVersion = browser.version();
const errors = [];
const failedRequests = [];
const httpErrors = [];
const requests = new Set();
const checks = {};
const failures = [];
const captures = {};
const performance = {};
const sectionProgress = {};
const performanceEvidence = {};

function checkpoint(phase, details = null) {
  writeValidationCheckpoint(OUTPUT, {
    phase, details, revision: REVISION, dirty: DIRTY,
    runtimeMatchesRevision: RUNTIME_MATCHES_REVISION,
    sourceSnapshot: { capturedAt: SNAPSHOT.capturedAt, sha256: SNAPSHOT.sha256, bytes: SNAPSHOT.bytes, servedFrozenRuntime: true },
    browser: { name: BROWSER_NAME, version: browserVersion },
    scope: PERF_ONLY ? 'performance-only' : FUNCTIONAL_ONLY ? 'functional-only' : CAPTURES_ONLY ? 'captures-only' : 'all',
    fullSoak: FULL_SOAK,
    durations: { normalMs: NORMAL_DURATION_MS, stressMs: STRESS_DURATION_MS, soakMs: SOAK_DURATION_MS },
    sectionProgress, checks, failures: failures.map(({ name }) => name),
    performanceEvidence, captureNames: Object.keys(captures),
    consoleErrors: errors, failedRequests, httpErrors,
  });
}

function retainPerformance(name) {
  const filename = `performance-${name}.json`;
  fs.writeFileSync(path.join(OUTPUT, filename), `${JSON.stringify(performance[name], null, 2)}\n`);
  performanceEvidence[name] = filename;
  checkpoint(`performance:${name}:completed`);
}

// Persist source identity before any long section. Completed raw performance
// samples are also written immediately; a later process reset cannot erase them.
fs.writeFileSync(path.join(OUTPUT, 'source-snapshot.json'), `${JSON.stringify({ revision: REVISION, runtimeMatchesRevision: RUNTIME_MATCHES_REVISION, capturedAt: SNAPSHOT.capturedAt, sha256: SNAPSHOT.sha256, manifest: SNAPSHOT.manifest }, null, 2)}\n`);
checkpoint('browser-ready');

function record(name, pass, details = null) {
  checks[name] = Boolean(pass);
  if (!pass) failures.push({ name, details });
}

function observe(page, label) {
  page.on('console', message => { if (message.type() === 'error') errors.push(`${label}:console:${message.text()}`); });
  page.on('pageerror', error => errors.push(`${label}:page:${error.message}`));
  page.on('request', request => requests.add(new URL(request.url()).pathname));
  page.on('response', response => { if (response.status() >= 400) httpErrors.push(`${label}:${response.status()}:${response.url()}`); });
  page.on('requestfailed', request => {
    const errorText = request.failure()?.errorText;
    if (errorText !== 'net::ERR_ABORTED') failedRequests.push(`${label}:${request.url()}:${errorText}`);
  });
}

async function runSection(name, callback) {
  const prior = new Set(browser.contexts());
  const previousFailures = failures.length;
  sectionProgress[name] = { status: 'running', startedAt: new Date().toISOString() };
  checkpoint(`${name}:started`);
  try { await callback(); } catch (error) {
    failures.push({ name: `${name}:exception`, details: error.stack || error.message });
    for (const context of browser.contexts()) if (!prior.has(context)) await context.close().catch(() => {});
  } finally {
    sectionProgress[name] = { ...sectionProgress[name], status: failures.length > previousFailures ? 'finished-with-failures' : 'finished', finishedAt: new Date().toISOString() };
    checkpoint(`${name}:finished`);
  }
}

async function waitReady(page) {
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function visualAudit(page) {
  return page.evaluate(async () => {
    const visibleBoxes = [...document.querySelectorAll('#hud:not(.hidden) .hud-primary, #hud:not(.hidden) .hud-run, #floatingStats:not(.hidden), #frenzyBadge:not(.hidden), #comboBadge:not(.hidden), #bossHud:not(.hidden)')]
      .map((element, index) => ({ id: element.id || element.className || `cluster-${index}`, rect: element.getBoundingClientRect().toJSON() }));
    const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const overlaps = [];
    for (let a = 0; a < visibleBoxes.length; a += 1) for (let b = a + 1; b < visibleBoxes.length; b += 1) {
      const area = overlap(visibleBoxes[a].rect, visibleBoxes[b].rect);
      if (area > 4) overlaps.push([visibleBoxes[a].id, visibleBoxes[b].id, area]);
    }
    const safeArea = visibleBoxes.every(({ rect }) => rect.left >= -1 && rect.top >= -1 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1);
    // The environment is composited into the main #game canvas every frame (offscreen buffer), so read water pixels there.
    const canvas = document.querySelector('#game');
    const context = canvas.getContext('2d');
    const backingScale = canvas.width / innerWidth;
    const horizon = Math.round(__blastlineTest.projectionAudit().horizon);
    const xSamples = [2, Math.max(2, innerWidth - 26)];
    let maxWaterJump = 0;
    for (const x of xSamples) {
      let previous = null;
      const startY = Math.max(2, Math.min(innerHeight - 3, horizon + 55));
      const endY = Math.max(startY + 6, Math.min(innerHeight * .68, horizon + 340));
      for (let y = startY; y < endY; y += 6) {
        const pixels = context.getImageData(Math.round(x * backingScale), Math.round(y * backingScale), Math.max(1, Math.round(24 * backingScale)), Math.max(1, Math.round(3 * backingScale))).data;
        const mean = [0, 0, 0];
        for (let offset = 0; offset < pixels.length; offset += 4) { mean[0] += pixels[offset]; mean[1] += pixels[offset + 1]; mean[2] += pixels[offset + 2]; }
        const count = pixels.length / 4;
        mean[0] /= count; mean[1] /= count; mean[2] /= count;
        if (previous) maxWaterJump = Math.max(maxWaterJump, Math.abs(mean[0] - previous[0]) + Math.abs(mean[1] - previous[1]) + Math.abs(mean[2] - previous[2]));
        previous = mean;
      }
    }
    const pageText = document.body.innerText;
    const { createProjection, projectGround } = await import('/src/projection.mjs');
    const projection = createProjection(innerWidth, innerHeight);
    const hudBottom = Math.max(0, ...visibleBoxes.map(item => item.rect.bottom));
    const engagementEnemies = __blastlineTest.getState().sampleEnemies.filter(enemy => {
      const point = projectGround(projection, enemy.x, enemy.y);
      return point.visible && point.x >= 0 && point.x <= innerWidth && point.y >= hudBottom + 48 && point.y <= innerHeight;
    }).length;
    return {
      visibleBoxes,
      overlaps,
      safeArea,
      maxWaterJump,
      engagementEnemies,
      projection: __blastlineTest.projectionAudit(),
      waterMask: __blastlineTest.waterMaskAudit(),
      frenzy: __blastlineTest.frenzyAudit(),
      frenzyBadge: {
        visible: Boolean(document.querySelector('#frenzyBadge:not(.hidden)')),
        text: document.querySelector('#frenzyBadge')?.textContent?.replace(/\s+/g, ' ').trim() || '',
      },
      removedPresentation: {
        enemyPanelAbsent: !document.querySelector('#enemyCounter'),
        safeWordingAbsent: !pageText.includes('SAFE LANE') && !/(^|\s)SAFE($|\s)/m.test(pageText),
      },
    };
  });
}

async function captureState(context, viewportName, mode) {
  const page = await context.newPage();
  const label = `${viewportName}-${mode}`;
  observe(page, label);
  await page.goto(`${baseURL}/?capture=${mode}`, { waitUntil: 'networkidle' });
  await waitReady(page);
  const filename = `${label.replaceAll('boss-phase-', 'boss-p')}.png`;
  const state = await page.evaluate(() => __blastlineTest.getState());
  const audit = await visualAudit(page);
  const bossEntrance = mode === 'boss-entrance' ? await page.evaluate(() => ({
    visual: __blastlineTest.bossVisualAudit(),
    // Measure the actual complete HUD rectangles, independently of the
    // production reframe helper and its cached entry.clear flag.
    occluders: [...document.querySelectorAll('#hud, #floatingStats, #bossHud, #frenzyBadge')]
      .filter(element => !element.hidden && !element.classList.contains('hidden'))
      .filter(element => { const style = getComputedStyle(element); return style.display !== 'none' && style.visibility !== 'hidden'; })
      .map(element => ({ ...element.getBoundingClientRect().toJSON(), source: `DOM:${element.id}` }))
      .filter(rect => rect.width > 0 && rect.height > 0)
      .concat((() => {
        const b = __blastlineTest.visibilityAudit().bannerBounds;
        return b ? [{ left: b.left - .75, right: b.right + .75, top: b.top - .75, bottom: b.bottom + .75,
          source: 'actual canvas encounter banner including its 1.5px stroke' }] : [];
      })()),
    viewport: { width: innerWidth, height: innerHeight },
  })) : null;
  const flow = await page.evaluate(() => ({
    state: __blastlineTest.getState().state,
    pauseVisible: document.querySelector('#pausePanel').classList.contains('visible'),
    armoryVisible: document.querySelector('#rewardPanel').classList.contains('visible'),
    kind: document.querySelector('#rewardKind').textContent,
    balanceVisible: document.querySelector('#rewardBalance').getClientRects().length > 0,
    balance: Number(document.querySelector('#rewardBalanceValue').textContent.replace(/\D/g, '')),
    nextUnlock: document.getElementById('rewardUnlock').hidden ? '' : document.getElementById('rewardUnlock').textContent,
    cards: [...document.querySelectorAll('#rewardCards .reward-card')].map(card => ({ id: card.dataset.upgrade, disabled: card.disabled, detail: card.querySelector('.synergy')?.textContent || '' })),
    continueDisabled: document.querySelector('.armory-continue')?.disabled ?? null,
  }));
  // Captures are frozen fixtures; synchronous draw benchmarks are diagnostic only.
  const drawCostMs = await page.evaluate(() => __blastlineTest.benchmarkDraw(3));
  await page.screenshot({ path: path.join(OUTPUT, filename) });
  captures[label] = {
    filename,
    viewport: page.viewportSize(),
    deviceScaleFactor: await page.evaluate(() => devicePixelRatio),
    seed: state.seed,
    wave: state.wave,
    difficulty: state.difficulty,
    phase: state.phase,
    entityCounts: {
      squad: state.visibleSquad, enemies: state.activeEnemies, playerBullets: state.bullets,
      enemyBullets: state.enemyBullets, particles: state.particles, telegraphs: state.telegraphs.length,
    },
    frameTimeSummary: { synchronousDrawMeanMs: drawCostMs },
    runtimeAssetCount: Number(await page.locator('#game').getAttribute('data-asset-count')),
    flow,
    audit,
  };
  record(`${label}:safeArea`, audit.safeArea, audit.visibleBoxes);
  record(`${label}:hudOverlap`, audit.overlaps.length === 0, audit.overlaps);
  if (mode === 'pause') record(`${label}:pauseDashboard`, flow.state === 'paused' && flow.pauseVisible && !flow.armoryVisible, flow);
  if (mode === 'shop') record(`${label}:pausedPaidShop`, flow.state === 'paused-shop' && flow.armoryVisible && !flow.pauseVisible && flow.kind === 'PAUSED' && flow.cards.length === SHOP_CATALOG.length, flow);
  if (mode === 'armory') record(`${label}:paidArmory`, flow.state === 'armory' && flow.armoryVisible && flow.kind === 'WAVE CLEARED' &&
    flow.cards.length === SHOP_CATALOG.length - 1 && !flow.cards.some(card => card.id === 'taming') &&
    flow.nextUnlock === 'Clear Wave 6 for Taming Rounds.' &&
    flow.cards.some(card => !card.disabled) && flow.balanceVisible && flow.balance === state.skillPoints, flow);
  if (mode === 'boss-reward') record(`${label}:freeBossReward`, flow.state === 'armory' && flow.armoryVisible && flow.kind === 'BOSS DOWN' && flow.cards.length === 3 && flow.cards.every(card => !card.disabled && card.detail === 'FREE UPGRADE') && flow.continueDisabled && !flow.balanceVisible, flow);
  if (bossEntrance) {
    const observation = assessBossEntrance(state.boss, bossEntrance.visual, bossEntrance.viewport, bossEntrance.occluders);
    captures[label].bossEntrance = { ...observation, rendered: bossEntrance.visual };
    record(`${label}:bossEntrance`, observation.pass, observation);
  }
  if (mode === 'boss-death') record(`${label}:bossDeathBeat`, state.state === 'boss' && !state.boss && state.particles > 0 && !flow.armoryVisible, { state: state.state, boss: state.boss, particles: state.particles, flow });
  if (mode === 'dense') record(`${label}:crowdInVisibleCombatArea`, audit.engagementEnemies >= 80, audit.engagementEnemies);
  record(`${label}:planarDeck`, audit.projection.leftMaxDeviation < .1 && audit.projection.rightMaxDeviation < .1, audit.projection);
  // Renamed from wideRoad: the true-perspective camera (see docs/BLASTLINE_GAME_SPECIFICATION.md
  // §13) deliberately narrows the road to 60%/71% of the viewport (landscape/portrait) so the
  // foreground shows ocean at both corners, matching the concept art. .54 is a floor against a
  // regression toward the old near-full-width road, not the target itself.
  record(`${label}:roadCorridorWidth`, audit.projection.roadWidthRatio >= .54, audit.projection);
  record(`${label}:towerClearance`, audit.projection.towerClearance > 0, audit.projection);
  record(`${label}:vanishingPoint`, Math.abs(audit.projection.horizon / page.viewportSize().height - (viewportName === 'portrait' ? -.02 : -.16)) < .002, audit.projection);
  // Renamed from noBridgeEnd: worldY = 0 is now a real, finite-width reference plane below the
  // horizon (depthScale(0) = 1/depthRatio), not a zero-width vanishing point -- that finite far
  // plane is what fixed the cables drawing an X across the deck. Assert it stays comfortably
  // finite (roughly an eighth of the viewport width) rather than collapsing back to ~0.
  record(`${label}:finiteFarPlane`,
    audit.projection.vanishingRoadWidth / page.viewportSize().width > .08 &&
    audit.projection.vanishingBridgeWidth / page.viewportSize().width > .08,
    audit.projection);
  // Renamed from boundedProjectedSpeed: a true 1/Z camera has projected speed ratio ~= depthRatio^2
  // (25-31 for the locked profiles) by design -- the old < 1.4 ceiling enforced the near-linear,
  // "nothing accelerates" curve this overhaul replaced. Keep only a sanity band against a runaway
  // fisheye.
  record(`${label}:perspectiveSpeedRatio`, audit.projection.projectedSpeedRatio > 5 && audit.projection.projectedSpeedRatio < 45, audit.projection);
  record(`${label}:sharedProjectionScale`, audit.projection.sharedScaleError < 1e-8, audit.projection.sharedScaleSamples);
  record(`${label}:cableAndHangerAnchors`, audit.projection.cableAnchorError < 1 && audit.projection.hangerAnchorError < 1 && audit.projection.towerHeightScaleError < 1e-6, audit.projection);
  record(`${label}:entityGrounding`, audit.projection.entityGroundingError === 0, audit.projection);
  record(`${label}:waterExcludedFromDeck`, audit.waterMask.maxDeckAlpha === 0 && audit.waterMask.minWaterAlpha > 0, audit.waterMask);
  record(`${label}:removedPresentation`, audit.removedPresentation.enemyPanelAbsent && audit.removedPresentation.safeWordingAbsent, audit.removedPresentation);
  record(`${label}:waterContinuity`, audit.maxWaterJump < 210, audit.maxWaterJump);
  await page.close();
  checkpoint(`capture:${label}:completed`);
}

async function newPage(context, label, home = false) {
  const page = await context.newPage();
  observe(page, label);
  await installFrameProbe(page);
  await page.addInitScript(() => { Date.now = () => 1760000000000; });
  await page.goto(`${baseURL}/?qa=1`, { waitUntil: 'networkidle' });
  await waitReady(page);
  if (!home) {
    await page.click('#playBtn');
    await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
  }
  return page;
}


async function heapUsage(session) {
  await session.send('HeapProfiler.collectGarbage');
  const usage = await session.send('Runtime.getHeapUsage');
  return usage.usedSize;
}

async function runInteractionValidation() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: BROWSER_NAME !== 'firefox' });
  const page = await newPage(context, 'natural-interaction', true);

  record('homeRecordLabels', (await page.locator('#homeBestCombo').textContent()).trim() === '×0' && !(await page.locator('#careerStrip').textContent()).includes('RUNS'));
  await page.click('[data-difficulty="elite"]');
  record('difficultySelectionVisual', await page.locator('[data-difficulty="elite"]').getAttribute('aria-checked') === 'true');
  await page.click('#playBtn');
  await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
  record('difficultySelectionRuntime', (await page.evaluate(() => __blastlineTest.getState())).difficulty === 'elite');

  await page.keyboard.down('a');
  await page.waitForTimeout(420);
  await page.keyboard.up('a');
  const keyboardLeft = (await page.evaluate(() => __blastlineTest.getState())).playerX;
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  const keyboardRight = (await page.evaluate(() => __blastlineTest.getState())).playerX;
  record('keyboardSteeringAcrossLanes', keyboardLeft < -.2 && keyboardRight > .2, { keyboardLeft, keyboardRight });

  await page.touchscreen.tap(28, 590);
  await page.waitForTimeout(370);
  const touchLeft = (await page.evaluate(() => __blastlineTest.getState())).playerX;
  await page.touchscreen.tap(360, 590);
  await page.waitForTimeout(470);
  const touchRight = (await page.evaluate(() => __blastlineTest.getState())).playerX;
  record('touchSteeringAcrossLanes', touchLeft < -.25 && touchRight > .25, { touchLeft, touchRight });

  await page.evaluate(() => __blastlineTest.setPoints(2000));
  await page.click('#pauseBtn');
  const pauseBefore = await page.evaluate(() => __blastlineTest.getState());
  await page.waitForTimeout(400);
  const paused = await page.evaluate(() => __blastlineTest.getState());
  record('pauseFreezesSimulation', paused.state === 'paused' && paused.waveTime === pauseBefore.waveTime && paused.bullets === pauseBefore.bullets, { pauseBefore, paused });
  record('pauseHasNoShop', (await page.locator('[data-shop]').count()) === 0 && (await page.locator('#shopGrid').count()) === 0);
  await page.click('#pauseShopBtn');
  const pauseShopBefore = await page.evaluate(() => __blastlineTest.getState());
  record('pauseShopOpensWithoutAdvancingWave', pauseShopBefore.state === 'paused-shop' && pauseShopBefore.wave === paused.wave, pauseShopBefore);
  const lockedCards = await page.locator('#rewardCards .reward-card:disabled').count();
  record('freshPauseShopHasNoEarnedPicks', lockedCards === FIRST_ARMORY_IDS.length &&
    (await page.locator('#rewardSub').textContent()).includes('Clear a wave'), lockedCards);
  await page.waitForTimeout(200);
  const pauseShopAfter = await page.evaluate(() => __blastlineTest.getState());
  record('pauseShopFreezesSimulation', pauseShopAfter.waveTime === pauseShopBefore.waveTime && pauseShopAfter.bullets === pauseShopBefore.bullets, { before: pauseShopBefore.waveTime, after: pauseShopAfter.waveTime });
  await page.locator('.armory-continue').click();
  record('pauseShopBackReturnsToPause', (await page.evaluate(() => __blastlineTest.getState())).state === 'paused');
  await page.click('#resumeBtn');
  record('resumeFromDashboard', (await page.evaluate(() => __blastlineTest.getState())).state === 'playing');
  await page.evaluate(() => { __blastlineTest.prepareWaveClear(); __blastlineTest.advance(1 / 60); });
  await page.waitForFunction(() => __blastlineTest.getState().state === 'armory');
  const purchaseBefore = await page.evaluate(() => __blastlineTest.getState());
  const firstOptions = await page.locator('#rewardCards .reward-card').evaluateAll(cards => cards.map(card => card.dataset.upgrade));
  record('firstArmoryOffersEssentialsOnly', firstOptions.join() === FIRST_ARMORY_IDS.join() &&
    (await page.locator('#rewardUnlock').textContent()).includes('Clear Wave 2'), firstOptions);
  const damage = page.locator('.reward-card[data-upgrade="damage"]');
  const info = damage.locator('..').locator('.info-btn');
  const details = page.locator('#upgradeInfo');
  await info.click();
  await page.keyboard.press('Tab');
  const bodyCanBeFocused = await page.locator('#upgradeInfoBody').evaluate(body => document.activeElement === body);
  await page.keyboard.press('Tab');
  const modalState = await page.evaluate(() => ({
    active: document.activeElement.id,
    inert: document.getElementById('rewardCards').inert && document.getElementById('rewardFooter').inert,
  }));
  await damage.evaluate(button => button.click());
  const whileInspecting = await page.evaluate(() => __blastlineTest.getState());
  record('upgradeDetailsIsolateArmoryTransactions', await details.getAttribute('aria-modal') === 'true' &&
    bodyCanBeFocused && modalState.inert && modalState.active === 'upgradeInfoClose' &&
    whileInspecting.skillPoints === purchaseBefore.skillPoints && whileInspecting.power === purchaseBefore.power, modalState);
  await page.keyboard.press('Escape');
  record('upgradeDetailsRestoreFocus', !(await details.isVisible()) && await info.evaluate(button => document.activeElement === button));
  await damage.click();
  const afterPurchase = await page.evaluate(() => __blastlineTest.getState());
  record('armoryPurchaseSpendsPoints', afterPurchase.power === purchaseBefore.power + 1 && afterPurchase.skillPoints < 2000 && afterPurchase.score === purchaseBefore.score, afterPurchase);
  await page.locator('.armory-continue').click();
  record('armoryContinuesRun', (await page.evaluate(() => __blastlineTest.getState())).state === 'playing');
  await page.click('#pauseBtn');
  await page.click('#pauseShopBtn');
  record('pausingWaveTwoCannotUnlockPierceBeforeClear', await page.locator('[data-upgrade="piercing"]').count() === 0 &&
    !(await page.evaluate(() => __blastlineTest.chooseReward('piercing'))));
  await page.locator('.reward-card[data-upgrade="fireRate"]').click();
  const afterSecondPick = await page.evaluate(() => __blastlineTest.getState());
  await page.locator('.armory-continue').click();
  await page.click('#pauseShopBtn');
  record('pauseShopUsesRemainingPickWithoutRefresh', afterSecondPick.skillPoints < afterPurchase.skillPoints &&
    afterSecondPick.purchaseCounts.fireRate === 1 &&
    await page.locator('#rewardCards .reward-card:disabled').count() === FIRST_ARMORY_IDS.length);
  await page.locator('.armory-continue').click();
  await page.click('#resumeBtn');

  await page.evaluate(() => { __blastlineTest.prepareWaveClear(); __blastlineTest.advance(1 / 60); });
  const waveTwoOptions = await page.locator('#rewardCards .reward-card').evaluateAll(cards => cards.map(card => card.dataset.upgrade));
  record('waveTwoClearUnlocksFirstBossCounters', waveTwoOptions.join() === WAVE_TWO_ARMORY_IDS.join() &&
    (await page.locator('#upcomingBossAdvice').textContent()).includes('Pierce and Critical') &&
    await page.locator('.reward-card[data-upgrade="piercing"]').isEnabled(), waveTwoOptions);

  await page.evaluate(() => { __blastlineTest.reset(207, 'veteran'); __blastlineTest.setWave(3); __blastlineTest.forceBoss(); __blastlineTest.resumeRealtime(); });
  await page.evaluate(() => __blastlineTest.defeatBoss());
  await page.waitForFunction(() => __blastlineTest.getState().state === 'armory');
  const freeCards = await page.locator('#rewardCards .reward-card').all();
  const freeTexts = [];
  for (const card of freeCards) freeTexts.push((await card.innerText()).replace(/\s+/g, ' '));
  const continueDisabled = await page.locator('.armory-continue').isDisabled();
  record('bossRewardOffersThreeFreeUniqueCards', freeCards.length === 3 && freeTexts.every(text => text.includes('FREE UPGRADE')) && new Set(freeTexts).size === 3 && continueDisabled, { freeTexts, continueDisabled });
  await freeCards[0].click();
  await page.waitForTimeout(250);
  const bossShopCards = await page.locator('#rewardCards .reward-card').evaluateAll(cards => cards.map(card => card.dataset.upgrade));
  const continueEnabled = await page.locator('.armory-continue').isEnabled();
  record('bossRewardPickUnlocksArmoryShop', bossShopCards.join() === WAVE_THREE_ARMORY_IDS.join() && continueEnabled, { bossShopCards, continueEnabled });
  const waveBeforeRewardContinue = (await page.evaluate(() => __blastlineTest.getState())).wave;
  await page.locator('.armory-continue').click();
  const afterRewardContinue = await page.evaluate(() => __blastlineTest.getState());
  record('bossRewardContinueAdvancesWave', afterRewardContinue.state === 'playing' && afterRewardContinue.wave === waveBeforeRewardContinue + 1, afterRewardContinue);

  const gateSetup = await page.evaluate(() => {
    __blastlineTest.reset(201, 'veteran');
    __blastlineTest.setTroops(10);
    __blastlineTest.freeze(true);
    return __blastlineTest.setGateEncounter([
      { id: 'qa-ranks', text: '+5', tone: 'blue', effects: [{ stat: 'troops', mode: 'add', value: 5 }] },
      { id: 'qa-armor', text: '+4 / −2', tone: 'gold', effects: [{ stat: 'armor', mode: 'add', value: 4 }, { stat: 'troops', mode: 'add', value: -2 }] },
    ], .84, 1);
  });
  await page.evaluate(() => __blastlineTest.setPlayerX(-.3));
  record('gateGutterDoesNotHighlightNearbyGate', await page.locator('#gateChoices [data-selected="true"]').count() === 0 &&
    (await page.locator('#gateChoices .gate-choice-neutral').textContent()) === 'GAP - NO CHANGE');
  await page.evaluate(x => { __blastlineTest.setPlayerX(x); __blastlineTest.freeze(false); }, gateSetup[0].x);
  await page.waitForFunction(() => __blastlineTest.getState().troops === 15);
  const gateResult = await page.evaluate(() => __blastlineTest.getState());
  record('laneLockedTradeoffGate', gateResult.gates.every(gate => gate.hit) && gateResult.gates.every(gate => Math.abs(gate.x - [-.58, 0, .58][gate.lane]) < 1e-9), gateResult.gates);

  const formationBefore = await page.evaluate(() => {
    __blastlineTest.reset(202, 'veteran');
    __blastlineTest.freeze(true);
    __blastlineTest.spawnFormation('split-lane', 30);
    return __blastlineTest.getState();
  });
  await page.evaluate(() => __blastlineTest.freeze(false));
  await page.waitForTimeout(350);
  await page.evaluate(() => __blastlineTest.freeze(true));
  const formationAfter = await page.evaluate(() => __blastlineTest.getState());
  const beforeById = new Map(formationBefore.sampleEnemies.map(enemy => [enemy.id, enemy]));
  const retainedEnemies = formationAfter.sampleEnemies.filter(enemy => beforeById.has(enemy.id));
  const laneStable = retainedEnemies.length >= 20 && retainedEnemies.every(enemy => {
    const before = beforeById.get(enemy.id);
    const center = [-.58, 0, .58][enemy.lane];
    return before && enemy.lane === before.lane && enemy.x === enemy.lineX && Math.abs(enemy.x - center) <= .255 && enemy.y > before.y;
  });
  record('enemyFormationLaneOwnership', laneStable, retainedEnemies.slice(0, 8));

  // Anti mid-lane camping: gunner volleys aim at the SQUAD's lane, not their
  // own. Park the squad mid and assert the lane-2 gunner's warning lands mid.
  await page.evaluate(() => { __blastlineTest.freeze(false); __blastlineTest.reset(203, 'veteran'); __blastlineTest.setWave(5); __blastlineTest.setPlayerX(0); __blastlineTest.spawnEnemyAt('gunner', 2, .28, true); });
  await page.waitForFunction(() => { const state = __blastlineTest.getState(); return state.telegraphs.length > 0 || state.enemyBullets > 0; });
  const ranged = await page.evaluate(() => __blastlineTest.getState());
  record('gunnerFireAimsAtSquadLane', ranged.telegraphs.length > 0 && ranged.telegraphs.every(warning => warning.lane === 1 && Math.abs(warning.x) < 1e-9), ranged.telegraphs);

  const comboResult = await page.evaluate(() => {
    __blastlineTest.reset(207, 'veteran');
    __blastlineTest.freeze(true);
    __blastlineTest.setPower(16);
    __blastlineTest.setTroops(24);
    for (let index = 0; index < 12; index += 1) __blastlineTest.spawnEnemyAt('grunt', 1, .32 + index * .003);
    __blastlineTest.fireNow(8);
    __blastlineTest.advance(2);
    return { state: __blastlineTest.getState(), badge: document.querySelector('#comboBadge')?.textContent?.replace(/\s+/g, ' ').trim() || '' };
  });
  record('comboScoringAndBadge', comboResult.state.bestCombo >= 10 && comboResult.state.score > comboResult.state.kills * 12 && comboResult.badge.includes('HOT STREAK'), comboResult);
  const expiredCombo = await page.evaluate(() => {
    __blastlineTest.freeze(true);
    __blastlineTest.setWaveTime(0);
    __blastlineTest.setBuild({ fireRate: .01, projectiles: 1 });
    // Stop automatic targets from refreshing the timer while still exercising the
    // production combo countdown through deterministic simulation steps.
    __blastlineTest.setPlayerX(-.86);
    __blastlineTest.advance(4);
    const state = __blastlineTest.getState();
    __blastlineTest.freeze(false);
    return state;
  });
  record('comboExpiresCleanly', expiredCombo.combo === 0 && expiredCombo.comboTimer === 0 && expiredCombo.bestCombo >= 10, expiredCombo);

  await page.evaluate(() => { __blastlineTest.reset(204, 'veteran'); __blastlineTest.setWave(8); __blastlineTest.forceBoss(); });
  const bossStart = await page.evaluate(() => __blastlineTest.getState());
  await page.waitForFunction(maxHp => { const state = __blastlineTest.getState(); return state.boss && state.boss.hp < maxHp; }, bossStart.boss.maxHp, { timeout: 5000 });
  await page.evaluate(() => __blastlineTest.setBossPhase(3));
  const bossPhase = await page.evaluate(() => __blastlineTest.getState());
  record('bossPhasesAndDamage', bossPhase.boss.phase === 3 && bossPhase.boss.hp < bossPhase.boss.maxHp, bossPhase.boss);
  await page.evaluate(() => { __blastlineTest.setPoints(2000); __blastlineTest.defeatBoss(); });
  await page.waitForFunction(() => __blastlineTest.getState().state === 'armory');
  const freeRewards = await page.locator('.reward-card').evaluateAll(cards => cards.map(card => card.dataset.upgrade));
  record('threeFreeBossRewards', freeRewards.length === 3 && new Set(freeRewards).size === 3, freeRewards);
  await page.locator('.reward-card:not(:disabled)').first().click();
  await page.waitForTimeout(200);
  const rewards = await page.locator('.reward-card').evaluateAll(cards => cards.map(card => card.dataset.upgrade));
  record('completeArmoryCatalog', rewards.length === SHOP_CATALOG.length && new Set(rewards).size === SHOP_CATALOG.length && SHOP_CATALOG.every(item => rewards.includes(item.id)), rewards);
  await page.locator('.reward-card:not(:disabled)').first().click();
  await page.locator('.armory-continue').click();
  record('bossArmoryTransition', (await page.evaluate(() => __blastlineTest.getState())).wave === 9 && (await page.evaluate(() => __blastlineTest.getState())).state === 'playing');

  await page.evaluate(() => { __blastlineTest.reset(205, 'elite'); __blastlineTest.setLives(1); __blastlineTest.forceRevival(); });
  const recoveryStart = await page.evaluate(() => __blastlineTest.getState());
  record('extraLifeStartsProtectedRecovery', recoveryStart.state === 'recovery' && recoveryStart.lives === 0 && recoveryStart.protectedFor > 2.9 && recoveryStart.enemyBullets === 0, recoveryStart);
  await page.waitForFunction(() => __blastlineTest.getState().state === 'playing', null, { timeout: 4500 });
  record('recoveryReturnsToRun', (await page.evaluate(() => __blastlineTest.getState())).troops >= DIFFICULTY_RECOVERY.elite);

  await page.evaluate(() => { __blastlineTest.reset(206, 'veteran'); __blastlineTest.forceGameOver(); });
  record('gameOverOnlyWithoutReserve', (await page.evaluate(() => __blastlineTest.getState())).state === 'game-over');
  await page.click('#retryBtn');
  const retry = await page.evaluate(() => __blastlineTest.getState());
  record('cleanRetry', retry.state === 'playing' && retry.wave === 1 && retry.score === 0 && retry.skillPoints === 0 && retry.lives === 0 && retry.troops === 14 && Object.keys(retry.upgradeTiers).length === 0, retry);

  await context.close();
}

async function runResponsiveValidation() {
  const viewports = [[320,568], [360,800], [390,664], [390,844], [430,932], [768,1024], [1024,768], [1280,720], [1365,768], [1440,900], [1920,1080]];
  const centered = (box, width, height) => box && Math.abs(box.x + box.width / 2 - width / 2) <= 2
    && Math.abs(box.y + box.height / 2 - height / 2) <= 2;
  const auditControls = async (page, selector) => page.locator(selector).evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return { id: element.id || element.className, visible: box.width > 0 && box.height > 0 && style.visibility !== 'hidden', box: box.toJSON(), enabled: !element.disabled };
  }));
  for (const [width, height] of viewports) {
    const label = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width === 430 ? 3 : 1, hasTouch: width < 500, isMobile: width < 500 && BROWSER_NAME !== 'firefox' });
    const page = await newPage(context, `responsive-${label}`, true);
    await page.locator('#playBtn').scrollIntoViewIfNeeded();
    const homeButtons = await auditControls(page, '#playBtn');
    record(`${label}:deployReachable`, homeButtons.every(item => item.visible && item.box.left >= 0 && item.box.right <= width && item.box.top >= 0 && item.box.bottom <= height), homeButtons);
    await page.click('#playBtn');
    const hud = await visualAudit(page);
    const controls = await auditControls(page, '#pauseBtn, #muteBtn');
    record(`${label}:hudWithinViewport`, hud.safeArea && hud.overlaps.length === 0, hud.visibleBoxes);
    record(`${label}:combatControlsReachable`, controls.every(item => item.visible && item.box.left >= 0 && item.box.right <= width && item.box.top >= 0 && item.box.bottom <= height), controls);
    record(`${label}:combatTouchTargets`, width >= 500 || controls.every(item => item.box.width >= 36 && item.box.height >= 36), controls);
    await page.click('#pauseBtn');
    const pause = await page.locator('.dashboard-card').boundingBox();
    const pauseActions = await auditControls(page, '#pausePanel .button-row button');
    const backdrop = await page.locator('#pausePanel').evaluate(element => getComputedStyle(element).backdropFilter);
    record(`${label}:pauseLeavesBattlefieldVisible`, centered(pause, width, height) && pause.width <= Math.min(780, width * .94)
      && pause.height <= height * .75 && backdrop === 'none', { pause, backdrop });
    record(`${label}:pauseActionsStayReachable`, pause && pauseActions.length === 4 && pauseActions.every(({ box, visible }) => visible &&
      box.left >= pause.x && box.right <= pause.x + pause.width && box.top >= pause.y &&
      box.bottom <= pause.y + pause.height && box.height >= 44), pauseActions);
    if ((width === 390 && height === 844) || width === 1365) await page.screenshot({ path: path.join(OUTPUT, `responsive-${label}-pause.png`) });
    await page.evaluate(() => __blastlineTest.setWave(7));
    await page.click('#pauseShopBtn');
    record(`${label}:pauseShopVisible`, (await page.evaluate(() => __blastlineTest.getState())).state === 'paused-shop');
    const shell = await page.locator('.reward-shell').boundingBox();
    const grid = await page.locator('#rewardCards').evaluate(element => ({ visible: element.clientHeight, total: element.scrollHeight }));
    const minArmoryWidth = width > height ? Math.min(650, width * .65) : Math.min(420, width * .82);
    record(`${label}:armoryKeepsBattlefieldVisible`, centered(shell, width, height) && shell.width >= minArmoryWidth &&
      shell.width <= width * .94 && shell.height < height * .8 &&
      grid.visible > 0 && (await page.locator('#rewardCards .reward-card').count()) === SHOP_CATALOG.length, { shell, grid });
    if ((width === 390 && height === 844) || width === 1365) await page.screenshot({ path: path.join(OUTPUT, `responsive-${label}-armory.png`) });
    const last = page.locator('#rewardCards .reward-cell').last();
    await last.scrollIntoViewIfNeeded();
    const lastRect = await last.boundingBox();
    const continueRect = await page.locator('.armory-continue').boundingBox();
    record(`${label}:lastArmoryCardReachable`, lastRect && lastRect.y >= 0 && lastRect.y + lastRect.height <= height && continueRect && lastRect.y + lastRect.height <= continueRect.y + 4, { lastRect, continueRect });
    const infoButton = last.locator('button').last();
    await infoButton.click();
    record(`${label}:upgradeInfoVisible`, await page.locator('#upgradeInfo').isVisible() && Boolean((await page.locator('#upgradeInfoBody').textContent()).trim()));
    await page.locator('#upgradeInfoClose').click();
    record(`${label}:upgradeInfoDismisses`, !(await page.locator('#upgradeInfo').isVisible()));
    await page.locator('.armory-continue').click();
    await page.locator('#resumeBtn').click();
    const beforeResize = await page.evaluate(() => __blastlineTest.getState());
    await page.setViewportSize({ width: height, height: width });
    await page.waitForTimeout(100);
    const rotated = await page.evaluate(() => __blastlineTest.getState());
    record(`${label}:rotationPreservesRun`, rotated.wave === beforeResize.wave && rotated.state === 'playing' && Number.isFinite(rotated.playerX), rotated);
    if (width === 320 || width === 390 || width === 1365) await page.screenshot({ path: path.join(OUTPUT, `responsive-${label}-rotated.png`) });
    if (width === 320) {
      await page.click('#pauseBtn');
      const compactPause = await page.locator('.dashboard-card').boundingBox();
      const compactActions = await auditControls(page, '#pausePanel .button-row button');
      record('compactLandscapePauseKeepsActionsInView', centered(compactPause, height, width) && compactPause.height <= width * .75 &&
        compactActions.length === 4 && compactActions.every(({ box, visible }) => visible && box.height >= 44 && box.top >= compactPause.y &&
          box.bottom <= compactPause.y + compactPause.height), { compactPause, compactActions });
      await page.waitForFunction(() => document.activeElement?.id === 'resumeBtn');
      await page.locator('#pauseShopBtn').focus();
      await page.keyboard.press('Shift+Tab');
      record('pauseStatisticsCanBeFocusedFromTheKeyboard', await page.getByRole('region', { name: 'Run statistics' })
        .evaluate(region => document.activeElement === region));
      await page.click('#resumeBtn');
      await page.evaluate(() => {
        __blastlineTest.setWave(2);
        __blastlineTest.prepareWaveClear();
        __blastlineTest.advance(1 / 60);
      });
      const [tray, list, first, second, advice] = await Promise.all([
        page.locator('.reward-shell').boundingBox(),
        page.locator('#rewardCards').boundingBox(),
        page.locator('#rewardCards .reward-cell').first().boundingBox(),
        page.locator('#rewardCards .reward-cell').nth(1).boundingBox(),
        page.locator('#upcomingBoss').isVisible(),
      ]);
      record('compactLandscapeArmoryShowsTwoUpgradesWithoutScrolling', advice && centered(tray, height, width) && list && first && second &&
        tray.width >= height * .65 && tray.width < height * .9 && tray.height < width * .8 &&
        [first, second].every(card => card.y + card.height <= list.y + list.height + 1), { tray, list, first, second });
      await page.screenshot({ path: path.join(OUTPUT, 'responsive-568x320-armory.png') });
    }
    await context.close();
  }
}

const DIFFICULTY_RECOVERY = { recruit: 16, veteran: 13, elite: 10 };

async function runEndlessProgression() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await newPage(context, 'twenty-boss-progression');
  const progression = [];
  for (let expected = 1; expected <= 60; expected += 1) {
    await page.evaluate(() => {
      // Isolate the end-of-wave transaction after ordinary combat and its
      // scheduled events have resolved. The live update still dispatches the
      // correct shop or boss, and the player advances through the normal UI.
      __blastlineTest.prepareWaveClear();
      __blastlineTest.advance(1 / 60);
    });
    const completed = await page.evaluate(() => __blastlineTest.getState());
    const expectedBoss = expected % 3 === 0;
    record(`wave${expected}:bossCadence`, expectedBoss ? completed.state === 'boss' && Boolean(completed.boss) : completed.state === 'armory' && !completed.boss, { wave: completed.wave, phase: completed.state, boss: completed.boss });
    if (expectedBoss && completed.state === 'boss') await page.evaluate(() => {
      __blastlineTest.defeatBoss();
      __blastlineTest.advance(1.6);
    });
    await page.waitForFunction(() => __blastlineTest.getState().state === 'armory');
    if (expectedBoss) {
      const cards = await page.locator('#rewardCards .reward-card').evaluateAll(elements => elements.map(element => ({ id: element.dataset.upgrade, disabled: element.disabled })));
      record(`wave${expected}:threeAvailableRewards`, cards.length === 3 && new Set(cards.map(card => card.id)).size === 3 && cards.every(card => !card.disabled), cards);
      await page.locator('#rewardCards .reward-card:not(:disabled)').first().click();
    }
    await page.waitForFunction(() => { const button = document.querySelector('.armory-continue'); return button && !button.disabled; });
    await page.locator('.armory-continue').click();
    await page.waitForFunction(wave => __blastlineTest.getState().wave === wave && __blastlineTest.getState().state === 'playing', expected + 1);
    progression.push({ wave: expected, boss: expectedBoss, nextState: (await page.evaluate(() => __blastlineTest.getState())).state });
  }
  const final = await page.evaluate(() => __blastlineTest.getState());
  record('twentyBossEndlessProgression', progression.length === 60 && progression.filter(item => item.boss).length === 20 && final.wave === 61 && final.state === 'playing', { progression, finalWave: final.wave });
  record('noVictoryLoop', progression.every(item => item.nextState === 'playing') && final.state !== 'victory');
  await page.click('#muteBtn');
  await page.evaluate(() => { window.localStorage.setItem('unrelated-sentinel', 'keep'); });
  await page.reload({ waitUntil: 'networkidle' });
  await waitReady(page);
  const storage = await page.evaluate(() => ({ keys: Object.keys(window.localStorage), state: __blastlineTest.getState(), unrelated: localStorage.getItem('unrelated-sentinel'), muted: document.querySelector('#muteBtn').getAttribute('aria-pressed') }));
  record('reloadStartsFresh', storage.state.state === 'home' && storage.state.wave === 1 && storage.state.score === 0 && storage.state.skillPoints === 0 && storage.state.troops === 14, storage);
  record('onlyApprovedPersistence', storage.keys.filter(key => key.toLowerCase().includes('blastline')).every(key => ['blastline-records-v1', 'blastline.profile.v1', 'blastline.muted.v1'].includes(key)) && storage.unrelated === 'keep', storage.keys);
  record('mutePersists', storage.muted === 'true', storage.muted);
  record('recordsDoNotLeakIntoFreshRun', storage.state.records && storage.state.score === 0 && storage.state.wave === 1 && storage.state.purchaseCounts && Object.keys(storage.state.purchaseCounts).length === 0, storage.state);
  await context.close();
}

function recordFrameGates(name, measurement, targetInterval) {
  for (const [kind, stats] of Object.entries({ raf: measurement.raf, rendered: measurement.rendered })) {
    stats.refreshNormalizedP95 = normalizeRefreshQuantization(stats.p95, targetInterval);
    record(`${name}:${kind}P95`, stats.samples > 0 && Number(stats.refreshNormalizedP95.toFixed(1)) <= Number(targetInterval.toFixed(1)), stats);
    record(`${name}:${kind}FramesOver50Below1Percent`, stats.samples > 0 && stats.over50 < .01, stats);
  }
  record(`${name}:rendersEveryCallback`, measurement.renderedPerRaf >= .98, measurement.renderedPerRaf);
  const sim = measurement.simulation;
  const elapsedSimulation = sim.after.simulationTime != null && sim.before.simulationTime != null
    ? sim.after.simulationTime - sim.before.simulationTime
    : sim.after.state === 'boss' ? sim.after.bossTime - sim.before.bossTime : sim.after.waveTime - sim.before.waveTime;
  record(`${name}:simulationAdvances`, elapsedSimulation > 0, { ...sim, elapsedSimulation, wallSeconds: measurement.durationMs / 1000 });
}

async function runPerformanceValidation() {
  for (const [name, viewport] of Object.entries({ mobile: { width: 390, height: 844 }, desktop: { width: 1365, height: 768 } })) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await newPage(context, `performance-${name}`);
    await page.evaluate(() => { __blastlineTest.setWave(8); __blastlineTest.setTroops(42); __blastlineTest.spawnFormation('wall', 80); });
    await page.waitForTimeout(800);
    performance[name] = await measureFrames(page, NORMAL_DURATION_MS);
    recordFrameGates(name, performance[name], 1000 / 60);
    retainPerformance(name);
    await context.close();
  }

  if (BROWSER_NAME !== 'chromium') {
    record('chromiumRequiredForThrottlingAndHeap', false, `${BROWSER_NAME} has no supported Playwright CDP CPU-throttling/heap probe; run Chromium acceptance separately.`);
    return;
  }
  const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  const page = await newPage(context, 'performance-stress');
  const cdp = await context.newCDPSession(page);
  const browserCdp = await browser.newBrowserCDPSession();
  performance.environment = { systemInfo: await browserCdp.send('SystemInfo.getInfo'), contextAttributes: await page.locator('#game').evaluate(canvas => canvas.getContext('2d').getContextAttributes()) };
  retainPerformance('environment');
  const stressStart = await page.evaluate(() => __blastlineTest.stressScene());
  record('stressSceneEntityMinimums', stressStart.visibleSquad >= 60 && stressStart.activeEnemies >= 180 && stressStart.boss?.phase === 3 && stressStart.telegraphs.length >= 2, stressStart);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUTPUT, 'stress-before-timing.png') });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(1000);
  checkpoint('performance:stress4x:started');
  performance.stress4x = await measureFrames(page, STRESS_DURATION_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  recordFrameGates('stress4x', performance.stress4x, 1000 / 30);
  record('stressSustainsCrowd', performance.stress4x.entities.squad >= 60 && performance.stress4x.entities.enemies >= 180, performance.stress4x.entities);
  retainPerformance('stress4x');
  await page.screenshot({ path: path.join(OUTPUT, 'stress-after-timing.png') });

  await page.waitForTimeout(1000);
  const initialHeap = await heapUsage(cdp);
  const entitySamples = [];
  const soakStart = Date.now();
  checkpoint('performance:soak:started', { initialHeap, startedAt: new Date(soakStart).toISOString() });
  // Keep every callback/draw while sampling the same running game. The frame
  // probe releases its page-side arrays before the final garbage collection.
  const [soakFrames] = await Promise.all([
    measureFrames(page, SOAK_DURATION_MS),
    (async () => {
      while (Date.now() - soakStart < SOAK_DURATION_MS) {
        await page.waitForTimeout(Math.max(0, Math.min(5000, SOAK_DURATION_MS - (Date.now() - soakStart))));
        const sample = await page.evaluate(() => {
          const state = __blastlineTest.getState();
          return { squad: state.visibleSquad, enemies: state.activeEnemies, bullets: state.bullets, enemyBullets: state.enemyBullets, particles: state.particles, created: state.pool, surfaces: document.querySelectorAll('canvas').length, audio: __blastlineTest.audioAudit?.() ?? null };
        });
        entitySamples.push({ elapsedMs: Date.now() - soakStart, ...sample });
        checkpoint('performance:soak:running', { initialHeap, elapsedMs: Date.now() - soakStart, entitySamples });
      }
    })(),
  ]);
  const finalHeap = await heapUsage(cdp);
  const heapGrowth = initialHeap ? (finalHeap - initialHeap) / initialHeap : 0;
  const timelineSpan = (soakFrames.rafTimestamps.at(-1) ?? 0) - (soakFrames.rafTimestamps[0] ?? 0);
  const windowMs = Math.min(30_000, SOAK_DURATION_MS / 3);
  const windows = timelineSpan > 0 ? {
    opening: summarizeFrameWindow(soakFrames, 0, Math.min(windowMs, timelineSpan)),
    closing: summarizeFrameWindow(soakFrames, Math.max(0, timelineSpan - windowMs), timelineSpan),
  } : {};
  performance.soak = { durationMs: Date.now() - soakStart, cpuThrottlingRate: 1, initialHeap, finalHeap, heapGrowth, entitySamples, frames: soakFrames, windows, probeArraysReleasedBeforeFinalHeap: true };
  recordFrameGates('soak', soakFrames, 1000 / 60);
  for (const [windowName, evidence] of Object.entries(windows)) {
    for (const [kind, stats] of Object.entries({ raf: evidence.raf, rendered: evidence.rendered })) {
      stats.refreshNormalizedP95 = normalizeRefreshQuantization(stats.p95, 1000 / 60);
      record(`soak:${windowName}:${kind}P95`, stats.samples > 0 && Number(stats.refreshNormalizedP95.toFixed(1)) <= 16.7, stats);
      record(`soak:${windowName}:${kind}FramesOver50Below1Percent`, stats.samples > 0 && stats.over50 < .01, stats);
    }
  }
  record('soakHeapGrowthAtMost15Percent', Number.isFinite(initialHeap) && initialHeap > 0 && Number.isFinite(finalHeap) && heapGrowth <= .15, { initialHeap, finalHeap, heapGrowth });
  record('soakEntitiesRemainBounded', entitySamples.length > 0 && entitySamples.every(sample => sample.squad >= 60 && sample.enemies >= 180 && sample.enemies <= 220 && sample.bullets <= 720 && sample.enemyBullets <= 150 && sample.particles <= 100), entitySamples);
  // Keep the historical 720 workload gate above. The separate production
  // physical-projectile ceiling does not replace or relax that expectation.
  record('soakSampledPhysicalProjectileCap1000', entitySamples.length > 0 && entitySamples.every(sample => sample.bullets <= 1000), { sampledEveryMs: 5000, maximum: Math.max(0, ...entitySamples.map(sample => sample.bullets)), productionCap: 1000, historicalBudget: 720 });
  record('soakNoCanvasGrowth', entitySamples.length > 0 && entitySamples.every(sample => sample.surfaces === entitySamples[0].surfaces), { scope: 'DOM canvas elements only; does not enumerate offscreen canvases, ImageBitmaps or native graphics memory.', counts: entitySamples.map(sample => sample.surfaces) });
  retainPerformance('soak');

  await context.close();
  await runSection('syntheticCombinedMaxima4x', () => runAdvancedStress('syntheticCombinedMaxima4x'));
  await runSection('legalAdvancedBuild4x', () => runAdvancedStress('legalAdvancedBuild4x'));
}

async function runAdvancedStress(name) {
  // A wedged throttled renderer can also block its browser's context teardown.
  // Give each advanced workload its own browser process so the next one can run.
  const stressServer = await engine.launchServer({ ...launchOptions, timeout: 25_000 });
  const timeoutMs = STRESS_DURATION_MS + 60_000;
  let timeout;
  try {
    const stressBrowser = await engine.connect(stressServer.wsEndpoint(), { timeout: 10_000 });
    await Promise.race([
      collectAdvancedStress(name, stressBrowser),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`${name} did not finish within ${timeoutMs} ms`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
    await stressServer.kill();
  }
}

async function collectAdvancedStress(name, stressBrowser) {
  const context = await stressBrowser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  const page = await newPage(context, `performance-${name}`);
  const cdp = await context.newCDPSession(page);
  if (name === 'syntheticCombinedMaxima4x') {
    // Deliberately combines more than four lines to exercise supported numeric
    // maxima together. This is a separate measurement from the legal build.
    const starting = await page.evaluate(({ maximum, frenzySeconds }) => {
      __blastlineTest.stressScene();
      __blastlineTest.setBuild({ ...maximum, ricochet: 3, shock: 3, frost: 3 });
      __blastlineTest.setVeterans(60);
      __blastlineTest.setFrenzy(frenzySeconds);
      return __blastlineTest.getState();
    }, { maximum: { fireRate: CORE.MAX_FIRE_RATE, projectiles: CORE.MAX_PROJECTILES, bulletSpeed: CORE.MAX_BULLET_SPEED, pierce: CORE.MAX_PIERCE }, frenzySeconds: STRESS_DURATION_MS / 1000 + 5 });
    await page.waitForTimeout(1000);
    await recordAdvancedStress(name, page, cdp, { kind: 'Synthetic combination of individually supported maxima; exceeds the legal four-line breadth. QA population and sustained-Frenzy fixture.', starting });
  } else {
    const legalBuild = makeLegalAdvancedBuild(CORE);
    const starting = await page.evaluate(({ build, frenzySeconds }) => {
      __blastlineTest.stressScene();
      __blastlineTest.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
      __blastlineTest.setUpgradeTiers(build.upgradeTiers);
      __blastlineTest.setFrenzy(frenzySeconds);
      return __blastlineTest.getState();
    }, { build: legalBuild, frenzySeconds: STRESS_DURATION_MS / 1000 + 2 });
    record('legalAdvancedBuildRules', legalBuild.lines.length <= CORE.MAX_BUILD_LINES && legalBuild.items <= legalBuild.itemCap && legalBuild.purchases.every(purchase => purchase.picksThisVisit <= CORE.MAX_PICKS_PER_VISIT), legalBuild);
    record('legalAdvancedBuildApplied', starting.fireRate === legalBuild.player.fireRate && starting.projectiles === legalBuild.player.projectiles && starting.pierce === legalBuild.player.pierce && starting.troops === legalBuild.player.troops, starting);
    await recordAdvancedStress(name, page, cdp, { ...legalBuild, starting, explicitQaOverrides: { formationDensity: 4, protection: 'Held for the workload sample', frenzy: 'Held for the workload sample', combatWave: 24, population: 'Same 180-enemy phase-three stress fixture' } });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    performance.layerDiagnostics = await page.evaluate(() => ({ drawMs: __blastlineTest.benchmarkDraw(6), updateMs: __blastlineTest.benchmarkUpdate(12), layers: __blastlineTest.benchmarkLayers(3) }));
  }
  await context.close();
}

async function recordAdvancedStress(name, page, cdp, fixture) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  checkpoint(`performance:${name}:started`, { fixture });
  performance[name] = await measureFrames(page, STRESS_DURATION_MS);
  performance[name].fixture = fixture;
  recordFrameGates(name, performance[name], 1000 / 30);
  retainPerformance(name);
}

async function makeComparisonBoard(label, referenceRelative, captureKey) {
  const capture = captures[captureKey];
  if (!capture) return;
  const page = await browser.newPage({ viewport: { width: 1600, height: 980 }, deviceScaleFactor: 1 });
  const reference = `${baseURL}/${referenceRelative.split(path.sep).join('/')}`;
  const current = `${baseURL}/docs/visual-audit/${OUTPUT_NAME}/${capture.filename}`;
  await page.setContent(`<!doctype html><style>body{margin:0;background:#06131e;color:white;font:800 18px system-ui}.head{padding:18px 24px;font-size:25px;letter-spacing:.08em}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:0 18px 18px}figure{margin:0;padding:12px;background:#0b2638;border:1px solid #2877a0;border-radius:14px}figcaption{padding:0 0 9px;color:#70dfff}img{display:block;width:100%;height:820px;object-fit:contain;background:#04111a}</style><div class="head">BLASTLINE · ${label.toUpperCase()} · REFERENCE / CURRENT GAME</div><div class="grid"><figure><figcaption>VISUAL DIRECTION — NOT GAMEPLAY EVIDENCE</figcaption><img src="${reference}"></figure><figure><figcaption>CURRENT BROWSER CAPTURE</figcaption><img src="${current}"></figure></div>`);
  await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth));
  await page.screenshot({ path: path.join(OUTPUT, `comparison-${label}.png`), fullPage: true });
  await page.close();
}

async function makeDifferenceBoard(label, baselineRelative, captureKey) {
  const capture = captures[captureKey];
  const baselinePath = path.join(ROOT, baselineRelative);
  if (!capture || !fs.existsSync(baselinePath)) return;
  const page = await browser.newPage({ viewport: { width: 900, height: 950 }, deviceScaleFactor: 1 });
  const baseline = `${baseURL}/${baselineRelative.split(path.sep).join('/')}`;
  const current = `${baseURL}/docs/visual-audit/${OUTPUT_NAME}/${capture.filename}`;
  await page.setContent(`<!doctype html><style>body{margin:0;background:#07131d;color:white;font:800 17px system-ui}.head{padding:18px}.stack{position:relative;width:860px;height:850px;margin:0 20px;background:#000}.stack img{position:absolute;width:100%;height:100%;object-fit:contain}.new{mix-blend-mode:difference;opacity:.88}.legend{padding:10px 20px;color:#7ce5ff}</style><div class="head">${label.toUpperCase()} · CURRENT-vs-BASELINE DIFFERENCE</div><div class="stack"><img src="${baseline}"><img class="new" src="${current}"></div><div class="legend">Bright pixels indicate substantial visual change. Images are normalized to one frame.</div>`);
  await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth));
  await page.screenshot({ path: path.join(OUTPUT, `diff-${label}.png`), fullPage: true });
  await page.close();
}

let unexpectedError = null;
try {
  if (PERF_ONLY) {
    await runSection('performance', runPerformanceValidation);
  } else if (FUNCTIONAL_ONLY) {
    await runSection('interaction', runInteractionValidation);
    await runSection('progression', runEndlessProgression);
    await runSection('responsive', runResponsiveValidation);
  } else {
    const portrait = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    for (const mode of ['home', 'horde', 'gate', 'boats', 'dense', 'frenzy', 'pause', 'shop', 'armory', 'boss-reward', 'revive', 'boss-entrance', 'boss-phase-1', 'boss-phase-3', 'boss-death', 'chaos', 'gameover']) await captureState(portrait, 'portrait', mode);
  await portrait.close();

  const landscape = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
  for (const mode of ['home', 'horde', 'gate', 'boats', 'dense', 'frenzy', 'pause', 'shop', 'armory', 'boss-reward', 'revive', 'boss-entrance', 'boss-phase-1', 'boss-phase-3', 'boss-death', 'chaos', 'gameover']) await captureState(landscape, 'landscape', mode);
  await landscape.close();

  record('portraitDenseCrowd', captures['portrait-dense'].entityCounts.squad >= 48 && captures['portrait-dense'].entityCounts.enemies >= 80, captures['portrait-dense'].entityCounts);
  record('landscapeDenseCrowd', captures['landscape-dense'].entityCounts.squad >= 48 && captures['landscape-dense'].entityCounts.enemies >= 80, captures['landscape-dense'].entityCounts);
  record('portraitAndLandscapeProfiles', captures['portrait-horde'].audit.projection.profile === 'portrait' && captures['landscape-horde'].audit.projection.profile === 'landscape');
  for (const viewport of ['portrait', 'landscape']) {
    const frenzy = captures[`${viewport}-frenzy`];
    record(
      `${viewport}FrenzyPresentation`,
      frenzy.audit.frenzy.borderAlpha > 0 && frenzy.audit.frenzy.cornerAlpha > 0 && frenzy.audit.frenzy.centerAlpha === 0 && frenzy.audit.frenzyBadge.visible && frenzy.audit.frenzyBadge.text.includes('FRENZY'),
      { pixels: frenzy.audit.frenzy, badge: frenzy.audit.frenzyBadge },
    );
  }

  if (!CAPTURES_ONLY) {
    await runSection('interaction', runInteractionValidation);
    await runSection('progression', runEndlessProgression);
    await runSection('responsive', runResponsiveValidation);
    await runSection('performance', runPerformanceValidation);
  }

  await makeComparisonBoard('home', 'docs/art-reference/high-quality/01-home-screen.png', 'landscape-home');
  await makeComparisonBoard('gameplay', 'docs/art-reference/high-quality/02-gameplay-lane-choice.png', 'landscape-horde');
  await makeComparisonBoard('gate', 'docs/art-reference/high-quality/04-gameplay-stat-gates.png', 'landscape-gate');
  await makeComparisonBoard('dense-horde', 'docs/art-reference/high-quality/05-elite-wave.png', 'landscape-dense');
  await makeComparisonBoard('frenzy', 'docs/art-reference/high-quality/10-endgame-chaos.png', 'landscape-frenzy');
  await makeComparisonBoard('boss', 'docs/art-reference/high-quality/06-boss-battle.png', 'landscape-boss-phase-3');
  await makeComparisonBoard('shop', 'docs/art-reference/high-quality/07-between-waves-upgrades.png', 'landscape-shop');
  await makeComparisonBoard('armory', 'docs/art-reference/high-quality/07-between-waves-upgrades.png', 'landscape-armory');
  await makeComparisonBoard('boss-reward', 'docs/art-reference/high-quality/07-between-waves-upgrades.png', 'landscape-boss-reward');
  await makeComparisonBoard('chaos', 'docs/art-reference/high-quality/10-endgame-chaos.png', 'landscape-chaos');
  await makeComparisonBoard('game-over', 'docs/art-reference/high-quality/09-game-over.png', 'landscape-gameover');
  await makeDifferenceBoard('portrait-gameplay', 'docs/visual-audit/final-2026-08-15/mobile-gameplay.png', 'portrait-horde');
    await makeDifferenceBoard('landscape-gameplay', 'docs/visual-audit/final-2026-08-15/desktop-gameplay.png', 'landscape-horde');
  }
} catch (error) {
  unexpectedError = error;
  failures.push({ name: 'unexpectedException', details: error.stack || error.message });
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

record('noConsoleErrors', errors.length === 0, errors);
record('noFailedRequests', failedRequests.length === 0, failedRequests);
record('noHttpErrors', httpErrors.length === 0, httpErrors);
record('noSourceMastersAtRuntime', ![...requests].some(requestPath => requestPath.includes('/assets/source/')), [...requests]);
record('generatedOceanRuntimeAsset', [...requests].some(requestPath => requestPath.endsWith('/ocean-surface-v2.webp')), [...requests]);

const result = {
  generatedAt: new Date().toISOString(),
  revision: REVISION,
  dirty: DIRTY,
  runtimeMatchesRevision: RUNTIME_MATCHES_REVISION,
  runtimeSha256: Object.fromEntries(Object.entries(SNAPSHOT.manifest).map(([file, metadata]) => [file, metadata.sha256])),
  sourceSnapshot: { capturedAt: SNAPSHOT.capturedAt, sha256: SNAPSHOT.sha256, bytes: SNAPSHOT.bytes, servedFrozenRuntime: true, changedOnDiskDuringRun: SNAPSHOT.changedFiles(), workspaceRevisionAtEnd: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() },
  browser: { name: BROWSER_NAME, version: browserVersion, executableOverride: process.env.BLASTLINE_CHROMIUM_PATH || null },
  environment: { platform: os.platform(), arch: os.arch(), cpuModels: [...new Set(os.cpus().map(cpu => cpu.model))], logicalCpus: os.cpus().length, totalMemory: os.totalmem() },
  scope: PERF_ONLY ? 'performance-only' : FUNCTIONAL_ONLY ? 'functional-only' : CAPTURES_ONLY ? 'captures-only' : 'all',
  fullSoak: FULL_SOAK,
  durations: { normalMs: NORMAL_DURATION_MS, stressMs: STRESS_DURATION_MS, soakMs: SOAK_DURATION_MS },
  thresholds: {
    normalP95Ms: 16.7,
    stress4xP95Ms: 33.3,
    framesOver50Fraction: .01,
    heapGrowthFraction: .15,
    soak1xP95Ms: 16.7,
    entityCaps: { enemies: 220, playerBullets: 720, enemyBullets: 150, stressParticles: 100 },
  },
  targetViewports: {
    portrait: { width: 390, height: 844, deviceScaleFactor: 1, touch: true },
    landscape: { width: 1365, height: 768, deviceScaleFactor: 1 },
  },
  pass: failures.length === 0,
  automatedFullMatrixPassed: FULL_SOAK && !PERF_ONLY && !FUNCTIONAL_ONLY && !CAPTURES_ONLY && BROWSER_NAME === 'chromium' && failures.length === 0,
  manualVisualReview: 'Required separately; automated captures do not establish a visual score or natural play quality.',
  checks,
  failures,
  performance,
  captures,
  runtimeRequests: [...requests].sort(),
  consoleErrors: errors,
  failedRequests,
  httpErrors,
  unexpectedError: unexpectedError?.message || null,
};

const report = `${JSON.stringify(result, null, 2)}\n`;
fs.writeFileSync(path.join(OUTPUT, 'validation.json'), report);
if (FULL_SOAK) fs.writeFileSync(path.join(OUTPUT, 'validation-full.json'), report);
// Only a complete final report supersedes the recovery checkpoint. An aborted
// process leaves its partial file and already-finished raw samples intact.
fs.rmSync(path.join(OUTPUT, 'validation-partial.json'), { force: true });
fs.writeFileSync(path.join(OUTPUT, 'runtime-asset-manifest.md'), `# Runtime asset manifest\n\nGenerated by the real-browser validator. Source masters are forbidden at runtime.\n\n${result.runtimeRequests.map(requestPath => `- \`${requestPath}\``).join('\n')}\n`);
console.log(JSON.stringify({ pass: result.pass, automatedFullMatrixPassed: result.automatedFullMatrixPassed, revision: result.revision, failures: result.failures, performance: Object.fromEntries(Object.entries(result.performance).map(([name, value]) => [name, value.raf ? { rafP95: value.raf.p95, renderedP95: value.rendered.p95, renderedOver50: value.rendered.over50, renderedPerRaf: value.renderedPerRaf } : value.frames ? { durationMs: value.durationMs, heapGrowth: value.heapGrowth, rafP95: value.frames.raf.p95, renderedP95: value.frames.rendered.p95, renderedOver50: value.frames.rendered.over50, windows: Object.fromEntries(Object.entries(value.windows).map(([window, stats]) => [window, { rafP95: stats.raf.p95, renderedP95: stats.rendered.p95, renderedOver50: stats.rendered.over50 }])) } : value])), output: OUTPUT }, null, 2));
if (!result.pass) process.exitCode = 1;
