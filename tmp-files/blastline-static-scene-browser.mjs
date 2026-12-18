import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';

const roots = { control: '/tmp/blastline-control-01a256bd', candidate: '/tmp/blastline-static-scene' };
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
  for (const variant of Object.keys(roots)) for (const dpr of [1, 2]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr });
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
      const before = await page.evaluate(() => ({ ...__blastlineTest.surfaceAudit().environment, scale: __blastlineTest.getState().renderScale }));
      await page.evaluate(() => {
        __blastlineTest.stressScene();
        __blastlineTest.freeze(true);
        __blastlineTest.drawAtInterpolation(1);
      });
      await page.waitForFunction(() => __blastlineTest.surfaceAudit().environment.ready);
      const after = await page.evaluate(() => ({ ...__blastlineTest.surfaceAudit().environment, scale: __blastlineTest.getState().renderScale }));
      assert.ok(after.scale < before.scale, 'combat resolution must actually change');
      assert.equal(after.generation - before.generation, variant === 'control' ? 1 : 0);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction(prior => __blastlineTest.surfaceAudit().environment.ready && __blastlineTest.surfaceAudit().environment.generation > prior, after.generation);
      const rotated = await page.evaluate(() => ({ ...__blastlineTest.surfaceAudit().environment, ...__blastlineTest.waterMaskAudit() }));
      assert.equal(rotated.maxDeckAlpha, 0);
      assert.equal(rotated.minWaterAlpha, 255);
      assert.deepEqual(errors, []);
      results[`${variant}-dpr${dpr}`] = { before, after, rotated };
    } finally { await context.close(); }
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(results, null, 2));
