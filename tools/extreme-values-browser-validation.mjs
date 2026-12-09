// Explicit numeric-boundary fixtures, served from immutable production bytes.
// These are UI/persistence regressions, not naturally acquired balances.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const root = path.resolve(process.env.BLASTLINE_ROOT || new URL('..', import.meta.url).pathname);
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const snapshot = captureRuntimeSnapshot(root);
const output = path.join(root, 'docs/visual-audit/recovery-2026-12-07', `numeric-ui-${new Date().toISOString().replace(/[:.]/g, '-')}-${revision.slice(0, 12)}`);
fs.mkdirSync(output, { recursive: true });
const report = { revision, scope: 'Synthetic maximum-safe counters and malformed saved records; actual production load, damage awards and DOM navigation. No natural-play or performance claim.',
  browser: null, harnessHash: crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  snapshot: { capturedAt: snapshot.capturedAt, sha256: snapshot.sha256, matchesGitTree: snapshotMatchesGitTree(snapshot, execFileSync('git', ['ls-tree', '-r', revision], { cwd: root, encoding: 'utf8' })) },
  checks: [], errors: [] };
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify(snapshot.manifest, null, 2) + '\n');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://local').pathname.slice(1) || 'index.html');
  const data = snapshot.read(relative);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(relative)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data || 'Not in the captured runtime');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true, ...(process.env.BLASTLINE_CHROMIUM_PATH ? { executablePath: process.env.BLASTLINE_CHROMIUM_PATH } : {}) });
report.browser = browser.version();
async function observe(page, name, selectors, panels) {
  const details = await page.evaluate(({ selectors, panels }) => {
    const bounds = rect => ({ left: rect.left, right: rect.right, width: rect.width });
    const values = selectors.flatMap(selector => [...document.querySelectorAll(selector)].map(element => {
      const range = document.createRange(); range.selectNodeContents(element);
      const text = range.getBoundingClientRect(), parent = element.parentElement.getBoundingClientRect();
      return { selector, text: element.textContent, title: element.title, ariaLabel: element.getAttribute('aria-label'), bounds: bounds(text), parent: bounds(parent),
        fits: text.left >= parent.left - 1 && text.right <= parent.right + 1 && text.left >= -1 && text.right <= innerWidth + 1 };
    }));
    const containers = panels.map(selector => {
      const element = document.querySelector(selector); const box = element.getBoundingClientRect();
      return { selector, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, bounds: bounds(box), fits: element.scrollWidth <= element.clientWidth + 1 && box.left >= -1 && box.right <= innerWidth + 1 };
    });
    return { values, containers, state: __blastlineTest.getState(), profile: JSON.parse(localStorage.getItem('blastline.profile.v1') || 'null') };
  }, { selectors, panels });
  const pass = details.values.every(value => value.fits && !/Infinity|NaN|∞/.test(value.text)) && details.containers.every(value => value.fits);
  report.checks.push({ name, pass, details });
  await page.screenshot({ path: path.join(output, `${name}.webp`), type: 'webp', quality: 88 });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
  return details;
}
try {
  for (const [width, height] of [[320, 568], [390, 844], [1365, 768]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      localStorage.setItem('blastline.profile.v1', JSON.stringify({ salvage: Number.MAX_SAFE_INTEGER, lastSeen: Date.now(), tiers: {}, earned: Number.MAX_SAFE_INTEGER, best: { score: Number.MAX_SAFE_INTEGER, wave: 1000000 }, runs: 3 }));
      localStorage.setItem('blastline-records-v1', JSON.stringify({ bestScore: Number.MAX_SAFE_INTEGER, bestWave: 1000000, bestCombo: Number.MAX_SAFE_INTEGER, runs: 3 }));
    });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
    page.on('requestfailed', request => report.errors.push(`${request.url()}: ${request.failure()?.errorText}`));
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(() => !document.querySelector('#playBtn').disabled);
    await observe(page, `${width}-home`, ['#homeBestScore', '#homeBestWave', '#homeBestCombo', '.meta-head b'], ['#menu .home-actions']);
    await page.locator('#playBtn').click();
    await page.evaluate(() => {
      __blastlineTest.combatFixture({ enemies: [{ type: 'grunt', x: 0, y: .5, hp: 1, speed: 0, rewardFactor: Number.MAX_SAFE_INTEGER }], bullets: [{ x: 0, y: .55, vx: 0, vy: -1, power: 2 }] });
      __blastlineTest.advance(.15); __blastlineTest.setWave(1000000); __blastlineTest.drawAtInterpolation(1);
    });
    await observe(page, `${width}-hud`, ['#scoreLabel', '#pointsLabel', '#waveLabel'], ['#hud']);
    await page.locator('#pauseBtn').click();
    await observe(page, `${width}-pause`, ['#pausePoints', '.brief-item b'], ['#pausePanel .dashboard-card']);
    await page.locator('#pauseShopBtn').click();
    await observe(page, `${width}-armory`, ['#rewardBalanceValue', '.reward-card .synergy'], ['#rewardPanel .reward-shell']);
    await page.evaluate(() => { __blastlineTest.closePauseShop(); __blastlineTest.resume(); __blastlineTest.forceGameOver(); });
    const ended = await observe(page, `${width}-gameover`, ['#finalScore', '#finalWave', '#finalKills', '#finalSalvage'], ['#gameOverPanel .end-card']);
    report.checks.push({ name: `${width}-full-bank-does-not-claim-uncredited-salvage`, pass: ended.profile.salvage === Number.MAX_SAFE_INTEGER && ended.values.find(value => value.selector === '#finalSalvage').text === 'SALVAGE BANK FULL', savedSalvage: ended.profile.salvage });
    await context.close();
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => localStorage.setItem('blastline-records-v1', JSON.stringify({ bestScore: 'Infinity', bestWave: '1e309', bestCombo: -7, runs: { value: 4 } })));
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(() => !document.querySelector('#playBtn').disabled);
  await observe(page, 'malformed-records', ['#homeBestScore', '#homeBestWave', '#homeBestCombo'], ['#menu .home-actions']);
  const records = await page.evaluate(() => __blastlineTest.getState().records);
  report.checks.push({ name: 'records-remain-finite-in-memory', pass: Object.values(records).every(value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0), records });
  await context.close();
} catch (error) { report.errors.push(error.stack); }
finally {
  await browser.close(); await new Promise(resolve => server.close(resolve));
  report.snapshot.changedOnDisk = snapshot.changedFiles();
  report.pass = !report.errors.length && report.checks.every(check => check.pass);
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, checks: report.checks.length, failed: report.checks.filter(check => !check.pass).map(check => check.name), errors: report.errors, pass: report.pass }, null, 2));
if (!report.pass) process.exitCode = 1;
