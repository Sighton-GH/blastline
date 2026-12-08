import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {captureRuntimeSnapshot} from './validation-snapshot.mjs';
import {installFrameProbe,measureFrames} from './browser-metrics.mjs';
import {analyzeTrace} from './cpu-profile-analysis.mjs';

if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1') {
  const result=spawnSync('flock',['/workspace/scratch/d24462a695cd/browser-validation.lock',process.execPath,fileURLToPath(import.meta.url),...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  process.exit(result.status??1);
}
const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=process.env.BLASTLINE_CONTACT_MODE||'captures';
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,maxBuffer:32*1024*1024});
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const before=git('rev-parse',process.env.BLASTLINE_CONTACT_BASELINE||'def4716').toString().trim();
const after=git('rev-parse',process.env.BLASTLINE_CONTACT_REVISION||'HEAD').toString().trim();
const current=captureRuntimeSnapshot(ROOT);
function archive(revision) {
  const files=new Map(),manifest={};
  for(const record of git('ls-tree','-rz',revision,'--','index.html','styles.css','src','assets').toString().split('\0').filter(Boolean)) {
    const split=record.indexOf('\t'),name=record.slice(split+1),[,type,sha]=record.slice(0,split).split(' ');
    if(type!=='blob')throw new Error(`Unexpected runtime object ${record}`);
    const bytes=current.manifest[name]?.gitBlobSha1===sha?current.read(name):git('show',`${revision}:${name}`);
    if(crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')!==sha)throw new Error(`Snapshot mismatch ${name}`);
    files.set(name,bytes);manifest[name]={bytes:bytes.length,gitBlobSha1:sha,sha256:digest(bytes)};
  }
  return{files,manifest,sha256:digest(JSON.stringify(manifest))};
}
const variants={before:archive(before),after:archive(after)};
const output=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`contact-lighting-${mode}-${new Date().toISOString().replace(/[:.]/g,'-')}-${after.slice(0,12)}`);
fs.mkdirSync(output,{recursive:true});
const report={before,after,mode,toolSha256:digest(fs.readFileSync(fileURLToPath(import.meta.url))),
  scope:'Exact archived production runtimes. Captures use labelled frozen fixtures and read-only Canvas observers. Cost runs retain every render layer, freeze simulation only, and measure native draw cadence plus raster traces; these diagnostic costs are not release performance acceptance.',
  snapshots:Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,{sha256:v.sha256,files:v.manifest}])),complete:false,captures:[],trials:[],checks:[],errors:[],failedRequests:[]};
const save=()=>fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report)+'\n');save();
const server=http.createServer((req,res)=>{
  const pieces=decodeURIComponent(new URL(req.url,'http://local').pathname).replace(/^\/+/, '').split('/');
  const variant=pieces.shift(),name=pieces.join('/')||'index.html',bytes=variants[variant]?.files.get(name);
  res.writeHead(bytes?200:404,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes||'Absent from immutable runtime');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});report.browser=await browser.version();
const url=(variant,fixture='horde')=>`http://127.0.0.1:${server.address().port}/${variant}/?capture=${fixture}`;
function observeErrors(page,details){page.on('pageerror',error=>report.errors.push({...details,error:error.stack||error.message}));page.on('requestfailed',request=>report.failedRequests.push({...details,url:request.url(),error:request.failure()?.errorText}));}
try {
  if(mode==='captures') {
    for(const viewport of [{width:390,height:844},{width:1365,height:768},{width:320,height:568},{width:844,height:390}]) {
      for(const variant of ['before','after']) {
        const context=await browser.newContext({viewport,deviceScaleFactor:1});
        await context.addInitScript(()=>{
          const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>raf(()=>callback(1000));
          const sources=new WeakMap(),lastImages=new WeakMap(),probe={active:false,calls:[]};globalThis.__contactProbe=probe;
          const drawImage=CanvasRenderingContext2D.prototype.drawImage;
          CanvasRenderingContext2D.prototype.drawImage=function(...args){
            const meta=sources.get(args[0]);
            if(probe.active&&this.canvas.id==='game'&&meta) {
              const normalized=args.length===5?[args[0],0,0,args[0].width,args[0].height,...args.slice(1)]:args;
              const [image,sx,sy,sw,sh,dx,dy,dw,dh]=normalized,scale=dh/sh;
              probe.calls.push({sourceWidth:image.width,sourceHeight:image.height,args:normalized.slice(1),drawArguments:args.length,groundX:dx+(meta.anchorX-sx)*scale,groundY:dy+meta.anchorY*scale});
            }
            if(meta&&this.canvas.id!=='game'&&args.length===9)sources.set(this.canvas,{anchorX:meta.anchorX-args[1],anchorY:meta.anchorY-args[2]});
            if(this.canvas.id!=='game')lastImages.set(this.canvas,{width:args[0].width,height:args[0].height});
            return drawImage.apply(this,args);
          };
          const fillRect=CanvasRenderingContext2D.prototype.fillRect;
          CanvasRenderingContext2D.prototype.fillRect=function(...args){
            if(typeof this.fillStyle==='string'&&this.fillStyle.replaceAll(' ','')==='rgba(7,20,26,0.22)') {
              const image=lastImages.get(this.canvas);if(image){const pad=Math.ceil(image.height*.07);sources.set(this.canvas,{anchorX:pad+image.width/2,anchorY:pad});}
            }
            return fillRect.apply(this,args);
          };
          if(typeof createImageBitmap==='function'){const original=createImageBitmap.bind(window);window.createImageBitmap=async(...args)=>{const image=await original(...args);const meta=sources.get(args[0]);if(meta)sources.set(image,meta);return image;};}
        });
        for(const fixture of ['horde','dense','boss-phase-3']) {
          const page=await context.newPage();observeErrors(page,{variant,viewport,fixture});await page.goto(url(variant,fixture));
          await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
          const actual=await page.evaluate(async()=>{
            const q=__blastlineTest,{enemyHull}=await import('./src/enemy-hit-geometry.mjs'),{createProjection,roadHalfWidthAtRow}=await import('./src/projection.mjs');
            const capture=()=>{__contactProbe.calls=[];__contactProbe.active=true;q.drawAtInterpolation(1);__contactProbe.active=false;return __contactProbe.calls;};
            const state=q.getState(),audit=q.projectileAudit(),projection=createProjection(innerWidth,innerHeight);
            const expectedInfantry=audit.enemies.filter(e=>!e.dead&&!['transport','technical'].includes(e.type)&&e.shape?.visible&&e.shape.radiusY/enemyHull(e.type).radiusY>23).length;
            const ground=capture();q.setBuild({_visualLean:-.1});const left=capture();q.setBuild({_visualLean:.1});const right=capture();q.setBuild({_visualLean:0});capture();
            const roadClear=ground.every(call=>{const half=roadHalfWidthAtRow(projection,call.groundY),dx=call.args[4],dw=call.args[6];return dx>=projection.centerX-half-1e-6&&dx+dw<=projection.centerX+half+1e-6;});
            return{state,actors:audit.enemies.map(e=>({id:e.id,type:e.type,x:e.x,y:e.y,hp:e.hp,dead:e.dead,damageEligible:e.damageEligible})),boss:audit.boss,
              expectedShadows:state.visibleSquad+expectedInfantry+(audit.boss?1:0),ground,roadClear,leanInvariant:JSON.stringify(ground)===JSON.stringify(left)&&JSON.stringify(ground)===JSON.stringify(right),surfaces:q.surfaceAudit()};
          });
          const file=`${viewport.width}x${viewport.height}-${variant}-${fixture}.webp`;await page.screenshot({path:path.join(output,file),type:'webp',quality:95});
          report.captures.push({variant,viewport,fixture,file,...actual});
          if(variant==='after')report.checks.push({name:`${viewport.width}:${fixture}:one-shadow-per-eligible-actor`,pass:actual.ground.length===actual.expectedShadows,actual:actual.ground.length,expected:actual.expectedShadows},
            {name:`${viewport.width}:${fixture}:ground-anchored-during-lean`,pass:actual.leanInvariant},{name:`${viewport.width}:${fixture}:cast-stays-on-road`,pass:actual.roadClear});
          save();await page.close();
        }
        await context.close();
      }
    }
    for(const afterCapture of report.captures.filter(c=>c.variant==='after')) {
      const beforeCapture=report.captures.find(c=>c.variant==='before'&&c.viewport.width===afterCapture.viewport.width&&c.fixture===afterCapture.fixture);
      report.checks.push({name:`${afterCapture.viewport.width}:${afterCapture.fixture}:actor-geometry-unchanged`,pass:JSON.stringify(beforeCapture.actors)===JSON.stringify(afterCapture.actors)&&JSON.stringify(beforeCapture.boss)===JSON.stringify(afterCapture.boss)});
    }
  } else if(mode==='cost') {
    for(const [index,variant] of ['before','after','after','before'].entries()) {
      const context=await browser.newContext({viewport:{width:1365,height:768},deviceScaleFactor:1}),page=await context.newPage();observeErrors(page,{index,variant});await installFrameProbe(page);
      await page.goto(url(variant));await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
      const initial=await page.evaluate(()=>{const q=__blastlineTest;q.stressScene();q.freeze(true);q.advance(12);return q.getState();});
      const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await page.waitForTimeout(400);
      await cdp.send('Tracing.start',{categories:'-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8',transferMode:'ReturnAsStream',streamFormat:'json',streamCompression:'gzip'});
      const frames=await measureFrames(page,3500),done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');
      const {stream}=await done,chunks=[];
      while(true){const chunk=await cdp.send('IO.read',{handle:stream});chunks.push(Buffer.from(chunk.data,chunk.base64Encoded?'base64':'utf8'));if(chunk.eof)break;}
      await cdp.send('IO.close',{handle:stream});const trace=Buffer.concat(chunks),file=`${index}-${variant}-trace.json.gz`;fs.writeFileSync(path.join(output,file),trace);
      const analysis=analyzeTrace(JSON.parse(zlib.gunzipSync(trace).toString()));
      report.trials.push({index,variant,initial,frames,traceFile:file,traceSha256:digest(trace),timings:analysis.timings.filter(row=>/RasterTask|FinalizeFrame|Snapshot|FireAnimationFrame/.test(row.event))});save();
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await context.close();
    }
  } else throw new Error(`Unknown mode ${mode}`);
  report.complete=true;
} finally {
  report.pass=report.complete&&!report.errors.length&&!report.failedRequests.length&&report.checks.every(c=>c.pass);save();await browser.close();await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify({output,complete:report.complete,pass:report.pass,captures:report.captures.length,trials:report.trials.length,failed:report.checks.filter(c=>!c.pass),errors:report.errors,failedRequests:report.failedRequests}));
}
if(!report.pass)process.exitCode=1;
