import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureRuntimeSnapshot} from './validation-snapshot.mjs';
import {installFrameProbe,measureFrames} from './browser-metrics.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const snapshot=captureRuntimeSnapshot(root);
const original=snapshot.read('src/game.js').toString();
const contextLine="canvas.getContext('2d', { alpha: true, desynchronized: true })";
const clearLine='  ctx.clearRect(0, 0, W, H);\n  ctx.drawImage(environmentSnapshot.current() || environmentCanvas, 0, 0, W, H);';
if(!original.includes(contextLine)||!original.includes(clearLine))throw new Error('Expected original surface operations are absent');
const opaque=original.replace(contextLine,contextLine.replace('alpha: true','alpha: false'));
const variants={before:original,opaque,'opaque-no-clear':opaque.replace(clearLine,clearLine.replace('  ctx.clearRect(0, 0, W, H);\n',''))};
const out=path.join(root,'docs/visual-audit/recovery-2026-12-07',`canvas-surfaces-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((request,response)=>{
  const parts=decodeURIComponent(new URL(request.url,'http://localhost').pathname).replace(/^\//,'').split('/');
  const variant=parts.shift();const relative=parts.join('/')||'index.html';
  const data=relative==='src/game.js'?variants[variant]:snapshot.read(relative);
  response.writeHead(data?200:404,{'Content-Type':mime[path.extname(relative)]||'application/octet-stream','Cache-Control':'no-store'}).end(data||'Missing frozen source');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined});
const report={revision,browser:browser.version(),scope:'Source-frozen surface optimization experiment. Four seven-second live4x controls/trials, followed by time-frozen pixel-only fixtures. Not full stress/soak acceptance.',
  snapshot:snapshot.manifest,sourceHashes:Object.fromEntries(Object.entries(variants).map(([key,value])=>[key,crypto.createHash('sha256').update(value).digest('hex')])),trials:[],pixels:[],errors:[]};
const ready=page=>page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
try {
  for(const variant of ['before','opaque','opaque-no-clear','before']){
    const context=await browser.newContext({viewport:{width:1365,height:768},deviceScaleFactor:1});const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push(`${variant}: ${error.message}`));await installFrameProbe(page);
    await page.goto(`${base}/${variant}/?qa=1`);await ready(page);await page.locator('#playBtn').click();
    await page.evaluate(()=>__blastlineTest.stressScene());const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await page.waitForTimeout(800);const frames=await measureFrames(page,7000);
    report.trials.push({variant,frames,contextAttributes:await page.locator('#game').evaluate(canvas=>canvas.getContext('2d').getContextAttributes())});
    await context.close();
  }
  const comparePage=await browser.newPage();
  for(const [name,viewport,mode,dpr] of [
    ['portrait-horde',{width:390,height:844},'horde',1],['landscape-dense',{width:1365,height:768},'dense',1],
    ['portrait-boss-entrance',{width:390,height:844},'boss-entrance',1],['compact-boss-entrance',{width:568,height:320},'boss-entrance',1],
    ['portrait-free-reward',{width:390,height:844},'boss-reward',1],['fractional-dpr',{width:1365,height:768},'horde',1.5],
  ]) {
    const buffers={};
    for(const variant of ['before','opaque-no-clear']){
      const context=await browser.newContext({viewport,deviceScaleFactor:dpr});const page=await context.newPage();
      page.on('pageerror',error=>report.errors.push(`${variant}-${name}: ${error.message}`));
      await page.addInitScript(()=>{const native=requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>native(()=>callback(1000));});
      await page.goto(`${base}/${variant}/?capture=${mode}`);await ready(page);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await page.screenshot({path:path.join(out,`${variant}-${name}.png`)});
      const url=await page.locator('#game').evaluate(canvas=>canvas.toDataURL());
      buffers[variant]=url;
      if(name==='portrait-boss-entrance'||name==='compact-boss-entrance')report.pixels.push({variant,name,hudBounds:await page.locator('#bossHud').boundingBox()});
      await context.close();
    }
    const comparison=await comparePage.evaluate(async images=>{
      const read=async url=>{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const context=canvas.getContext('2d');context.drawImage(image,0,0);return context.getImageData(0,0,canvas.width,canvas.height).data;};
      let changedPixels=0,maxChannelDifference=0;const a=await read(images.before),b=await read(images['opaque-no-clear']);
      if(a.length!==b.length)throw new Error('Pixel dimensions differ');
      for(let offset=0;offset<a.length;offset+=4){let changed=false;for(let c=0;c<4;c++){const delta=Math.abs(a[offset+c]-b[offset+c]);if(delta)changed=true;maxChannelDifference=Math.max(maxChannelDifference,delta);}if(changed)changedPixels++;}
      return {changedPixels,totalPixels:a.length/4,maxChannelDifference};
    },buffers);
    report.pixels.push({name,...comparison});
  }
  await comparePage.close();
}catch(error){report.errors.push(error.stack||error.message);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(report,null,2));}
console.log(JSON.stringify({out,errors:report.errors,trials:report.trials.map(({variant,frames})=>({variant,p95:frames.rendered.p95,over50:frames.rendered.over50,ratio:frames.renderedPerRaf})),pixels:report.pixels},null,2));
if(report.errors.length)process.exitCode=1;
