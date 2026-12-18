import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '/tmp/blastline-joint-01a256bd/node_modules/playwright/index.mjs';

const root = '/tmp/blastline-main-taming-01a256bd';
const versions = {
  control: execFileSync('git', ['show', '57b2d54:src/game.js'], { cwd: root, encoding: 'utf8' }),
  candidate: await fs.readFile(path.join(root, 'src/game.js'), 'utf8'),
};
const fixture = `
  globalThis.tamingTest = {
    prepare() {
      const q = globalThis.__blastlineTest;
      q.freeze(true);
      for (let seed = 1; seed <= 100; seed += 1) {
        q.reset(seed);
        run.player._shot = 1000;
        run.player.protectedFor = 1000;
        run.spawnTimer = run.gateTimer = 1000;
        run.player.taming = 3;
        const enemy = spawnEnemy('grunt', { lane: 1, x: 0, y: .6, speed: 0 });
        enemy.hp = enemy.maxHp = 1000;
        run.bullets.push(pools.bullets.take({ x: 0, y: .61, previousX: 0, previousY: .61, vx: 0, vy: -.9, power: 1, taming: 3, hitsLeft: 1 }));
        q.advance(1 / 60);
        if (enemy.charmed) return { seed, time: ambientTime, points: run.points, kills: run.kills };
      }
      throw new Error('Fixture failed to convert a live enemy with an actual projectile collision');
    },
    read() {
      const allies = run.enemies.filter(enemy => enemy.charmed);
      return { time: ambientTime, state, points: run.points, kills: run.kills,
        allies: allies.map(enemy => ({ dead: enemy.dead, deathLife: enemy.deathLife })),
        visibleCollapse: globalThis.observedTamingCollapse || 0 };
    },
  };`;
const server = http.createServer(async (request, response) => {
  try {
    const [version, ...segments] = new URL(request.url, 'http://localhost').pathname.split('/').slice(1);
    const relative = segments.join('/') || 'index.html';
    const extension = path.extname(relative);
    const type = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
      '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' }[extension] || 'application/octet-stream';
    let data = relative === 'src/game.js' ? versions[version] : await fs.readFile(path.join(root, relative));
    if (relative === 'src/game.js') {
      data = data.replace('if (qaMode) {', 'if (qaMode) {' + fixture)
        .replace('function drawEnemy(enemy) {', 'function drawEnemy(enemy) {\n  if (qaMode && enemy.charmed && enemy.dead && enemy.deathLife > 0) globalThis.observedTamingCollapse = (globalThis.observedTamingCollapse || 0) + 1;');
    }
    response.writeHead(200, { 'Content-Type': type }).end(data);
  } catch (error) { response.writeHead(404).end(error.message); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true });
try {
  for (const version of Object.keys(versions)) {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.clock.install();
      await page.goto(`http://127.0.0.1:${server.address().port}/${version}/?qa=1`);
      await page.waitForFunction(() => globalThis.__blastlineTest && document.querySelector('#gameCanvas')?.dataset.assetsReady === 'true', { timeout: 15000 });
      const start = await page.evaluate(() => tamingTest.prepare());
      await page.keyboard.press('Escape');
      await page.clock.runFor(8500);
      const paused = await page.evaluate(() => tamingTest.read());
      assert.equal(paused.state, 'paused');
      assert.ok(paused.time - start.time >= 8);
      assert.deepEqual(paused.allies, [{ dead: false, deathLife: 0 }]);
      await page.keyboard.press('Escape');
      const stages = await page.evaluate(() => {
        const q = globalThis.__blastlineTest;
        q.advance(1 / 60);
        const resumed = tamingTest.read();
        if (!resumed.allies.length) return { resumed };
        q.advance(7.9);
        const before = tamingTest.read();
        for (let i = 0; i < 7 && tamingTest.read().allies[0] && !tamingTest.read().allies[0].dead; i++) q.advance(1 / 60);
        return { resumed, before, collapse: tamingTest.read() };
      });
      if (version === 'control') assert.equal(stages.resumed.allies.length, 0);
      else {
        assert.deepEqual(stages.resumed.allies, [{ dead: false, deathLife: 0 }]);
        assert.deepEqual(stages.before.allies, [{ dead: false, deathLife: 0 }]);
        assert.deepEqual(stages.collapse.allies, [{ dead: true, deathLife: .28 }]);
        assert.equal(stages.collapse.points, start.points);
        assert.equal(stages.collapse.kills, start.kills);
        await page.clock.runFor(34);
        assert.ok((await page.evaluate(() => tamingTest.read())).visibleCollapse > 0);
        assert.equal(await page.evaluate(() => { __blastlineTest.advance(.35); return tamingTest.read().allies.length; }), 0);
      }
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ version, viewport, convertedByActualHit: true, pausedSeconds: paused.time - start.time, stages, errors }));
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
