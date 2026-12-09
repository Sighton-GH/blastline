// Explicit fault fixture: native Canvas2D.reset() recreates default drawing
// state, followed by synthetic context events. This does not claim a GPU crash.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot } from './validation-snapshot.mjs';
import { installFrozenVisualClock } from './frozen-visual-clock.mjs';

const root=path.resolve(new URL('..',import.meta.url).pathname);
const revision=execFileSync('git',['rev-parse',process.env.BLASTLINE_CONTEXT_REVISION||'HEAD'],{cwd:root,encoding:'utf8'}).trim();
const archive=fs.mkdtempSync(path.join(os.tmpdir(),'blastline-context-'));
execFileSync('tar',['-x','-C',archive],{input:execFileSync('git',['archive',revision,'src','assets/blastline','index.html','styles.css'],{cwd:root,maxBuffer:30*1024*1024})});
const snapshot=captureRuntimeSnapshot(archive);
const output=path.join(root,'docs/visual-audit/recovery-2026-12-07',`context-recovery-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(output,{recursive:true});
const report={revision,scope:'Fault regression using actual Canvas2D.reset(), explicit synthetic contextlost/contextrestored events and native Resume interaction. Frozen horde artwork; no real driver loss, frame-pacing or natural-play claim.',
  toolSha256:crypto.createHash('sha256').update(fs.readFileSync(new URL(import.meta.url))).digest('hex'),runtimeSha256:snapshot.sha256,cases:[],errors:[],failedRequests:[],complete:false,pass:false};
const save=()=>fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(output,'runtime-manifest.json'),JSON.stringify(snapshot.manifest,null,2)+'\n');save();
const server=http.createServer((request,response)=>{
  const relative=decodeURIComponent(new URL(request.url,'http://local').pathname.slice(1)||'index.html'),bytes=snapshot.read(relative);
  const mime=/\.m?js$/.test(relative)?'text/javascript':relative.endsWith('.css')?'text/css':relative.endsWith('.html')?'text/html':'application/octet-stream';
  response.writeHead(bytes?200:404,{'Content-Type':mime,'Cache-Control':'no-store'}).end(bytes||'Not in exact runtime');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
try {
  browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined});report.browser=browser.version();
  for(const viewport of [{width:390,height:844,dpr:1},{width:390,height:844,dpr:2},{width:320,height:568,dpr:2},{width:1365,height:768,dpr:2}]) {
    const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr});
    // Zero keeps frozen visual time stationary even when native Resume writes a real
    // performance.now() timestamp. A positive synthetic timestamp could move the
    // water clock if Resume occurred earlier than it; strict pixels remain required.
    await context.addInitScript(installFrozenVisualClock);
    const page=await context.newPage();page.on('pageerror',error=>{report.errors.push(error.message);save();});page.on('requestfailed',request=>report.failedRequests.push(request.url()));
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1&capture=horde`);
    await page.waitForFunction(()=>__blastlineTest?.getState().assetsReady==='true');
    await page.evaluate(()=>{
      window.__contextDrawingState=ctx=>Object.fromEntries(['direction','fillStyle','filter','font','fontKerning','fontStretch','fontVariantCaps','globalAlpha','globalCompositeOperation','imageSmoothingEnabled','imageSmoothingQuality','letterSpacing','lineCap','lineDashOffset','lineJoin','lineWidth','miterLimit','shadowBlur','shadowColor','shadowOffsetX','shadowOffsetY','strokeStyle','textAlign','textBaseline','textRendering','wordSpacing'].map(key=>[key,String(ctx[key])]));
    });
    const before=await page.evaluate(()=>{
      const q=__blastlineTest,canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');q.drawAtInterpolation(1);
      const matrix=ctx.getTransform();window.__contextPixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      return{state:q.getState(),clock:q.clockAudit?.()??null,surfaces:q.surfaceAudit(),drawingState:__contextDrawingState(ctx),canvasPng:canvas.toDataURL('image/png'),matrix:{a:matrix.a,b:matrix.b,c:matrix.c,d:matrix.d,e:matrix.e,f:matrix.f},width:canvas.width,height:canvas.height};
    });
    const label=`${viewport.width}x${viewport.height}-dpr${viewport.dpr}`;
    fs.writeFileSync(path.join(output,`${label}-canvas-before.png`),Buffer.from(before.canvasPng.split(',')[1],'base64'));delete before.canvasPng;
    await page.screenshot({path:path.join(output,`${label}-before.webp`),type:'webp',quality:88});
    const lost=await page.evaluate(()=>{
      const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');ctx.reset();
      const event=new Event('contextlost',{cancelable:true});canvas.dispatchEvent(event);
      return{prevented:event.defaultPrevented,state:__blastlineTest.getState().state,matrix:ctx.getTransform().toString()};
    });
    const restored=await page.evaluate(()=>{document.querySelector('#game').dispatchEvent(new Event('contextrestored'));const m=document.querySelector('#game').getContext('2d').getTransform();return{a:m.a,b:m.b,c:m.c,d:m.d,e:m.e,f:m.f};});
    if(await page.locator('#resumeBtn').isVisible())await page.locator('#resumeBtn').click();
    const after=await page.evaluate(()=>{
      const q=__blastlineTest,canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');q.drawAtInterpolation(1);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let changedPixels=0,maxDifference=0;
      let left=canvas.width,top=canvas.height,right=-1,bottom=-1;const bands={};
      for(let i=0;i<pixels.length;i+=4){let changed=false;for(let channel=0;channel<4;channel++){const d=Math.abs(pixels[i+channel]-__contextPixels[i+channel]);if(d)changed=true;maxDifference=Math.max(maxDifference,d);}if(changed){changedPixels++;const x=(i/4)%canvas.width,y=Math.floor(i/4/canvas.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);const band=Math.floor(y/50)*50;bands[band]=(bands[band]||0)+1;}}
      delete window.__contextPixels;return{state:q.getState(),clock:q.clockAudit?.()??null,width:canvas.width,height:canvas.height,surfaces:q.surfaceAudit(),drawingState:__contextDrawingState(ctx),canvasPng:canvas.toDataURL('image/png'),changedPixels,maxDifference,changedBounds:changedPixels?{left,top,right,bottom}:null,changedRowsIn50PixelBands:bands};
    });
    fs.writeFileSync(path.join(output,`${label}-canvas-after.png`),Buffer.from(after.canvasPng.split(',')[1],'base64'));delete after.canvasPng;
    await page.screenshot({path:path.join(output,`${label}-after.webp`),type:'webp',quality:88});
    const checks={restorationRequested:lost.prevented,combatPausedDuringLoss:lost.state==='paused',drawingScaleRestored:JSON.stringify(before.matrix)===JSON.stringify(restored),
      identicalCanvasPixels:after.changedPixels===0,
      frozenClocksPreserved:Boolean(before.clock&&after.clock&&before.clock.qaFrozen&&after.clock.qaFrozen&&before.clock.ambientTime===after.clock.ambientTime&&before.clock.simulationTime===after.clock.simulationTime),
      canvasDimensionsPreserved:before.width===after.width&&before.height===after.height,
      encounterPreserved:before.state.state===after.state.state&&before.state.wave===after.state.wave&&before.state.waveTime===after.state.waveTime&&before.state.troops===after.state.troops&&before.state.playerX===after.state.playerX&&before.state.targetX===after.state.targetX&&before.state.compact===after.state.compact};
    // Compact evidence retains exact relevant state rather than repeated arrays.
    const stateView=s=>({state:s.state,wave:s.wave,waveTime:s.waveTime,troops:s.troops,playerX:s.playerX,targetX:s.targetX,compact:s.compact,renderScale:s.renderScale});
    report.cases.push({viewport,before:{...before,state:stateView(before.state)},lost,restored,after:{...after,state:stateView(after.state)},checks,pass:Object.values(checks).every(Boolean)});save();await context.close();
  }
  report.complete=true;report.pass=report.cases.every(c=>c.pass)&&!report.errors.length&&!report.failedRequests.length;
}catch(error){report.errors.push(error.stack||error.message);}finally{save();await browser?.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(archive,{recursive:true,force:true});}
console.log(JSON.stringify({output,revision,complete:report.complete,pass:report.pass,checks:report.cases.map(c=>({viewport:c.viewport,checks:c.checks,changedPixels:c.after.changedPixels})),errors:report.errors},null,2));if(!report.pass)process.exitCode=1;
