import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
assert.equal(process.env.BLASTLINE_BROWSER_LOCK_HELD, '1', 'Run under the BLASTLINE browser lock');
const revision = '565f830d040c17e4b0580d3cc8c7246282657c86';
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 128 * 1024 * 1024 });
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(pathToFileURL(path.join(root, 'tools/validation-snapshot.mjs')));
const source = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-opening-runtime-'));
execFileSync('tar', ['-x', '-C', source], { input: git('archive', revision, 'index.html', 'styles.css', 'src', 'assets') });
const snapshot = captureRuntimeSnapshot(source);
assert.ok(snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision).toString()));
const originalCore = snapshot.read('src/core.mjs').toString();
const originalHealth = 'export const BOSS_OPENING_HP = 3_000;';
assert.equal(originalCore.split(originalHealth).length, 2);
const originalGame = snapshot.read('src/game.js').toString();
const originalDispatch = '    dmgGate: archetype.gate(run.player),';
const originalJuggernaut = '    gate: p => Math.min(1, .35 + (p.pierce || 0) * .14 + (p.criticalChance || 0) * 1.4) },';
assert.equal(originalGame.split(originalDispatch).length, 2);
assert.equal(originalGame.split(originalJuggernaut).length, 2);
const arm = 'opening-4000-with-armor';
const variantCore = originalCore.replace(originalHealth, 'export const BOSS_OPENING_HP = 4_000;');
const variantGame = originalGame
  .replace(originalDispatch, '    dmgGate: (run.wave === 3 && archetype.openingGate ? archetype.openingGate : archetype.gate)(run.player),')
  .replace(originalJuggernaut, `    openingGate: p => Math.min(1, .42 + (p.pierce || 0) * .075 + (p.criticalChance || 0) * .95),
${originalJuggernaut}`);

const baseHarness = git('show', `${revision}:tools/runtime-balance-validation.mjs`).toString();
const policySource = git('show', `${revision}:tools/runtime-policy.mjs`).toString();
const { createRuntimePolicy } = await import(`data:text/javascript;base64,${Buffer.from(policySource).toString('base64')}`);
const start = baseHarness.indexOf('function runPolicy(');
const end = baseHarness.indexOf('function summaryFor(', start);
assert.ok(start >= 0 && end > start);
const loop = '    if (state.state === \'game-over\') break;';
const policyRunner = baseHarness.slice(start, end).trim();
assert.equal(policyRunner.split(loop).length, 2);
const runOpening = policyRunner.replace(loop, `${loop}\n    if (state.bossHistory.some(boss => boss.wave === 3 && boss.outcome)) break;`);

const controlDir = path.join(root, 'docs/recovery/2026-12-07/devin-opening-boss-hp-pilot-2026-12-09T00-01-16-515Z');
const previous = JSON.parse(fs.readFileSync(path.join(controlDir, 'report.json'), 'utf8'));
assert.equal(previous.complete, true);
assert.deepEqual(previous.errors, []);
assert.equal(previous.hashes.baselineRuntime, snapshot.sha256);
assert.equal(previous.hashes.runner, sha(runOpening));
assert.equal(previous.hashes.policySource, sha(policySource));
const { jobs, parameters } = previous;
const output = path.join(root, 'docs/recovery/2026-12-07', `devin-opening-boss-hp-pilot-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(output);
const rowsPath = path.join(output, 'runs.ndjson');
const report = {
  revision, arm, controlDir: path.basename(controlDir), acceptanceEligible: false,
  scope: 'Accelerated Wave 3 opening-boss diagnostic on every matched job of the retained exact control. Try 4,000 HP with .42 base damage intake, +.075 per Pierce and +.95 times Critical chance for the opening boss only. The runner stops after the opening boss; no claims about natural play, full-game balance or frame timing.',
  viewport: { width: 1365, height: 768 }, dpr: 1, jobs, parameters,
  hashes: {
    baselineRuntime: snapshot.sha256, baseHarness: sha(baseHarness), runner: sha(runOpening),
    policySource: sha(policySource), pilot: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
    coreByArm: { [arm]: sha(variantCore) },
    gameByArm: { [arm]: sha(variantGame) },
  },
  complete: false, completed: 0, errors: [],
};
const save = () => fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'runtime-manifest.json'), JSON.stringify(snapshot.manifest, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'runner.mjs.txt'), runOpening + '\n');
fs.copyFileSync(fileURLToPath(import.meta.url), path.join(output, 'pilot.mjs.txt'));
save();
console.log(output);

const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((request, response) => {
  const file = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
  const bytes = file === 'src/core.mjs' ? variantCore : file === 'src/game.js' ? variantGame : snapshot.read(file);
  if (!bytes) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  report.browser = browser.version();
  let next = 0;
  await Promise.all([0, 1].map(async worker => {
    const context = await browser.newContext({ viewport: report.viewport, deviceScaleFactor: report.dpr });
    try {
      await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory = (${createRuntimePolicy.toString()});` });
      const page = await context.newPage();
      page.on('pageerror', error => report.errors.push({ worker, arm, message: error.message }));
      page.on('requestfailed', request => report.errors.push({ worker, arm, url: request.url(), failure: request.failure() }));
      page.on('response', response => {
        if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
          report.errors.push({ worker, arm, url: response.url(), status: response.status() });
        }
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
      await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
      await page.evaluate(() => __blastlineTest.freeze(true));
      while (next < jobs.length) {
        const job = jobs[next++];
        const run = await page.evaluate(({ body, args }) => (new Function(`return (${body})`)())(args),
          { body: runOpening, args: { ...job, ...parameters } });
        fs.appendFileSync(rowsPath, JSON.stringify({ arm, ...run }) + '\n');
        report.completed++;
        if (report.completed % 10 === 0) {
          save();
          console.log(`${report.completed}/${jobs.length}`);
        }
      }
    } finally {
      await context.close();
    }
  }));
  report.complete = report.completed === jobs.length;
} catch (error) {
  report.errors.push({ message: error.stack });
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(source, { recursive: true, force: true });
  save();
  if (!report.complete || report.errors.length) process.exitCode = 1;
}
