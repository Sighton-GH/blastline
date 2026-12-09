import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureRuntimeSnapshot,snapshotMatchesGitTree} from './validation-snapshot.mjs';
import {installFrameProbe,measureFrames} from './browser-metrics.mjs';
import {analyzeTrace} from './cpu-profile-analysis.mjs';

const toolRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.resolve(process.env.BLASTLINE_PROFILE_ROOT||toolRoot);
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const snapshot=captureRuntimeSnapshot(root);
const original=snapshot.read('src/game.js').toString();
const contextLine="canvas.getContext('2d', { alpha: true, desynchronized: true })";
if(!original.includes(contextLine))throw new Error('Expected production context options are absent');
const variants={
  'desync-true':original,
  'desync-false':original.replace(contextLine,"canvas.getContext('2d', { alpha: true, desynchronized: false })"),
  'desync-default':original.replace(contextLine,"canvas.getContext('2d', { alpha: true })"),
};
const out=path.join(root,'docs/visual-audit/recovery-2026-12-07',`canvas-desync-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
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
const report={startedAt:new Date().toISOString(),revision,browser:browser.version(),scope:'Source-frozen desynchronized-context experiment. Four seven-second live 4x true/false/default/true trials, separate three-second true/false traces, then time-frozen pixel-only fixtures. Not full stress/soak acceptance.',
  runtimeMatchesRevision:snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r',revision],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024})),
  snapshot:snapshot.manifest,sourceHashes:Object.fromEntries(Object.entries(variants).map(([key,value])=>[key,crypto.createHash('sha256').update(value).digest('hex')])),trials:[],pixels:[],errors:[]};
const ready=page=>page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
try {
  const browserCdp=await browser.newBrowserCDPSession();
  report.systemInfo=await browserCdp.send('SystemInfo.getInfo');
  report.relevantTraceCategories=(await browserCdp.send('Tracing.getCategories')).categories.filter(name=>/canvas|skia|gpu|graphics|paint|devtools.timeline/i.test(name));
  for(const [trialIndex,variant] of ['desync-true','desync-false','desync-default','desync-true'].entries()){
    const timestamps={startedAt:new Date().toISOString()};
    const context=await browser.newContext({viewport:{width:1365,height:768},deviceScaleFactor:1});const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push(`${variant}: ${error.message}`));await installFrameProbe(page);
    await page.goto(`${base}/${variant}/?qa=1`);await ready(page);await page.locator('#playBtn').click();
    await page.evaluate(()=>__blastlineTest.stressScene());const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await page.waitForTimeout(800);timestamps.cadenceStartedAt=new Date().toISOString();const frames=await measureFrames(page,7000);timestamps.cadenceEndedAt=new Date().toISOString();
    const attributes=await page.locator('#game').evaluate(canvas=>canvas.getContext('2d').getContextAttributes());
    const observations=await page.evaluate(()=>({state:__blastlineTest.getState(),stageTransform:document.querySelector('#stage').style.transform,audio:__blastlineTest.audioAudit?.()}));
    let traceHighlights=null;
    if(trialIndex<2){
      timestamps.traceStartedAt=new Date().toISOString();
      await cdp.send('Tracing.start',{categories:'-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8',transferMode:'ReturnAsStream',streamFormat:'json',streamCompression:'gzip'});
      await page.waitForTimeout(3000);
      const completed=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const {stream}=await completed;const chunks=[];
      while(true){const chunk=await cdp.send('IO.read',{handle:stream});chunks.push(Buffer.from(chunk.data,chunk.base64Encoded?'base64':'utf8'));if(chunk.eof)break;}
      await cdp.send('IO.close',{handle:stream});const bytes=Buffer.concat(chunks);fs.writeFileSync(path.join(out,`${trialIndex}-${variant}-trace.json.gz`),bytes);
      const analysis=analyzeTrace(JSON.parse(zlib.gunzipSync(bytes).toString()));fs.writeFileSync(path.join(out,`${trialIndex}-${variant}-trace-analysis.json`),JSON.stringify(analysis,null,2));
      traceHighlights=analysis.timings.filter(row=>/FinalizeFrame|Snapshot|FireAnimationFrame|RasterTask/.test(row.event));
      timestamps.traceEndedAt=new Date().toISOString();
    }
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    await page.screenshot({path:path.join(out,`${trialIndex}-${variant}-live-stress.png`)});
    report.trials.push({trialIndex,variant,timestamps,frames,contextAttributes:attributes,observations,traceHighlights});
    await context.close();
    fs.writeFileSync(path.join(out,'measurements.partial.json'),JSON.stringify({...report,incomplete:true},null,2));
  }
  const comparePage=await browser.newPage();
  for(const [name,viewport,mode,dpr] of [
    ['portrait-horde',{width:390,height:844},'horde',1],['landscape-dense',{width:1365,height:768},'dense',1],
    ['portrait-boss-entrance',{width:390,height:844},'boss-entrance',1],['compact-boss-entrance',{width:568,height:320},'boss-entrance',1],
    ['portrait-free-reward',{width:390,height:844},'boss-reward',1],['fractional-dpr',{width:1365,height:768},'horde',1.5],
  ]) {
    const buffers={};
    for(const variant of ['desync-true','desync-false','desync-default']){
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
    for(const variant of ['desync-false','desync-default']){
    const comparison=await comparePage.evaluate(async images=>{
      const read=async url=>{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const context=canvas.getContext('2d');context.drawImage(image,0,0);return context.getImageData(0,0,canvas.width,canvas.height).data;};
      let changedPixels=0,maxChannelDifference=0;const a=await read(images.before),b=await read(images.after);
      if(a.length!==b.length)throw new Error('Pixel dimensions differ');
      for(let offset=0;offset<a.length;offset+=4){let changed=false;for(let c=0;c<4;c++){const delta=Math.abs(a[offset+c]-b[offset+c]);if(delta)changed=true;maxChannelDifference=Math.max(maxChannelDifference,delta);}if(changed)changedPixels++;}
      return {changedPixels,totalPixels:a.length/4,maxChannelDifference};
    },{before:buffers['desync-true'],after:buffers[variant]});
    report.pixels.push({name,variant,...comparison});
    }
  }
  await comparePage.close();
}catch(error){report.errors.push(error.stack||error.message);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(report,null,2));}
console.log(JSON.stringify({out,errors:report.errors,trials:report.trials.map(({variant,frames,contextAttributes})=>({variant,contextAttributes,p95:frames.rendered.p95,over50:frames.rendered.over50,ratio:frames.renderedPerRaf})),pixels:report.pixels},null,2));
if(report.errors.length)process.exitCode=1;
