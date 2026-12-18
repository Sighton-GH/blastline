import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Paired diagnostic, not the full balance gate. Both arms use the existing
// runtime policy and 0.5-second decision interval. No runtime files are edited.
const root = '/media/bryan/OptiData1/VS Code/Personal Projects/blastline';
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
const load = filename => import(pathToFileURL(path.join(root, filename)));
const { captureRuntimeSnapshot } = await load('tools/validation-snapshot.mjs');
const { createRuntimePolicy } = await load('tools/runtime-policy.mjs');
const snapshot = captureRuntimeSnapshot(root);
const core = snapshot.read('src/core.mjs').toString();
const old = 'const enemyGrowthOffset = Math.max(0, wave - 4) * mode.lateGrowth;';
assert.equal(core.split(old).length, 2);
const specCurve = core.replace(old, 'const enemyGrowthOffset = 0;');
const tempoOnly = process.argv.includes('--tempo');
const siegeOnly = process.argv.includes('--siege');
const oldSpeed = '0.048 + logScale * 0.004';
assert.equal(core.split(oldSpeed).length, 2);
const tempo = specCurve.replace(oldSpeed, '(0.048 + logScale * 0.004) * (1 + Math.min(.36, Math.max(0, wave - 4) * .045))')
  .replace('BOSS_OPENING_HP = 3_000;', 'BOSS_OPENING_HP = 5_000;');
const siege = specCurve.replace('BOSS_OPENING_HP = 3_000;', 'BOSS_OPENING_HP = 5_000;')
  .replace('BOSS_CHAPTER_HP_GROWTH = 2.4;', 'BOSS_CHAPTER_HP_GROWTH = 3.3;');
const game = snapshot.read('src/game.js').toString();
const attack = game.indexOf('function spawnBossAttack()');
const finish = game.indexOf('function finishBoss()', attack);
assert.ok(attack >= 0 && finish > attack);
const siegeGame = game.slice(0, attack) + game.slice(attack, finish)
  .replace('  const patternCount =', '  const damageScale = Math.max(1, Math.min(4, bossIndexForWave(run.wave) - 1));\n  const patternCount =')
  .replaceAll('damage: boss.phase >= 3 ? 2 : 1,', 'damage: damageScale * (boss.phase >= 3 ? 2 : 1),')
  .replace('damage: 1, speed: .6', 'damage: damageScale, speed: .6') + game.slice(finish);
const versions = siegeOnly ? { siege } : tempoOnly ? { tempo } : { inherited: core, specCurve };
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const harness = fs.readFileSync(path.join(root, 'tools/runtime-balance-validation.mjs'), 'utf8');
const first = harness.indexOf('function runPolicy(');
const last = harness.indexOf('function summaryFor(', first);
assert.ok(first >= 0 && last > first);
const runPolicy = harness.slice(first, last).trim();
const parameters = {
  difficulty: 'veteran', secondsLimit: 900, decisionSeconds: .5,
  pairs: [[1, 'balanced'], [2, 'power'], [3, 'ordnance'], [5, 'critPierce'], [7, 'elemental']],
};
const report = {
  acceptanceEligible: false, scope: siegeOnly
    ? 'Matched accelerated Veteran siege pilot. Preserve ordinary growth, march speed and wave scheduling; test 5000 opening boss HP, 3.3 chapter growth, and bounded telegraphed attack damage starting at boss three.'
    : tempoOnly
    ? 'Accelerated Veteran tempo pilot matched to the already captured inherited and specCurve rows. Increase march speed after wave 4 within the existing speed cap; raise only opening boss HP to 5000. No fixture or policy change.'
    : 'Paired accelerated runtime diagnosis, Veteran only. Restore specified per-wave growth in the served variant; all other runtime and policy bytes unchanged.',
  snapshot: snapshot.sha256, game: hash(siegeOnly ? siegeGame : game),
  policy: hash(createRuntimePolicy.toString()), harness: hash(harness),
  core: Object.fromEntries(Object.entries(versions).map(([name, source]) => [name, hash(source)])),
  parameters, pairs: [], errors: [],
};
const output = new URL(`./balance-curve-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url);
const save = () => fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
const mime = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png' };
const server = http.createServer((request, response) => {
  const [variant, ...parts] = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const data = file === 'src/core.mjs' ? versions[variant]
    : file === 'src/game.js' && variant === 'siege' ? siegeGame : snapshot.read(file);
  response.writeHead(data ? 200 : 404, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  response.end(data);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch();
  report.browser = browser.version();
  for (const [index, [seed, policy]] of parameters.pairs.entries()) {
    const order = siegeOnly ? ['siege'] : tempoOnly ? ['tempo'] : index % 2 ? ['specCurve', 'inherited'] : ['inherited', 'specCurve'];
    for (const variant of order) {
      const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, deviceScaleFactor: 1 });
      try {
        await context.addInitScript({ content: `globalThis.__blastlinePolicyFactory = (${createRuntimePolicy.toString()});` });
        const page = await context.newPage();
        page.on('pageerror', error => report.errors.push({ variant, seed, message: error.message }));
        await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
        await page.waitForFunction(() => __blastlineTest?.getState().assetsReady === 'true');
        const data = await page.evaluate(({ body, args }) => {
          const run = new Function(`return (${body})`)();
          return run(args);
        }, { body: runPolicy, args: { seed, policy, ...parameters } });
        report.pairs.push({ variant, ...data });
        save();
        console.log(variant, seed, policy, data.state, data.seconds, data.wave, data.bossHistory[0]?.duration, data.invalid);
      } finally {
        await context.close();
      }
    }
  }
} catch (error) {
  report.errors.push({ message: error.stack });
} finally {
  report.changedOnDisk = snapshot.changedFiles();
  save();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  console.log(output.pathname);
  if (report.errors.length) {
    console.error(report.errors);
    process.exitCode = 1;
  }
}
