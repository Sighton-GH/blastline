import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
const root = '/tmp/blastline-main-static-01a256bd';
const server = spawn(process.execPath, ['tools/static-preview-server.mjs', '--host', '127.0.0.1', '--port', '4186'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  assert.ok(await Promise.race([once(server.stdout, 'data').then(() => true), once(server, 'exit').then(() => false)]));
  browser = await chromium.launch();
  for (const viewport of [{ width: 390, height: 844 }, { width: 1365, height: 768 }]) {
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        const setters = Object.getOwnPropertyDescriptors(HTMLCanvasElement.prototype);
        CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
          if (!window.backingProbe && this.canvas.id === 'game' && source instanceof HTMLCanvasElement
            && args.length === 4 && args[0] === 0 && args[1] === 0 && args[2] === innerWidth && args[3] === innerHeight) {
            const probe = window.backingProbe = { source, writes: [] };
            for (const field of ['width', 'height']) {
              const { get, set } = setters[field];
              Object.defineProperty(source, field, { get() { return get.call(this); }, set(value) {
                probe.writes.push([field, value]); set.call(this, value);
              } });
            }
          }
          return draw.call(this, source, ...args);
        };
      });
      await page.goto('http://127.0.0.1:4186/?qa=1');
      await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true' && globalThis.backingProbe);
      const state = await page.evaluate(() => {
        const canvas = document.querySelector('#game');
        const before = Number(canvas.dataset.renderScale);
        backingProbe.writes.length = 0;
        __blastlineTest.stressScene();
        __blastlineTest.setBuild({ troops: 90, formationDensity: 4 });
        __blastlineTest.freeze(true);
        return { before, after: Number(canvas.dataset.renderScale), writes: backingProbe.writes };
      });
      assert.ok(state.after < state.before, 'combat resolution actually changed');
      assert.deepEqual(state.writes, [], 'static bridge backing was reused');
      const rotated = { width: viewport.height, height: viewport.width };
      await page.setViewportSize(rotated);
      await page.waitForFunction(width => backingProbe.source.width === width, rotated.width);
      const backing = await page.evaluate(() => ({ width: backingProbe.source.width, height: backingProbe.source.height }));
      assert.deepEqual(backing, rotated);
      assert.deepEqual(errors, []);
      console.log(`${viewport.width}×${viewport.height}: combat scale ${state.before} → ${state.after} reused the bridge; rotation resized it`);
    } finally { await context.close(); }
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
