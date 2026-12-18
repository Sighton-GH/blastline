import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from '/tmp/blastline-resumed/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';

const root = '/tmp/blastline-resumed';
const output = '/tmp/blastline-role-parity-89b2cdc';
mkdirSync(output, { recursive: false });
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 128 * 1024 * 1024 });
const refs = ['c457354', '89b2cdc'];
const variants = new Map();
for (const ref of refs) {
  const revision = git('rev-parse', ref).toString().trim();
  const directory = mkdtempSync('/tmp/blastline-role-runtime-');
  execFileSync('tar', ['-x', '-C', directory], { input: git('archive', revision, 'index.html', 'styles.css', 'src', 'assets') });
  const snapshot = captureRuntimeSnapshot(directory);
  assert.ok(snapshotMatchesGitTree(snapshot, git('ls-tree', '-r', revision).toString()));
  variants.set(ref, { revision, directory, snapshot });
}
const fixture = readFileSync(path.join(root, 'tools/legal-build-fixture.mjs'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = createServer((request, response) => {
  const [, variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://local').pathname).split('/');
  const file = parts.join('/') || 'index.html';
  const data = file === 'legal.mjs' ? fixture : variants.get(variant)?.snapshot.read(file);
  response.writeHead(data ? 200 : 404, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
const report = { browser: browser.version(), sources: [...variants.values()].map(({ revision, snapshot }) => ({ revision, sha256: snapshot.sha256 })),
  samples: [], failures: [] };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
    const captures = [];
    for (const ref of refs) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      page.on('pageerror', error => report.failures.push(error.message));
      page.on('console', event => { if (event.type() === 'error') report.failures.push(event.text()); });
      await page.addInitScript(() => {
        const next = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => next(() => callback(1100));
      });
      await page.goto('http://127.0.0.1:' + server.address().port + '/' + ref + '/?qa=1');
      await page.waitForFunction(() => __blastlineTest?.getState().assetsReady === 'true');
      const states = await page.evaluate(async () => {
        const game = __blastlineTest;
        const core = await import('./src/core.mjs');
        const { makeLegalAdvancedBuild } = await import('./legal.mjs');
        const result = [];
        game.reset(522, 'veteran');
        game.freeze(true);
        function capture(name) {
          game.drawAtInterpolation(1);
          const { visibleSquad, upgradeTiers } = game.getState();
          result.push({ name, visibleSquad, upgradeTiers, image: document.querySelector('#game').toDataURL() });
        }
        capture('fresh');
        game.stressScene();
        game.freeze(true);
        const build = makeLegalAdvancedBuild(core);
        game.setBuild({ ...build.player, formationDensity: 4, protectedFor: 1_000_000 });
        game.setUpgradeTiers(build.upgradeTiers);
        game.setFrenzy(62);
        game.advance(.85);
        capture('legal-maxima');
        game.setUpgradeTiers({ ...build.upgradeTiers, armor: 3, heavyOrdnance: 0, fireRate: 0, piercing: 7 });
        capture('changed-roles');
        return result;
      });
      captures.push(states.map(({ image, ...metadata }) => {
        const bytes = Buffer.from(image.split(',')[1], 'base64');
        writeFileSync(path.join(output, viewport.width + '-' + ref + '-' + metadata.name + '.png'), bytes);
        return { ...metadata, sha256: hash(bytes) };
      }));
      await context.close();
    }
    assert.deepEqual(captures[1], captures[0]);
    assert.ok(captures[0][1].visibleSquad >= 60);
    assert.notEqual(captures[0][1].sha256, captures[0][2].sha256, 'changed roles are visible in the real render');
    report.samples.push({ viewport, matches: captures[0] });
  }
  assert.deepEqual(report.failures, []);
  const before = await import(path.join(variants.get(refs[0]).directory, 'src/core.mjs'));
  const after = await import(path.join(variants.get(refs[1]).directory, 'src/core.mjs'));
  const sessions = [{ upgradeTiers: {} }, { purchaseCounts: { damage: 3, fireRate: 10, armor: 4 } },
    { upgradeTiers: { heavyOrdnance: 5, shock: 3, multishot: 3, piercing: 8, frost: 3 } }];
  for (const session of sessions) {
    const lookup = after.createSquadRoleSelector(session);
    for (let slot = -128; slot <= 128; slot++) assert.equal(lookup(slot), before.squadRoleForSlot(session, slot));
  }
  const samples = [];
  for (const useCache of [false, true, true, false]) {
    let total = 0;
    const began = performance.now();
    for (let iteration = 0; iteration < 12000; iteration++) {
      const session = sessions[iteration % sessions.length];
      const lookup = useCache ? after.createSquadRoleSelector(session) : slot => before.squadRoleForSlot(session, slot);
      for (let slot = 0; slot < 60; slot++) total += lookup(slot).length;
    }
    samples.push({ useCache, total, elapsedMs: performance.now() - began });
  }
  assert.ok(samples.every(sample => sample.total === samples[0].total));
  report.selector = { exactlyMatchedSelections: 3 * 257, samples };
} catch (error) {
  report.failures.push(error.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
