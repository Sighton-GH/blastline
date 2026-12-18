import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
const root = '/tmp/blastline-main-profile';
const server = spawn(process.execPath, [path.join(root, 'tools/static-preview-server.mjs'), '--host', '127.0.0.1', '--port', '4186'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  const result = await Promise.race([once(server.stdout, 'data').then(() => true), once(server, 'exit').then(() => false)]);
  assert.ok(result);
  browser = await chromium.launch();
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() { throw new DOMException('Storage is blocked for this origin', 'SecurityError'); },
        });
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
      await page.goto('http://127.0.0.1:4186/?qa=1');
      await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
      await page.locator('#playBtn').click();
      await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
      await page.waitForFunction(() => __blastlineTest.getState().activeEnemies > 1);
      await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(250);
      await page.keyboard.up('ArrowLeft');
      await page.locator('#pauseBtn').click();
      await page.waitForFunction(() => __blastlineTest.getState().state === 'paused');
      await page.locator('#resumeBtn').click();
      await page.waitForFunction(() => __blastlineTest.getState().state === 'playing');
      assert.deepEqual(errors, []);
      console.log(viewport.width + '×' + viewport.height + ' passed deployment, steering and pause/resume with the browser storage getter blocked');
    } finally { await context.close(); }
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
