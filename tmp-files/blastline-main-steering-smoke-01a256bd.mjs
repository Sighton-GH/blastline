import assert from 'node:assert/strict';
import { chromium } from '/tmp/blastline-joint-01a256bd/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const root = '/tmp/blastline-main-steering-01a256bd';
const server = spawn(process.execPath, ['tools/static-preview-server.mjs', '--host', '127.0.0.1', '--port', '4188'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
let browser;
try {
  assert.ok(await Promise.race([once(server.stdout, 'data').then(() => true), once(server, 'exit').then(() => false)]));
  browser = await chromium.launch();
  for (const viewport of [{width:390,height:844},{width:1365,height:768}]) {
    const context = await browser.newContext({viewport,hasTouch:true});
    try {
      const page = await context.newPage(), errors=[];
      page.on('pageerror', error=>errors.push(error.message));
      await page.goto('http://127.0.0.1:4188/?qa=1');
      await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
      await page.locator('#playBtn').click();
      const reset = () => page.evaluate(()=>{ __blastlineTest.reset(391,'veteran'); __blastlineTest.freeze(true); });
      const move = seconds => page.evaluate(seconds=>__blastlineTest.advance(seconds).playerX, seconds);
      await reset();
      await page.keyboard.down('a');
      const whileHeld = await move(.16);
      await page.keyboard.down('Shift');
      await page.keyboard.up('A');
      await page.keyboard.up('Shift');
      const stopped = await move(.7);
      assert.ok(whileHeld < -.05);
      assert.ok(stopped < -.08 && stopped > -.5, 'modifier change must release steering before the road edge');
      assert.ok(Math.abs(await move(.35) - stopped) < .01);

      await reset();
      const cdp=await context.newCDPSession(page), y=Math.round(viewport.height*.68);
      const width=await page.evaluate(async()=>{const {createProjection,roadHalfWidth}=await import('/src/projection.mjs');return roadHalfWidth(createProjection(innerWidth,innerHeight),.9);});
      const t=(id,lane)=>({id,x:Math.round(viewport.width/2+width*lane),y});
      const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await send('touchStart',[t(1,-.22)]);
      assert.ok(await move(.35)<-.1);
      await send('touchStart',[t(1,-.22),t(2,.74)]);
      assert.ok(await move(.35)<-.1);
      await send('touchEnd',[t(1,-.22)]);
      await send('touchMove',[t(1,.22)]);
      assert.ok(await move(.35)>.1);
      await send('touchEnd',[]);
      assert.deepEqual(errors,[]);
      console.log(`${viewport.width}×${viewport.height} modifier-release and two-finger ownership passed`);
    } finally { await context.close(); }
  }
} finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
