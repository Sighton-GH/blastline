import fs from 'node:fs';
import { chromium } from '/tmp/blastline-surge-merge/node_modules/playwright/index.mjs';
import { installFrameProbe, measureFrames } from '/tmp/blastline-resumed/tools/browser-metrics.mjs';

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1365, height: 768 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const events = [];
const save = event => {
  events.push({time: new Date().toISOString(), ...event});
  fs.writeFileSync('/tmp/blastline-debug-synthetic.json', JSON.stringify(events, null, 2));
  console.log(event.kind, event.error || '');
};
let timeout;
try {
  const scripts = new Map();
  cdp.on('Debugger.scriptParsed', event => scripts.set(event.scriptId, event.url));
  cdp.on('Debugger.paused', event => {
    save({ kind: 'paused', reason: event.reason, frames: event.callFrames.map(frame => ({ functionName: frame.functionName, url: scripts.get(frame.location.scriptId), line: frame.location.lineNumber + 1, column: frame.location.columnNumber + 1 })) });
    void cdp.send('Debugger.resume').catch(() => {});
  });
  await cdp.send('Debugger.enable');
  page.on('pageerror', error => save({ kind: 'pageerror', error: error.stack }));
  await installFrameProbe(page);
  await page.goto('http://127.0.0.1:4183/?qa=1');
  await page.waitForFunction(() => globalThis.__blastlineTest?.getState().assetsReady === 'true');
  await page.evaluate(async () => {
    const core = await import('/src/core.mjs');
    __blastlineTest.stressScene();
    __blastlineTest.setBuild({ fireRate: core.MAX_FIRE_RATE, projectiles: core.MAX_PROJECTILES, bulletSpeed: core.MAX_BULLET_SPEED, pierce: core.MAX_PIERCE, ricochet: 3, shock: 3, frost: 3 });
    __blastlineTest.setVeterans(60);
    __blastlineTest.setFrenzy(13);
  });
  await page.waitForTimeout(1000);
  await cdp.send('Emulation.setCPUThrottlingRate',{ rate: 4 });
  save({ kind: 'measurement-start' });
  timeout = setTimeout(() => {
    save({ kind: 'request-pause' });
    void cdp.send('Debugger.pause').catch(error => save({ kind: 'pause-error', error: error.message }));
  }, 11_000);
  const frames = await measureFrames(page, 8_000);
  save({ kind: 'completed', p95: frames.rendered.p95, frames: frames.rendered.samples, simulation: frames.simulation });
} catch (error) {
  save({ kind: 'failed', error: error.stack });
  void cdp.send('Page.crash').catch(() => {});
} finally {
  clearTimeout(timeout);
  const hardExit = setTimeout(() => process.exit(1), 6000);
  await browser.close();
  clearTimeout(hardExit);
}
