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
  const child=spawnSync('flock',['/workspace/scratch/d24462a695cd/browser-validation.lock',process.execPath,fileURLToPath(import.meta.url),...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  process.exit(child.status??1);
}
const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODE=process.env.BLASTLINE_VEHICLE_MODE||'captures';
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,maxBuffer:64*1024*1024});
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const before=git('rev-parse',process.env.BLASTLINE_VEHICLE_BASELINE||'0ec66f4d68e04e055b7d8edbf8572c6ada61fef0').toString().trim();
const after=git('rev-parse',process.env.BLASTLINE_VEHICLE_REVISION||'HEAD').toString().trim();
const current=captureRuntimeSnapshot(ROOT);
function archive(revision) {
  const files=new Map(),manifest={};
  for(const record of git('ls-tree','-rz',revision,'--','index.html','styles.css','src','assets').toString().split('\0').filter(Boolean)) {
    const split=record.indexOf('\t'),name=record.slice(split+1),[,type,sha]=record.slice(0,split).split(' ');
    if(type!=='blob')throw Error('Unexpected runtime object '+record);
    const bytes=current.manifest[name]?.gitBlobSha1===sha?current.read(name):git('show',revision+':'+name);
    if(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==sha)throw Error('Snapshot mismatch '+name);
    files.set(name,bytes);manifest[name]={bytes:bytes.length,gitBlobSha1:sha,sha256:hash(bytes)};
  }
  return{files,manifest,sha256:hash(JSON.stringify(manifest))};
}
const variants={before:archive(before),after:archive(after)};
const output=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07','vehicle-art-'+MODE+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+after.slice(0,12));
fs.mkdirSync(output,{recursive:true});
const report={before,after,mode:MODE,toolSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),
  scope:'Exact archived runtimes; labelled vehicle fixtures use actual collision/update/render functions. Native approach samples are genuine browser frames with state/screenshot timing bounds. Frozen ABBA cost runs untraced cadence first, then a separate instrumented attribution pass; neither is natural-play or release pacing acceptance.',
  snapshots:Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,{sha256:v.sha256,files:v.manifest}])),complete:false,captures:[],checks:[],trials:[],errors:[],failedRequests:[]};
const save=()=>fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report)+'\n');save();
const check=(name,pass,data={})=>report.checks.push({name,pass,...data});
const server=http.createServer((req,res)=>{
  const pieces=decodeURIComponent(new URL(req.url,'http://local').pathname).replace(/^\/+/,'').split('/');
  const variant=pieces.shift(),name=pieces.join('/')||'index.html',bytes=variants[variant]?.files.get(name);
  res.writeHead(bytes?200:404,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes||'Absent from immutable runtime');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
report.browser=browser.version();
async function newPage(variant,viewport,observe=false) {
  const context=await browser.newContext({viewport,deviceScaleFactor:1});
  if(observe) await context.addInitScript(()=>{
    const meta=new WeakMap(),sourceIds=new WeakMap(),probe={active:false,calls:[],sources:[]};globalThis.__vehicleRenderProbe=probe;
    probe.alphaAt=(call,x,y)=>{
      const image=probe.sources[call.sourceId],canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const g=canvas.getContext('2d');g.drawImage(image,0,0);const pixels=g.getImageData(0,0,canvas.width,canvas.height).data;
      const [dx,dy,dw,dh]=call.args;
      const sample=(sx,sy)=>{const ix=Math.floor((sx-dx)/dw*canvas.width),iy=Math.floor((sy-dy)/dh*canvas.height);return ix<0||iy<0||ix>=canvas.width||iy>=canvas.height?0:pixels[(iy*canvas.width+ix)*4+3];};
      return{centre:sample(x,y),coreMaximum:Math.max(sample(x,y),sample(x-.45,y),sample(x+.45,y),sample(x,y-.45),sample(x,y+.45)),coreRadiusPixels:.45};
    };
    const original=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      let tag=meta.get(image);
      if(!tag&&image.src){const match=image.src.match(/enemy-(technical|transport)-v1\.webp/);if(match){tag={type:match[1]};meta.set(image,tag);}}
      if(tag&&this.canvas.id!=='game')meta.set(this.canvas,tag);
      if(tag&&probe.active&&this.canvas.id==='game'){
        if(!sourceIds.has(image)){sourceIds.set(image,probe.sources.length);probe.sources.push(image);}
        probe.calls.push({type:tag.type,sourceId:sourceIds.get(image),width:image.width,height:image.height,args,alpha:this.globalAlpha});
      }
      return original.call(this,image,...args);
    };
    if(typeof createImageBitmap==='function'){const originalBitmap=createImageBitmap.bind(window);window.createImageBitmap=async(...args)=>{const image=await originalBitmap(...args);const tag=meta.get(args[0]);if(tag)meta.set(image,tag);return image;};}
  });
  const page=await context.newPage();
  if(MODE==='cost')await installFrameProbe(page);
  page.on('pageerror',error=>report.errors.push({variant,viewport,error:error.stack||error.message}));
  page.on('console',message=>{if(message.type()==='error')report.errors.push({variant,viewport,kind:'console',error:message.text()});});
  page.on('requestfailed',request=>report.failedRequests.push({variant,viewport,url:request.url(),error:request.failure()?.errorText}));
  page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('/favicon.ico'))report.failedRequests.push({variant,viewport,kind:'http',url:response.url(),status:response.status()});});
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+variant+'/?qa=1');
  await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
  await page.evaluate(()=>__blastlineTest.freeze(true));
  return{context,page};
}
async function capture(page,variant,viewport,label,data={}) {
  const observation=await page.evaluate(()=>{
    const p=globalThis.__vehicleRenderProbe;
    if(p){p.calls=[];p.active=true;}__blastlineTest.drawAtInterpolation(1);if(p)p.active=false;
    return{audit:__blastlineTest.projectileAudit(),state:__blastlineTest.getState(),draws:p?.calls||[],
      observedAt:{epochMs:Date.now(),performanceMs:performance.now(),timelineMs:document.timeline.currentTime,simulationSeconds:__blastlineTest.ambient()}};
  });
  const file=viewport.width+'x'+viewport.height+'-'+variant+'-'+label+'.webp';
  const requestedAtUtc=new Date().toISOString();
  await page.screenshot({path:path.join(output,file),type:'webp',quality:95});
  const completedAtUtc=new Date().toISOString(),browserAfter=await page.evaluate(()=>({epochMs:Date.now(),performanceMs:performance.now(),timelineMs:document.timeline.currentTime,simulationSeconds:__blastlineTest.ambient()}));
  report.captures.push({variant,viewport,label,file,...observation,...data,screenshot:{requestedAtUtc,completedAtUtc,browserAfter,
    scope:'The state observation precedes the screenshot request. Native rAF may advance during capture; these clocks bound that interval rather than claiming an exact state/pixel timestamp match.'}});save();return observation;
}
try {
  if(MODE==='captures') {
    for(const viewport of [{width:390,height:844},{width:1365,height:768},{width:320,height:568},{width:844,height:390}])for(const variant of ['before','after']) {
      const {context,page}=await newPage(variant,viewport,true);
      await page.evaluate(()=>__blastlineTest.combatFixture({enemies:[
        {type:'technical',x:-.32,y:.76,hp:50,maxHp:50,bob:0},
        {type:'transport',x:.32,y:.76,hp:70,maxHp:70,bob:0},
        {type:'grunt',x:-.56,y:.63,hp:10,maxHp:10,bob:0},
        {type:'heavy',x:.5,y:.62,hp:20,maxHp:20,bob:0}]}));
      const pristine=await capture(page,variant,viewport,'pristine');
      if(variant==='after')check(viewport.width+':both-production-sprites',['technical','transport'].every(type=>pristine.draws.some(row=>row.type===type)),{draws:pristine.draws});
      await page.evaluate(()=>__blastlineTest.combatFixture({enemies:[
        {type:'technical',x:-.32,y:.76,hp:2,maxHp:20,bob:0,showBar:true},
        {type:'transport',x:.32,y:.76,hp:4,maxHp:30,bob:1,showBar:true}]}));
      await capture(page,variant,viewport,'damaged');
      for(const type of ['technical','transport']) {
        const result=await page.evaluate(type=>{
          const q=__blastlineTest;q.combatFixture({enemies:[{type,x:0,y:.78,hp:100,maxHp:100,bob:0,charmed:true,charmedUntil:99,charmedShot:0},
            {type:'grunt',x:0,y:.35,hp:1000,maxHp:1000}]});q.advance(1/60);
          const a=q.projectileAudit(),enemy=a.enemies.find(e=>e.type===type),shot=a.bullets.find(b=>b.kind==='ally');
          return{enemy,shot,aligned:Boolean(shot&&Math.hypot(shot.originX-enemy.muzzle.x,shot.originY-enemy.muzzle.y)<1e-10&&shot.vy<0)};
        },type);
        check(variant+':'+viewport.width+':'+type+':converted-muzzle',result.aligned,result);
        await capture(page,variant,viewport,'converted-'+type);
      }
      const hostile=await page.evaluate(()=>{
        const q=__blastlineTest;q.combatFixture({enemies:[{type:'technical',x:0,y:.76,hp:100,maxHp:100,bob:0}]});
        q.warnLane(1,'demolition',.001,0);q.advance(1/60);const a=q.projectileAudit(),enemy=a.enemies[0],shot=a.hostile.find(b=>b.kind==='hazard');
        return{enemy,shot,aligned:Boolean(shot&&Math.hypot(shot.originX-enemy.muzzle.x,shot.originY-enemy.muzzle.y)<1e-10)};
      });
      check(variant+':'+viewport.width+':hostile-muzzle',hostile.aligned,hostile);
      await capture(page,variant,viewport,'technical-shot');
      const edges=await page.evaluate(async()=>{
        const {createProjection}=await import('./src/projection.mjs'),{unprojectGround}=await import('./src/projectiles.mjs');
        const q=__blastlineTest,projection=createProjection(innerWidth,innerHeight),rows=[];
        for(const type of ['technical','transport'])for(const side of [-1,1])for(const miss of [false,true]) {
          const enemies=[{type,x:0,y:.74,hp:100,maxHp:100,bob:0}],initial=q.combatFixture({enemies}).enemies[0],shape=initial.shape;
          const sx=shape.x+side*(shape.radiusX+(miss?1.1:-.6));
          const start=unprojectGround(projection,sx,shape.y+3),end=unprojectGround(projection,sx,shape.y-3);
          q.combatFixture({enemies,bullets:[{x:start.x,y:start.y,vx:(end.x-start.x)*60,vy:(end.y-start.y)*60,radius:0,power:5}]});
          const probe=globalThis.__vehicleRenderProbe;probe.calls=[];probe.active=true;q.drawAtInterpolation(1);probe.active=false;
          const art=probe.calls.find(call=>call.type===type&&call.args.length===4),pixel=art?probe.alphaAt(art,sx,shape.y):null;
          q.advance(1/60);const actual=q.projectileAudit().enemies[0];rows.push({type,side,miss,hp:actual.hp,shape,screenX:sx,pixel,pass:miss?actual.hp===100:actual.hp<100});
        }
        return rows;
      });
      check(variant+':'+viewport.width+':edge-hits-and-near-misses',edges.every(row=>row.pass),{rows:edges});
      if(variant==='after')check(variant+':'+viewport.width+':edge-hits-touch-visible-vehicle',edges.filter(row=>!row.miss).every(row=>row.pixel&&row.pixel.coreMaximum>=32),{rows:edges.filter(row=>!row.miss),scope:'Actual selected LOD alpha at the centre and cardinal edges of the existing .45px collision core. A transparent damaging edge fails; no collider or threshold is changed by the fixture.'});
      if(viewport.width===390||viewport.width===1365) {
        for(const type of ['technical','transport']) {
          await page.evaluate(async type=>{
            const q=__blastlineTest,{createProjection}=await import('./src/projection.mjs'),{unprojectGround}=await import('./src/projectiles.mjs');
            const enemies=[{type,x:0,y:.77,hp:2,maxHp:20,bob:0}],enemy=q.combatFixture({enemies}).enemies[0];
            const at=unprojectGround(createProjection(innerWidth,innerHeight),enemy.shape.x,enemy.shape.y);
            q.combatFixture({enemies,bullets:[{x:at.x,y:at.y,vx:0,vy:-1,power:5}]});
          },type);
          for(const [index,seconds] of [0,1/60,.07,.08,.12].entries()) {
            if(seconds)await page.evaluate(seconds=>__blastlineTest.advance(seconds),seconds);
            await capture(page,variant,viewport,type+'-death-'+index);
          }
        }
      }
      await context.close();
    }
    // Native movement is separate from the exact-step visual fixtures above.
    for(const variant of ['before','after']) {
      const viewport={width:390,height:844},{context,page}=await newPage(variant,viewport,true);
      await page.evaluate(()=>{
        const q=__blastlineTest;q.combatFixture({enemies:[{type:'technical',x:-.28,y:.45,hp:100,maxHp:100,speed:.065,bob:0},
          {type:'transport',x:.28,y:.45,hp:100,maxHp:100,speed:.05,bob:.5}]});q.freeze(false);
      });
      const samples=[];
      for(let index=0;index<9;index++){await page.waitForTimeout(220);samples.push(await capture(page,variant,viewport,'native-approach-'+index));}
      await page.evaluate(()=>__blastlineTest.freeze(true));
      check(variant+':native-approach-moves-both-vehicles',['technical','transport'].every(type=>samples.at(-1).audit.enemies.find(e=>e.type===type).y>samples[0].audit.enemies.find(e=>e.type===type).y),{first:samples[0].audit.enemies,last:samples.at(-1).audit.enemies});
      await context.close();
    }
  } else if(MODE==='cost') {
    for(const instrumentation of ['untraced','traced'])for(const [index,variant] of ['before','after','after','before'].entries()) {
      const {context,page}=await newPage(variant,{width:1365,height:768});
      const initial=await page.evaluate(()=>{
        const enemies=Array.from({length:40},(_,i)=>({type:i%2?'technical':'transport',x:(i%5-2)*.23,y:.35+Math.floor(i/5)*.057,hp:100,maxHp:100,bob:i*.2}));
        const q=__blastlineTest;q.combatFixture({enemies,player:{troops:60,formationDensity:4}});return q.getState();
      });
      const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await page.waitForTimeout(400);
      if(instrumentation==='traced')await cdp.send('Tracing.start',{categories:'-*,devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,toplevel,v8',transferMode:'ReturnAsStream',streamFormat:'json',streamCompression:'gzip'});
      const frames=await measureFrames(page,3500),trial={index,variant,instrumentation,initial,frames};
      if(instrumentation==='traced') {
        const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');
        const {stream}=await done,chunks=[];
        while(true){const chunk=await cdp.send('IO.read',{handle:stream});chunks.push(Buffer.from(chunk.data,chunk.base64Encoded?'base64':'utf8'));if(chunk.eof)break;}
        await cdp.send('IO.close',{handle:stream});const trace=Buffer.concat(chunks),file=index+'-'+variant+'-trace.json.gz';fs.writeFileSync(path.join(output,file),trace);
        const analysis=analyzeTrace(JSON.parse(zlib.gunzipSync(trace).toString()));
        Object.assign(trial,{traceFile:file,traceSha256:hash(trace),timings:analysis.timings.filter(row=>/RasterTask|FinalizeFrame|Snapshot|FireAnimationFrame/.test(row.event))});
      }
      report.trials.push(trial);save();
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await context.close();
    }
  } else throw Error('Unknown mode '+MODE);
  report.complete=true;
} finally {
  report.pass=report.complete&&!report.errors.length&&!report.failedRequests.length&&report.checks.every(row=>row.pass);save();
  await browser.close();await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify({output,complete:report.complete,pass:report.pass,captures:report.captures.length,trials:report.trials.length,failed:report.checks.filter(row=>!row.pass),errors:report.errors,failedRequests:report.failedRequests}));
}
if(!report.pass)process.exitCode=1;
