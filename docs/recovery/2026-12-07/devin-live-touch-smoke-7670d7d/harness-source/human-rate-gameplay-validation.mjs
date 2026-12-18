// Full runs with live requestAnimationFrame and genuine browser input.
// Decisions are scripted, not human play. No QA mutation/advance/freeze is used.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

// Import the exact retained policy/contract bytes that their hashes describe.
// These dependency-free modules must not be reread after a separate import.
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const toolSources = Object.fromEntries(['human-rate-gameplay-validation.mjs', 'runtime-policy.mjs', 'human-rate-contract.mjs', 'validation-snapshot.mjs']
  .map(name => [name, fs.readFileSync(new URL(`./${name}`, import.meta.url))]));
const { createRuntimePolicy } = await import(`data:text/javascript;base64,${toolSources['runtime-policy.mjs'].toString('base64')}`);
const { validateHumanRateOptions, assessHumanRateRuns } = await import(`data:text/javascript;base64,${toolSources['human-rate-contract.mjs'].toString('base64')}`);
const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(`data:text/javascript;base64,${toolSources['validation-snapshot.mjs'].toString('base64')}`);

const ROOT = path.resolve(process.env.BLASTLINE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const lock = process.env.BLASTLINE_BROWSER_LOCK || path.resolve(ROOT, '..', 'browser-validation.lock');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };
const difficulties = arg('--difficulties', 'recruit,veteran,elite').split(',');
const policies = arg('--policies', 'balanced,ordnance,elemental').split(',');
const inputs = arg('--inputs', 'keyboard,mouse,touch').split(',');
const maxWallSeconds = Number(arg('--seconds', '1200'));
const smoke = process.argv.includes('--smoke');
validateHumanRateOptions({ difficulties, policies, inputs, maxWallSeconds });
if (process.env.BLASTLINE_BROWSER_LOCK_HELD !== '1') {
  const child = spawnSync('flock', [lock, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BLASTLINE_BROWSER_LOCK_HELD: '1' } });
  if (child.error) throw child.error;
  process.exit(child.status ?? 1);
}
const decisionMs = 500;
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ROOT, encoding: 'utf8' }).trim();
const runtimeSnapshot = captureRuntimeSnapshot(ROOT);
const hashes = Object.fromEntries(Object.entries(runtimeSnapshot.manifest).map(([file, data]) => [file, data.sha256]));
const gitTree = execFileSync('git', ['ls-tree', '-r', revision], { cwd: ROOT, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
const sourceMatchesRevision = snapshotMatchesGitTree(runtimeSnapshot, gitTree);
if (!sourceMatchesRevision) throw new Error('Human-rate gameplay validation requires a committed runtime');
const snapshotMetadata = { capturedAt: runtimeSnapshot.capturedAt, sha256: runtimeSnapshot.sha256, bytes: runtimeSnapshot.bytes, sourceMatchesRevision };
const harnessHash = hash(toolSources['human-rate-gameplay-validation.mjs']);
const policyHash = hash(toolSources['runtime-policy.mjs']);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(arg('--output', path.join(ROOT, 'docs', 'recovery', '2026-12-07', `human-rate-${stamp}-${revision.slice(0, 12)}`)));
fs.mkdirSync(output, { recursive: true });
if (fs.existsSync(path.join(output, 'manifest.json'))) throw new Error(`Evidence directory already exists: ${output}`);
const manifest = {
  kind: 'Scripted decisions at human rate with live rAF and genuine DOM/browser input; not a human subjective review or isolated performance benchmark',
  startedAtUtc: new Date().toISOString(), complete: false, lock,
  revision, dirty, sourceHashes: hashes, runtimeSnapshot: snapshotMetadata, harnessHash, policyHash,
  contractHash: hash(toolSources['human-rate-contract.mjs']),
  snapshotHelperHash: hash(toolSources['validation-snapshot.mjs']),
  hardware: { cpus: os.cpus().length, memory: os.totalmem(), platform: process.platform },
  parameters: { difficulties, policies, inputs, maxWallSeconds, decisionMs, smoke },
  qaCalls: ['getState (read)', 'ambient (read)', 'enemyBulletList (read)', 'frameMetrics (read)', 'projectileAudit (read at run end)'],
};
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.mkdirSync(path.join(output, 'harness-source'));
for (const [name, bytes] of Object.entries(toolSources)) fs.writeFileSync(path.join(output, 'harness-source', name), bytes);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const target = path.resolve(ROOT, `.${pathname === '/' ? '/index.html' : pathname}`);
  if (!target.startsWith(`${ROOT}${path.sep}`)) return response.writeHead(403).end();
  const relative = path.relative(ROOT, target);
  const snapshot = runtimeSnapshot.read(relative);
  if (snapshot) return response.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(snapshot);
  response.writeHead(404).end('Not present in the immutable runtime snapshot');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const results = [], errors = [];
let browser;

async function recordMotion(cdp, directory, viewport) {
  const framesDir = path.join(directory, 'motion-frames');
  fs.mkdirSync(framesDir, { recursive: true });
  const frames = [];
  const handler = event => {
    const name = `frame-${String(frames.length).padStart(6, '0')}.jpg`;
    fs.writeFileSync(path.join(framesDir, name), Buffer.from(event.data, 'base64'));
    frames.push({ name, timestamp: event.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', handler);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 72, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 6 });
  return async () => {
    await cdp.send('Page.stopScreencast');
    await wait(100);
    cdp.off('Page.screencastFrame', handler);
    fs.writeFileSync(path.join(directory, 'motion-timestamps.json'), JSON.stringify({ frames, timing: 'CDP monotonic timestamps; video preserves each observed interval, including long frames' }) + '\n');
    if (frames.length < 2) return { frames: frames.length, video: null, error: 'Not enough captured frames' };
    const list = frames.flatMap((frame, i) => [`file '${frame.name}'`, `duration ${Math.max(.001, (frames[i + 1]?.timestamp ?? frame.timestamp + .1) - frame.timestamp).toFixed(6)}`]);
    list.push(`file '${frames.at(-1).name}'`);
    fs.writeFileSync(path.join(framesDir, 'frames.txt'), list.join('\n') + '\n');
    const video = path.join(directory, 'full-run.mp4');
    const code = await new Promise(resolve => {
      const encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(framesDir, 'frames.txt'), '-fps_mode', 'vfr', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video], { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      encoder.stderr.on('data', bytes => { stderr += bytes; });
      encoder.on('error', error => resolve({ code: null, error: error.message }));
      encoder.on('close', code => resolve({ code, error: stderr || null }));
    });
    if (code.code === 0) fs.rmSync(framesDir, { recursive: true });
    return { frames: frames.length, observedSeconds: frames.at(-1).timestamp - frames[0].timestamp, video: code.code === 0 ? 'full-run.mp4' : null, error: code.error };
  };
}

async function executeRun(difficulty, policy, input, runIndex) {
  const viewport = input === 'touch' ? { width: 390, height: 844 } : { width: 1365, height: 768 };
  const name = `${String(runIndex + 1).padStart(2, '0')}-${difficulty}-${policy}-${input}`;
  const directory = path.join(output, name);
  fs.mkdirSync(directory, { recursive: true });
  const context = await browser.newContext({ viewport, deviceScaleFactor: input === 'touch' ? 2 : 1, hasTouch: input === 'touch', isMobile: input === 'touch' });
  await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory = (${createRuntimePolicy.toString()});` });
  const page = await context.newPage();
  const runErrors = [];
  page.on('pageerror', error => runErrors.push({ kind: 'pageerror', message: error.message }));
  page.on('console', message => { if (message.type() === 'error') runErrors.push({ kind: 'console', message: message.text() }); });
  page.on('requestfailed', request => runErrors.push({ kind: 'network', url: request.url(), message: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) runErrors.push({ kind: 'http', url: response.url(), status: response.status() }); });
  let stopMotion;
  const screenshots = [], purchases = [], invalid = [], transitions = [], sampleKeys = new Set();
  let motion, finalState, elapsed = 0, recoveries = 0, lastState, lastWave = 0;
  const screenshot = async label => {
    const file = `${String(screenshots.length).padStart(3, '0')}-${label}.png`;
    await page.screenshot({ path: path.join(directory, file) });
    screenshots.push({ file, wallSeconds: elapsed });
  };
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
    const cdp = await context.newCDPSession(page);
    stopMotion = await recordMotion(cdp, directory, viewport);
    await screenshot('home');
    await page.locator(`button[data-difficulty="${difficulty}"]`).click();
    await page.locator('#playBtn').click();
    const starting = await page.evaluate(({ policy, policySeed }) => {
      globalThis.__naturalPolicy = __blastlinePolicyFactory({ policy, policySeed });
      return __blastlineTest.getState();
    }, { policy, policySeed: runIndex + 1 });
    const began = Date.now();
    let previousTouchX = viewport.width / 2;
    while ((elapsed = (Date.now() - began) / 1000) < maxWallSeconds) {
      const iteration = Date.now();
      const observation = await page.evaluate(async () => {
        const qa = __blastlineTest, state = qa.getState();
        const hazards = qa.enemyBulletList();
        const target = __naturalPolicy.steeringTarget(state, hazards);
        const free = document.querySelector('#rewardCards .synergy')?.textContent === 'FREE UPGRADE';
        const ids = [...document.querySelectorAll('#rewardCards .reward-card:not([disabled])')].map(card => card.dataset.upgrade);
        const purchase = state.state === 'armory' ? __naturalPolicy.chooseUpgrade(ids, state, free) : null;
        const { createProjection, roadHalfWidth } = await import('/src/projection.mjs');
        return { state, seconds: qa.ambient(), target, pointerX: innerWidth / 2 + target * roadHalfWidth(createProjection(innerWidth, innerHeight), .9), purchase, free };
      });
      const { state, seconds, target, pointerX, purchase, free } = observation;
      finalState = state;
      for (const key of ['troops', 'skillPoints', 'score', 'power', 'fireRate', 'armor', 'playerX']) if (!Number.isFinite(state[key])) invalid.push({ reason: 'nonfinite value', key, value: String(state[key]) });
      const entry = { wallSeconds: +elapsed.toFixed(3), combatSeconds: +seconds.toFixed(3), state: state.state, wave: state.wave, playerX: state.playerX, target, troops: state.troops, points: state.skillPoints, kills: state.kills, lives: state.lives, boss: state.boss ? { hp: state.boss.hp, phase: state.boss.phase } : null, enemies: state.activeEnemies, bullets: state.bullets };
      fs.appendFileSync(path.join(directory, 'timeline.ndjson'), JSON.stringify(entry) + '\n');
      if (state.state !== lastState || state.wave !== lastWave) {
        transitions.push(entry);
        if (state.state === 'recovery' && lastState !== 'recovery') recoveries += 1;
        await screenshot(`wave-${state.wave}-${state.state}`);
        console.log(`${name}: ${state.state}, wave ${state.wave}, ${seconds.toFixed(1)} combat seconds, ${state.troops} squad`);
      }
      lastState = state.state; lastWave = state.wave;
      const special = state.boss ? `boss-wave-${state.wave}-phase-${state.boss.phase}` : state.frenzyTimer > 0 ? `frenzy-wave-${state.wave}` : state.gates.some(g => !g.hit && g.y > .35) ? `gate-wave-${state.wave}` : state.activeEnemies >= 100 ? `dense-wave-${state.wave}` : null;
      if (special && !sampleKeys.has(special)) { sampleKeys.add(special); await screenshot(special); }
      if (invalid.length || state.state === 'game-over') break;
      if (state.state === 'armory') {
        if (purchase) {
          await wait(400);
          await page.locator(`#rewardCards .reward-card[data-upgrade="${purchase}"]`).click();
          const after = await page.evaluate(() => __blastlineTest.getState());
          purchases.push({ wave: state.wave, id: purchase, free, cost: state.skillPoints - after.skillPoints, tier: after.upgradeTiers[purchase] || 0 });
        } else {
          await wait(900);
          await page.locator('#rewardFooter .armory-continue').click();
        }
      } else if (['playing', 'boss', 'recovery'].includes(state.state)) {
        if (input === 'mouse') await page.mouse.move(pointerX, viewport.height * .88, { steps: 4 });
        else if (input === 'touch') {
          const y = Math.round(viewport.height * .88), x = Math.round(pointerX);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: previousTouchX, y }] });
          for (let step = 1; step <= 4; step += 1) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(previousTouchX + (x - previousTouchX) * step / 4), y }] });
            await wait(25);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          previousTouchX = x;
        } else {
          const delta = target - state.playerX;
          if (Math.abs(delta) > .05) {
            const key = delta < 0 ? 'ArrowLeft' : 'ArrowRight';
            await page.keyboard.down(key);
            await wait(Math.min(350, Math.max(30, Math.abs(delta) / 2.05 * 1000)));
            await page.keyboard.up(key);
          }
        }
      } else { invalid.push({ reason: 'unexpected state', state: state.state }); break; }
      await wait(Math.max(0, decisionMs - (Date.now() - iteration)));
    }
    const ending = await page.evaluate(() => ({ state: __blastlineTest.getState(), combatSeconds: __blastlineTest.ambient(), frames: __blastlineTest.frameMetrics(), firing: __blastlineTest.projectileAudit?.().logical || null }));
    finalState = ending.state;
    let retry = null;
    if (finalState.state === 'game-over') {
      await page.locator('#retryBtn').click();
      await wait(750);
      const restarted = await page.evaluate(() => __blastlineTest.getState());
      retry = { state: restarted.state, wave: restarted.wave, power: restarted.power, upgradeTiers: restarted.upgradeTiers, pass: restarted.state === 'playing' && restarted.wave === 1 && Object.keys(restarted.upgradeTiers).length === 0 };
      await screenshot('retry');
      await page.keyboard.press('p');
      await page.locator('#pauseHomeBtn').click();
      await screenshot('returned-home');
    }
    motion = await stopMotion(); stopMotion = null;
    const result = { name, difficulty, policy, input, viewport, starting: { seed: starting.seed, troops: starting.troops, power: starting.power, lives: starting.lives, upgrades: starting.upgradeTiers }, wallSeconds: elapsed, combatSeconds: ending.combatSeconds, state: finalState.state, censored: finalState.state !== 'game-over', wave: finalState.wave, troops: finalState.troops, points: finalState.skillPoints, kills: finalState.kills, recoveries, bossHistory: finalState.bossHistory || [], firing: ending.firing, purchases, transitions, screenshots, motion, frames: ending.frames, retry, errors: runErrors, invalid, uninterrupted: true, qaMutations: 0 };
    fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    return result;
  } catch (error) {
    invalid.push({ reason: error.stack || error.message });
    const result = { name, difficulty, policy, input, viewport, state: finalState?.state, censored: true, errors: runErrors, invalid, screenshots, transitions, purchases };
    fs.writeFileSync(path.join(directory, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    return result;
  } finally {
    if (stopMotion) await stopMotion().catch(error => errors.push({ name, motion: error.message }));
    await context.close();
  }
}

try {
  browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
  manifest.browser = browser.version();
  fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  let index = 0;
  for (const difficulty of difficulties) {
    for (let i = 0; i < policies.length; i += 1) {
      const result = await executeRun(difficulty, policies[i], inputs[i % inputs.length], index++);
      results.push(result);
      fs.appendFileSync(path.join(output, 'runs.ndjson'), JSON.stringify(result) + '\n');
    }
  }
  manifest.complete = true;
} catch (error) { errors.push({ setup: error.stack || error.message }); }
finally {
  try { await browser?.close(); } catch (error) { errors.push({ closure: error.stack || error.message }); }
  await new Promise(resolve => server.close(resolve));
  manifest.endedAtUtc = new Date().toISOString();
  manifest.toolIdentityAtClosure = Object.fromEntries(Object.entries(toolSources).map(([name, bytes]) => {
    let currentHash = null;
    try { currentHash = hash(fs.readFileSync(new URL(`./${name}`, import.meta.url))); } catch {}
    return [name, { retainedHash: hash(bytes), currentHash, unchanged: hash(bytes) === currentHash }];
  }));
  manifest.toolIdentityUnchanged = Object.values(manifest.toolIdentityAtClosure).every(entry => entry.unchanged);
  fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const acceptance = assessHumanRateRuns({ complete: manifest.complete, sourceMatchesRevision, toolIdentityUnchanged: manifest.toolIdentityUnchanged, results, errors, difficulties, policies, smoke });
  const report = { ...manifest, results, errors, acceptance: { ...acceptance, requiresHumanReview: true, note: 'Live browser observations and scripted input do not establish subjective enjoyment or replace visual review. A censored or smoke run is incomplete, never a passing full run.' } };
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, completed: results.length, acceptance: report.acceptance, errors }, null, 2));
  if (!acceptance.technicalPass || (!smoke && !acceptance.pass)) process.exitCode = 1;
}
