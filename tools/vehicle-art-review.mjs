import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {captureRuntimeSnapshot} from './validation-snapshot.mjs';
import {installFrameProbe,measureFrames,frameGatePassed} from './browser-metrics.mjs';
import {analyzeTrace,analyzeCpuProfile} from './cpu-profile-analysis.mjs';
import {installVehiclePixelProbe,snapshotVehicleAlpha} from './vehicle-pixel-probe.mjs';

if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1') {
  const lock=process.env.BLASTLINE_BROWSER_LOCK||path.join(os.tmpdir(),'blastline-browser.lock');
  const child=spawnSync('flock',[lock,process.execPath,fileURLToPath(import.meta.url),...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  process.exit(child.status??1);
}
const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODE=process.env.BLASTLINE_VEHICLE_MODE||'captures';
if(MODE==='native-cost'&&!process.env.BLASTLINE_VEHICLE_BASELINE)throw Error('Native vehicle cost requires an explicit same-runtime box-collider reference revision');
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,maxBuffer:64*1024*1024});
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const before=git('rev-parse',process.env.BLASTLINE_VEHICLE_BASELINE||(MODE==='surface'?'a543a8423ffe0f41993823ca716530f4a6bbcaf1':'0ec66f4d68e04e055b7d8edbf8572c6ada61fef0')).toString().trim();
const after=git('rev-parse',process.env.BLASTLINE_VEHICLE_REVISION||'HEAD').toString().trim();
const current=captureRuntimeSnapshot(ROOT);
function archive(revision) {
  const files=new Map(),manifest={};
  for(const record of git('ls-tree','-rz',revision,'--','index.html','styles.css','src','assets').toString().split('\0').filter(Boolean)) {
    const split=record.indexOf('\t'),name=record.slice(split+1),[,type,sha]=record.slice(0,split).split(' ');
    if(name.startsWith('assets/source/'))continue;
    if(type!=='blob')throw Error('Unexpected runtime object '+record);
    const bytes=current.manifest[name]?.gitBlobSha1===sha?current.read(name):git('show',revision+':'+name);
    if(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==sha)throw Error('Snapshot mismatch '+name);
    files.set(name,bytes);manifest[name]={bytes:bytes.length,gitBlobSha1:sha,sha256:hash(bytes)};
  }
  return{files,manifest,sha256:hash(JSON.stringify(manifest))};
}
const variants={before:archive(before),after:archive(after)};
if(MODE==='native-cost') {
  const names=new Set([...variants.before.files.keys(),...variants.after.files.keys()]);
  const changed=[...names].filter(name=>variants.before.manifest[name]?.gitBlobSha1!==variants.after.manifest[name]?.gitBlobSha1);
  if(changed.length!==1||changed[0]!=='src/enemy-hit-geometry.mjs')throw Error('Native collider comparison must differ only in the body-geometry module');
  if(variants.before.manifest[changed[0]].gitBlobSha1!=='d8c727dc05f63e6dcb07b438410080e7907db9ef')throw Error('Reference is not the exact original a9f808d production box-geometry module');
}
const output=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07','vehicle-art-'+MODE+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+after.slice(0,12));
fs.mkdirSync(output,{recursive:true});
const report={before,after,mode:MODE,toolSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),
  toolDependencies:Object.fromEntries(['vehicle-pixel-probe.mjs','validation-snapshot.mjs','browser-metrics.mjs','cpu-profile-analysis.mjs'].map(name=>[name,hash(fs.readFileSync(new URL(name,import.meta.url)))])),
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
  if(MODE==='surface'||MODE==='alpha'||MODE==='edge-debug') await context.addInitScript(installVehiclePixelProbe);
  else if(observe) await context.addInitScript(()=>{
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
  if(MODE==='cost'||MODE==='native-cost')await installFrameProbe(page);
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
    const p=globalThis.__vehiclePixelProbe||globalThis.__vehicleRenderProbe;
    if(p){if(p.reset)p.reset();else p.calls=[];p.active=true;}__blastlineTest.drawAtInterpolation(1);if(p)p.active=false;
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
let workCompleted=false;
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
          q.advance(1/60);const actual=q.projectileAudit().enemies[0];
          const shouldHit=!miss&&(shape.kind!=='vehicle'||pixel?.coreMaximum>=32);
          rows.push({type,side,miss,hp:actual.hp,shape,screenX:sx,pixel,shouldHit,pass:shouldHit?actual.hp<100:actual.hp===100});
        }
        return rows;
      });
      check(variant+':'+viewport.width+':legacy-envelope-hit-and-miss-correction',edges.every(row=>row.pass),{rows:edges,scope:'Old maximum-envelope coordinates are retained. The new vehicle shape must miss a transparent cab point; old procedural boxes retain their original expected hit. The dedicated surface mode tests independent stationary body/LOD boundaries.'});
      if(variant==='after')check(variant+':'+viewport.width+':damaging-envelope-probes-touch-visible-vehicle',edges.filter(row=>row.hp<100).every(row=>row.pixel&&row.pixel.coreMaximum>=32),{rows:edges.filter(row=>row.hp<100),scope:'Actual selected LOD alpha at the sampled midpoint and cardinal edges of the existing .45px collision core. The separate stationary surface witness avoids inferring impact-time alpha from a sweep midpoint.'});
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
  } else if(MODE==='surface') {
    const selected=new Set(),depths=new Map();report.calibration=[];
    for(const viewport of [{width:390,height:844},{width:1365,height:768},{width:320,height:568},{width:844,height:390}])for(const variant of ['before','after']) {
      const {context,page}=await newPage(variant,viewport);
      for(const type of ['technical','transport'])for(const requestedDepth of [.26,.74,.892]) {
        const key=viewport.width+'x'+viewport.height+':'+type+':'+requestedDepth;
        const calibration=await page.evaluate(({type,requestedDepth,sharedDepth})=>{
          const q=__blastlineTest;let depth=sharedDepth??requestedDepth,attempts=0,enemy;
          do {
            enemy=q.combatFixture({enemies:[{type,x:0,y:depth,hp:100,maxHp:100,bob:Math.PI/2}]}).enemies[0];
            if(enemy.damageEligible)break;
            if(sharedDepth!==null||depth+.01>.892)throw Error('Shared vehicle fixture depth is not damage-eligible');
            depth=Number((depth+.01).toFixed(6));attempts++;
          } while(true);
          return{type,requestedDepth,actualDepth:depth,attempts,damageEligible:enemy.damageEligible,shape:enemy.shape};
        },{type,requestedDepth,sharedDepth:variant==='after'?depths.get(key):null});
        const depth=calibration.actualDepth;if(variant==='before')depths.set(key,depth);
        report.calibration.push({variant,viewport,...calibration});
        const picture=await capture(page,variant,viewport,type+'-surface-'+depth);
        const call=picture.draws.find(row=>row.type===type);
        if(!call)throw Error('Vehicle sprite was not selected by the production renderer');
        if(variant==='after')selected.add(type+':'+call.width+'x'+call.height);
        const rows=await page.evaluate(async({type,depth,call})=>{
          const {createProjection}=await import('./src/projection.mjs'),{unprojectGround}=await import('./src/projectiles.mjs');
          const q=__blastlineTest,p=__vehiclePixelProbe,projection=createProjection(innerWidth,innerHeight),rows=[];
          const enemies=[{type,x:0,y:depth,hp:100,maxHp:100,bob:Math.PI/2}],initial=q.combatFixture({enemies}).enemies[0],shape=initial.shape;
          if(!initial.damageEligible)throw Error('Vehicle surface fixture is not exposed to damage');
          const fire=(x,y,dx=0,dy=0)=>{
            const a=unprojectGround(projection,x,y),b=unprojectGround(projection,x+dx,y+dy);
            q.combatFixture({enemies,bullets:[{x:a.x,y:a.y,vx:(b.x-a.x)*60,vy:(b.y-a.y)*60,radius:0,power:5}]});
            q.advance(1/60);return q.projectileAudit().enemies[0].hp;
          };
          for(const fraction of [.1,.25,.4,.5,.6,.75,.9]) {
            const y=shape.y-shape.radiusY+shape.radiusY*2*fraction,span=p.solidSpan(call,shape.x,y);
            if(!span)throw Error('No contiguous solid vehicle body at sampled row');
            // The small original outer tire allowance remains decorative; the
            // maximum damage footprint is deliberately unchanged.
            const left=Math.max(span.left,shape.x-shape.radiusX),right=Math.min(span.right,shape.x+shape.radiusX);
            const points=[['visible-left',left+.6,true],['visible-center',shape.x,true],['visible-right',right-.6,true],
              ['outside-left',left-1.1,false],['outside-right',right+1.1,false],
              ['legacy-corner-left',shape.x-shape.radiusX*.95,null],['legacy-corner-right',shape.x+shape.radiusX*.95,null]];
            for(const [kind,x,expected] of points) {
              const solid=p.core(call,x,span.y,true),actual=p.core(call,x,span.y,false),hp=fire(x,span.y);
              rows.push({kind,fraction,x,y:span.y,expected,hp,solidCoreAlpha:solid,actualCoreAlpha:actual,
                pass:expected===null?hp===100||solid>=32:expected?hp<100:hp===100});
            }
            // Both horizontal directions cross the actual solid body rather
            // than an assumed rectangle. A diagonal and reverse vertical
            // center crossing exercise incoming sweep order separately.
            for(const direction of [-1,1]) {
              const x=direction<0?right+5:left-5,dx=direction<0?left-right-10:right-left+10;
              rows.push({kind:'horizontal',fraction,direction,hp:fire(x,span.y,dx,0),expected:true});
              rows.at(-1).pass=rows.at(-1).hp<100;
            }
          }
          for(const direction of [-1,1]) {
            const y=shape.y+direction*(shape.radiusY+5),dy=-direction*(shape.radiusY*2+10);
            const hp=fire(shape.x-8,y,16,dy);rows.push({kind:'diagonal',direction,hp,expected:true,pass:hp<100});
          }
          return rows;
        },{type,depth,call});
        const identity=variant+':'+viewport.width+':'+type+':'+depth;
        if(variant==='before') {
          const ghosts=rows.filter(row=>row.solidCoreAlpha!==undefined&&row.hp<100&&row.solidCoreAlpha<32);
          (report.baselineObservations||=[]).push({name:identity+':retained-box-observations',scope:'Baseline measurements only; observed ghost hits are retained failures, not accepted behavior.',ghostHits:ghosts.length,rows});
        } else {
          check(identity+':body-surface-hit-miss-directions',rows.every(row=>row.pass),{rows});
          check(identity+':damaging-stationary-cores-touch-visible-body',rows.filter(row=>row.solidCoreAlpha!==undefined&&row.hp<100).every(row=>row.solidCoreAlpha>=32&&row.actualCoreAlpha>=32),{rows:rows.filter(row=>row.solidCoreAlpha!==undefined&&row.hp<100)});
        }
        save();
      }
      if(variant==='after'&&viewport.width===390) {
        report.alpha=await page.evaluate(snapshotVehicleAlpha);
        const coverage=await page.evaluate(async()=>{
          const {vehicleCollisionModel,vehicleBodyContains}=await import('./src/vehicle-hit-geometry.mjs'),{vehicleArtLayout}=await import('./src/vehicle-art.mjs');
          const records=[];
          for(const [key,source] of __vehiclePixelProbe.unlit) {
            const {canvas,pixels,type}=source,model=vehicleCollisionModel(type),layout=vehicleArtLayout(type,0,0,1,canvas.width,canvas.height);
            let inside=0,transparent=0,minimumAlpha=255;const examples=[];
            for(let iy=0;iy<canvas.height;iy++)for(let ix=0;ix<canvas.width;ix++) {
              const x=layout.x+(ix+.5)/canvas.width*layout.width,y=layout.y+(iy+.5)/canvas.height*layout.height-model.centerY;
              if(!vehicleBodyContains(model,x,y))continue;
              inside++;const alpha=pixels[(iy*canvas.width+ix)*4+3];minimumAlpha=Math.min(minimumAlpha,alpha);
              if(alpha<32){transparent++;if(examples.length<12)examples.push({ix,iy,alpha,x,y:y+model.centerY});}
            }
            records.push({key,width:canvas.width,height:canvas.height,inside,transparent,minimumAlpha,examples});
          }
          return records;
        });
        check('after:all-loaded-LOD-solid-body-containment',coverage.length===6&&coverage.every(row=>row.transparent===0&&row.inside>0),{coverage,
          scope:'Exact original,150px and64px unlit assets captured during production loading. Light rim/glow excluded. A full-size technical texture is loaded but is not naturally selected before the breach at normal viewports; selected sources are reported separately.'});
      }
      await context.close();
    }
    const witnessed=report.baselineObservations.reduce((sum,row)=>sum+row.ghostHits,0);
    check('before:original-vehicle-empty-space-damage-reproduced',witnessed>0,{ghostHits:witnessed});
    check('after:three-actual-selected-LOD-heights', [64,150,433].every(height=>[...selected].some(key=>key.endsWith('x'+height))),{selected:[...selected]});
  } else if(MODE==='edge-debug') {
    report.scope='Three exact retained surface failures, with unchanged .45px core and alpha32, actual before/after state, independently reconstructed production sweep, and exact rendered unlit pixel cells at interpolation0/contact/1. Diagnostic fixtures only; no natural-play or performance claim.';
    const cases=[
      {type:'technical',viewport:{width:1365,height:768},depth:.26,x:675.9,y:92.5,expectedHit:false},
      {type:'technical',viewport:{width:1365,height:768},depth:.26,x:689.1,y:92.5,expectedHit:false},
      {type:'transport',viewport:{width:320,height:568},depth:.74,x:193.4,y:350.5,expectedHit:true},
    ];
    for(const [index,item] of cases.entries()) {
      const {context,page}=await newPage('after',item.viewport);
      await page.evaluate(async item=>{
        const {createProjection}=await import('./src/projection.mjs'),{unprojectGround}=await import('./src/projectiles.mjs');
        const a=unprojectGround(createProjection(innerWidth,innerHeight),item.x,item.y);
        __blastlineTest.combatFixture({enemies:[{type:item.type,x:0,y:item.depth,hp:100,maxHp:100,bob:Math.PI/2}],
          bullets:[{x:a.x,y:a.y,vx:0,vy:0,radius:0,power:5}]});
      },item);
      await capture(page,'after',item.viewport,'edge-'+index+'-before');
      const result=await page.evaluate(async item=>{
        const {createProjection}=await import('./src/projection.mjs'),{unprojectGround}=await import('./src/projectiles.mjs');
        const {prepareEnemyHitGeometry,prepareProjectileSweep}=await import('./src/enemy-hit-geometry.mjs');
        const {projectedEnemyHitTime}=await import('./src/combat-geometry.mjs');
        const q=__blastlineTest,p=__vehiclePixelProbe,projection=createProjection(innerWidth,innerHeight);
        const before={audit:structuredClone(q.projectileAudit()),state:structuredClone(q.getState())};
        q.advance(1/60);
        const after={audit:structuredClone(q.projectileAudit()),state:structuredClone(q.getState())};
        const a=before.audit.enemies[0],b=after.audit.enemies[0],ratio=item.type==='technical'?.2:.25;
        const nearHeight=a.shape.radiusY/ratio/a.shape.scale;
        const geometry=prepareEnemyHitGeometry(projection,{type:item.type,x:b.x,y:b.y,previousX:a.x,previousY:a.y,bob:Math.PI/2},nearHeight,after.state.waveTime,before.state.waveTime);
        const world=unprojectGround(projection,item.x,item.y),bullet={x:world.x,y:world.y,previousX:world.x,previousY:world.y,radius:0};
        const sweep=prepareProjectileSweep(projection,bullet),contact=projectedEnemyHitTime(sweep,geometry);
        const frames=[];
        for(const alpha of [0,Number.isFinite(contact)?contact:1,1]) {
          p.reset();p.active=true;q.drawAtInterpolation(alpha);p.active=false;
          const call=p.calls.find(row=>row.type===item.type);
          frames.push({alpha,call,fivePointAlpha:p.core(call,item.x,item.y,true),
            fullCoreCells:p.coreCells(call,item.x,item.y,true),unlitRegion:p.region(call,item.x,item.y,true)});
        }
        return{item,before,after,sweep,geometry:{previous:geometry.previous,current:geometry.current,previousHeight:geometry.previousHeight,currentHeight:geometry.currentHeight},
          contact:Number.isFinite(contact)?contact:null,actualHit:b.hp<a.hp,frames};
      },item);
      (report.edgeDiagnostics||=[]).push(result);
      check('retained-edge-'+index+':actual-body-hit-miss',result.actualHit===item.expectedHit,{item,result});
      check('retained-edge-'+index+':damaging-core-meets-alpha32',!result.actualHit||result.frames[1].fullCoreCells.maximum>=32,{item,result});
      await capture(page,'after',item.viewport,'edge-'+index+'-after');
      await context.close();save();
    }
  } else if(MODE==='alpha') {
    const {context,page}=await newPage('after',{width:390,height:844});
    report.alpha=await page.evaluate(snapshotVehicleAlpha);
    check('exact-six-loaded-vehicle-alpha-masks',report.alpha.length===6&&report.alpha.every(row=>row.alphaGzipBase64&&row.alphaSha256&&row.centralAlpha32Rows.length===row.height));
    await context.close();
  } else if(MODE==='native-cost') {
    report.scope='Controlled active native vehicle-heavy fixture on immutable current runtimes:40 stationary high-HP vehicles,90 troops/60 visible sprites, actual automatic fire/collision/effects. Reference restores only the exact original a9f808d box-geometry module on otherwise identical art/source. Two-second real simulation warmup, untraced1x/4xABBA cadence, then separately labelled1xCPU samples. Technical collection success is not release pacing acceptance.';
    const sample=()=>{
      const q=__blastlineTest,s=q.getState(),a=q.projectileAudit();
      return{state:s.state,wave:s.wave,waveTime:s.waveTime,simulationTime:q.ambient(),troops:s.troops,visibleSquad:s.visibleSquad,
        activeEnemies:s.activeEnemies,bullets:s.bullets,enemyBullets:s.enemyBullets,particles:s.particles,renderScale:s.renderScale,
        totalEnemyHp:s.sampleEnemies.reduce((sum,e)=>sum+e.hp,0),logical:a.logical};
    };
    const fixture=()=>{
      const q=__blastlineTest,xs=[-.58,-.36,0,.36,.58];
      const enemies=Array.from({length:40},(_,i)=>({type:i%2?'technical':'transport',x:xs[i%5],y:.40+Math.floor(i/5)*.045,
        hp:1e9,maxHp:1e9,speed:0,shotTimer:1e6,bob:i*.29}));
      q.combatFixture({enemies,autoFire:true,player:{troops:90,formationDensity:4,fireRate:8,projectiles:4,power:1,bulletSpeed:2.4,pierce:3,criticalChance:0}});
      q.freeze(false);
    };
    const trials=[...['before','after','after','before'].map((variant,index)=>({variant,index,rate:1,instrumentation:'untraced'})),
      ...['before','after','after','before'].map((variant,index)=>({variant,index,rate:4,instrumentation:'untraced'})),
      ...['before','after'].map((variant,index)=>({variant,index,rate:1,instrumentation:'cpu-sampled'}))];
    for(const spec of trials) {
      const {context,page}=await newPage(spec.variant,{width:1365,height:768});
      const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:spec.rate});
      await page.evaluate(fixture);
      await page.waitForFunction(()=>__blastlineTest.getState().waveTime>=2,{},{timeout:60000});
      const beforeSample=await page.evaluate(sample);
      if(spec.instrumentation==='cpu-sampled') {
        await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});await cdp.send('Profiler.start');
      }
      const startedAtUtc=new Date().toISOString(),frames=await measureFrames(page,spec.instrumentation==='untraced'?4000:3000),finishedAtUtc=new Date().toISOString();
      const afterSample=await page.evaluate(sample);await page.evaluate(()=>__blastlineTest.freeze(true));
      const trial={...spec,startedAtUtc,finishedAtUtc,before:beforeSample,after:afterSample,frames,
        simulationDelta:afterSample.simulationTime-beforeSample.simulationTime,
        sameMandatePacingGate:frameGatePassed(frames.rendered,spec.rate===1?16.7:33.3)};
      if(spec.instrumentation==='cpu-sampled') {
        const {profile}=await cdp.send('Profiler.stop');await cdp.send('Profiler.disable');
        const bytes=zlib.gzipSync(Buffer.from(JSON.stringify(profile))),file=spec.variant+'-cpu.json.gz';
        fs.writeFileSync(path.join(output,file),bytes);
        const analysis=analyzeCpuProfile(profile);
        Object.assign(trial,{profileFile:file,profileSha256:hash(bytes),profileWarning:analysis.warning,
          functions:analysis.functions.filter(row=>/vehicle|Vehicle|projectedEnemyHitTime|collectProjectileHits|^update$|^draw$/.test(row.function))});
      }
      report.trials.push(trial);
      check(spec.rate+'x:'+spec.instrumentation+':'+spec.index+':'+spec.variant+':actual-active-fixture',
        afterSample.state==='playing'&&afterSample.activeEnemies===40&&afterSample.troops===90&&afterSample.visibleSquad===60&&afterSample.bullets>0&&afterSample.logical.roundsEmitted>beforeSample.logical.roundsEmitted,
        {before:beforeSample,after:afterSample,simulationDelta:trial.simulationDelta});
      // Genuine end-of-window fixture pixels, captured only after timing has
      // stopped and physics is frozen. No screenshot work enters the sample.
      if(spec.rate===1&&spec.instrumentation==='untraced'&&spec.index<2)await capture(page,spec.variant,{width:1365,height:768},'native-cost-end');
      save();await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await context.close();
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
  workCompleted=true;
} catch(error) {
  report.errors.push({kind:'runner',error:error.stack||error.message});
} finally {
  try { await browser.close(); } catch(error) { report.errors.push({kind:'browser-close',error:error.stack||error.message}); }
  try { await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())); } catch(error) { report.errors.push({kind:'server-close',error:error.stack||error.message}); }
  report.complete=workCompleted;
  report.pass=report.complete&&!report.errors.length&&!report.failedRequests.length&&report.checks.every(row=>row.pass);save();
  console.log(JSON.stringify({output,complete:report.complete,pass:report.pass,captures:report.captures.length,trials:report.trials.length,failed:report.checks.filter(row=>!row.pass).map(row=>({name:row.name,failedRows:row.rows?.filter(item=>item.pass===false).length,coverage:row.coverage})),errors:report.errors,failedRequests:report.failedRequests}));
}
if(!report.pass)process.exitCode=1;
