import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';

const roots = { control: '/tmp/blastline-control-01a256bd', candidate: '/tmp/blastline-shock-arcs-01a256bd' };
const snapshots = {};
for (const [name, cwd] of Object.entries(roots)) {
  const snapshot = captureRuntimeSnapshot(cwd);
  const tree = execFileSync('git', ['ls-tree', '-r', 'HEAD'], { cwd, encoding: 'utf8' });
  assert.ok(snapshotMatchesGitTree(snapshot, tree));
  snapshots[name] = snapshot;
}
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const [variant, ...parts] = new URL(req.url, 'http://local').pathname.slice(1).split('/');
  const file = parts.join('/') || 'index.html';
  const bytes = snapshots[variant]?.read(file);
  res.writeHead(bytes ? 200 : 404, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream' }).end(bytes);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
const results = {};
try {
  for (const variant of Object.keys(roots)) for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        const native = requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => native(() => callback(1000));
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/?qa=1`);
      await page.waitForFunction(() => __blastlineTest.getState().assetsReady === 'true' && __blastlineTest.surfaceAudit().environment.ready);
      const hit = await page.evaluate(() => {
        const q = __blastlineTest;
        const enemies = [{ x: 0, y: .65, hp: 1000, maxHp: 1000 }, { x: .24, y: .60, hp: 1000, maxHp: 1000 }];
        const { aim } = q.combatFixture({ enemies }).enemies[0];
        q.combatFixture({ enemies, bullets: Array.from({ length: 36 }, () => ({
          x: aim.x, y: aim.y, previousX: aim.x, previousY: aim.y, vx: 0, vy: -.1, shock: 3, power: 5,
        })) });
        q.advance(1 / 60);
        q.drawAtInterpolation(1);
        return { count: q.arcFlashCount(), enemies: q.debugEnemies(), activeProjectiles: q.getState().bullets };
      });
      assert.equal(hit.enemies[0].hp, 820);
      assert.ok(hit.enemies[1].hp < 1000 && hit.enemies[1].haltUntil > 0);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `/tmp/blastline-repeated-shock-${variant}-${viewport.width}.png` });
      results[`${variant}-${viewport.width}`] = hit;
    } finally { await context.close(); }
  }
  for (const width of [390, 1365]) {
    const { count: before, ...control } = results[`control-${width}`];
    const { count: after, ...candidate } = results[`candidate-${width}`];
    assert.deepEqual(candidate, control);
    assert.ok(before > 1, 'control had duplicate visible connections');
    assert.equal(after, 1, 'one current source-to-target shock connection remains');
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(results, null, 2));
