// Actual missing-art viewpoint and ordinary weapon witness; never a performance gate.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureRuntimeSnapshot,snapshotMatchesGitTree} from './validation-snapshot.mjs';
const lock='/workspace/scratch/d24462a695cd/browser-validation.lock';
if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1'){
 const c=spawnSync('flock',[lock,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
 if(c.error)throw c.error;process.exit(c.status??1);
}
const toolRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.resolve(process.env.BLASTLINE_FALLBACK_ROOT||toolRoot);
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),snapshot=captureRuntimeSnapshot(root);
if(!snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r',revision],{cwd:root,encoding:'utf8'})))throw Error('Committed immutable runtime required');
const helper=fs.readFileSync(new URL('./fallback-point-match.mjs',import.meta.url));
const output=path.join(root,'docs/visual-audit/recovery-2026-12-07','fallback-view-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+revision.slice(0,12));
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'runtime-manifest.json'),JSON.stringify({revision,sha256:snapshot.sha256,files:snapshot.manifest})+'\n');
fs.writeFileSync(path.join(output,'fallback-point-match.mjs'),helper);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const report={revision,runtimeSha256:snapshot.sha256,toolSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),helperSha256:hash(helper),
 startedAt:new Date().toISOString(),complete:false,pass:false,acceptanceEligible:false,
 scope:'Missing all36player images deliberately. Actual production Canvas commands, native play-button input and real firing. Face-ellipse and ordinary-aperture checks are targeted regressions; rear-view appearance still requires genuine pixel review. No gameplay source instrumentation or acceptance timing.',
 poses:[],checks:[],errors:[],httpErrors:[],console:[],blocked:[]};
const save=()=>fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
const check=(name,pass,details=null)=>{report.checks.push({name,pass:Boolean(pass),details});save();};
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{
 const file=decodeURIComponent(new URL(req.url,'http://local').pathname.slice(1)||'index.html');
 const data=file==='_validation/fallback-point-match.mjs'?helper:snapshot.read(file);
 res.writeHead(data?200:404,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data||'Absent from immutable runtime');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.BLASTLINE_CHROMIUM_PATH?{executablePath:process.env.BLASTLINE_CHROMIUM_PATH}:{})});
 report.browser={version:browser.version(),customFlags:[]};
 for(const viewport of [{width:390,height:844},{width:1365,height:768}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1}),page=await context.newPage();
  const controlled=url=>/\/assets\/blastline\/characters\/player-run-[^/]+\.webp$/.test(url);
  await page.route('**/assets/blastline/characters/player-run-*.webp',route=>{report.blocked.push(route.request().url());return route.abort('failed');});
  page.on('pageerror',e=>report.errors.push({kind:'page',message:e.stack||e.message}));
  page.on('requestfailed',r=>{if(!controlled(r.url())&&r.failure()?.errorText!=='net::ERR_ABORTED')report.errors.push({kind:'request',url:r.url(),error:r.failure()?.errorText});});
  page.on('response',r=>{if(r.status()>=400)report.httpErrors.push({url:r.url(),status:r.status()});});
  page.on('console',m=>{if(m.type()==='error')report.console.push({text:m.text(),expectedMissingAsset:controlled(m.location()?.url||'')});});
  await page.addInitScript(()=>{
   const probe={active:false,face:[],legacy:[],bores:[]};globalThis.__fallbackProbe=probe;
   const matrix=c=>{const m=c.getTransform();return[m.a,m.b,m.c,m.d,m.e,m.f];};
   for(const name of ['ellipse','roundRect']){
    const original=CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name]=function(...args){
     if(probe.active&&this.canvas.id==='game'){
      const entry={args,matrix:matrix(this),color:this.fillStyle};
      if(name==='ellipse'&&this.fillStyle==='#bd7c57')probe.face.push(entry);
      if(name==='ellipse'&&this.fillStyle==='#07141d')probe.bores.push(entry);
      if(name==='roundRect'&&this.fillStyle==='#0d171c')probe.legacy.push(entry);
     }
     return original.apply(this,args);
    };
   }
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/?qa=1');
  await page.waitForFunction(()=>__blastlineTest?.getState().assetsReady==='partial');await page.click('#playBtn');
  for(const veteran of [false,true])for(const [frame,lean]of[[0,0],[1,-.06]]){
   const row=await page.evaluate(async({veteran,frame,lean})=>{
    const q=__blastlineTest,{createProjection,projectGround}=await import('/src/projection.mjs');
    const {matchFallbackPoint}=await import('/_validation/fallback-point-match.mjs');
    q.combatFixture({player:{troops:1,veterans:veteran?1:0,projectiles:1,protectedFor:0,_visualLean:lean}});
    q.setWaveTime(frame/10);const emitted=q.fireNow()[0],audit=q.projectileAudit(),projection=createProjection(innerWidth,innerHeight);
    const probe=__fallbackProbe;probe.face=[];probe.legacy=[];probe.bores=[];probe.active=true;
    try{q.drawAtInterpolation(1);}finally{probe.active=false;}
    const dpr=document.querySelector('#game').getContext('2d').getTransform().a;
    const expected=audit.bullets.map(b=>({barrel:b.barrel,...projectGround(projection,b.originX,b.originY)}));
    const legacy=probe.legacy.map(record=>{
     const[x,y,w]=record.args,[a,b,c,d,e,f]=record.matrix,point={x:(a*(x+w/2)+c*y+e)/dpr,y:(b*(x+w/2)+d*y+f)/dpr};
     return{...record,forwardEdge:point,gap:Math.min(...expected.map(p=>Math.hypot(point.x-p.x,point.y-p.y)))};
    });
    const bores=probe.bores.map(record=>({...record,alignment:expected.length===1?matchFallbackPoint(record.args.slice(0,2),record.matrix,dpr,expected[0],lean):null}));
    return{veteran,frame,lean,emitted,expected,legacy,bores,face:probe.face,dpr,state:q.getState(),clocks:q.clockAudit()};
   },{veteran,frame,lean});
   row.viewport=viewport;row.file=viewport.width+'x'+viewport.height+'-'+(veteran?'veteran':'ordinary')+'-frame-'+frame+'.png';
   await page.screenshot({path:path.join(output,row.file)});report.poses.push(row);
   const prefix=viewport.width+':'+(veteran?'veteran':'ordinary')+':'+frame;
   check(prefix+':actual-volley',row.emitted===(veteran?2:1)&&row.expected.length===(veteran?2:1));
   check(prefix+':rear-head-without-large-face-oval',row.face.length===0,row.face);
   if(!veteran)check(prefix+':visible-bore-matches-actual-origin',row.bores.length===1&&row.bores[0].alignment?.match,{bores:row.bores,legacy:row.legacy});
   else check(prefix+':no-extra-central-rifle-with-cached-equipment',row.legacy.length===0&&row.bores.length===0,{legacy:row.legacy,bores:row.bores});
  }
  await context.close();
 }
 check('all-eight-poses',report.poses.length===8);
 check('all-player-assets-explicitly-blocked',report.blocked.length===72);
 report.complete=true;
}catch(error){report.errors.push({kind:'runner',message:error.stack||String(error)});}
finally{
 if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));
 report.endedAt=new Date().toISOString();report.changedOnDisk=snapshot.changedFiles();
 check('no-unexpected-errors',!report.errors.length&&!report.httpErrors.length&&!report.console.some(m=>!m.expectedMissingAsset));
 check('immutable-runtime-unchanged',report.changedOnDisk.length===0);
 report.pass=report.complete&&report.checks.every(c=>c.pass);save();
}
console.log(JSON.stringify({output,complete:report.complete,pass:report.pass,checks:report.checks.length,failures:report.checks.filter(c=>!c.pass).map(c=>c.name),errors:report.errors}));
if(!report.pass)process.exitCode=1;

