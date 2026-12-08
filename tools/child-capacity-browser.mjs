import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from './validation-snapshot.mjs';

const lock='/workspace/scratch/d24462a695cd/browser-validation.lock';
if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1') {
  const child=spawnSync('flock',[lock,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  if(child.error)throw child.error;process.exit(child.status??1);
}
const ROOT=process.env.BLASTLINE_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const toolPath=fileURLToPath(import.meta.url),helperPath=fileURLToPath(new URL('./validation-snapshot.mjs',import.meta.url));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const toolHash=hash(fs.readFileSync(toolPath)),helperHash=hash(fs.readFileSync(helperPath));
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),snapshot=captureRuntimeSnapshot(ROOT);
if(!snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r',revision],{cwd:ROOT,encoding:'utf8'})))throw Error('Commit the exact runtime before the admission proof');
const OUTPUT=process.env.BLASTLINE_CHILD_CAPACITY_OUTPUT||path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`child-capacity-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});
const report={schema:1,revision,startedAt:new Date().toISOString(),complete:false,pass:false,
  scope:'Actual production update/spawn/death/admission functions in explicitly synthetic full220-slot fixtures. Setup uses one1HP Swarmer/transport,216 or218 stationary highHP fillers and1or3 ordinary fast breaching fillers, plus one stationary wide rifle test round. Six fixed setup updates kill the parent before paint. Trusted Pause/Resume then exercises native rAF admission from normal corpse reclamation. A separate QA-triggered boss defeat checks cancellation. This is not natural gameplay, a balance cohort or a performance test.',
  lock,toolHash,helperHash,snapshot:{sha256:snapshot.sha256,matchesGitTree:true},runs:[],checks:[],errors:[]};
const check=(name,pass,details=null)=>report.checks.push({name,pass:Boolean(pass),details});
const write=()=>fs.writeFileSync(path.join(OUTPUT,'report.json'),JSON.stringify(report,null,2)+'\n');
const server=http.createServer((request,response)=>{
  const name=decodeURIComponent(new URL(request.url,'http://local').pathname.slice(1)||'index.html'),bytes=snapshot.read(name);
  if(!bytes){response.writeHead(404).end();return;}
  response.writeHead(200,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
let browser=null,workCompleted=false;write();
try {
  const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
  browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  report.browser=await browser.version();
  for(const viewport of [{width:390,height:844},{width:1365,height:768}]) {
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    try {
      const page=await context.newPage(),key=`${viewport.width}x${viewport.height}`;
      page.on('pageerror',error=>report.errors.push({key,type:'pageerror',message:error.message}));
      page.on('console',message=>{if(message.type()==='error')report.errors.push({key,type:'console',message:message.text()});});
      page.on('requestfailed',request=>report.errors.push({key,type:'request',url:request.url(),error:request.failure()?.errorText}));
      page.on('response',response=>{if(response.status()>=400)report.errors.push({key,type:'http',url:response.url(),status:response.status()});});
      await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
      await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
      await page.locator('#playBtn').click();
      await page.evaluate(()=>{
        const q=__blastlineTest;
        globalThis.__capacityRead=()=>{const state=q.getState(),audit=q.projectileAudit();return {time:q.childSpawnAudit().time,state:state.state,
          kills:state.kills,points:state.points,physicalActors:audit.enemies.length,liveActors:audit.enemies.filter(enemy=>!enemy.dead).length,
          children:audit.enemies.filter(enemy=>enemy.splitParentId!=null),admission:q.childSpawnAudit(),presentation:q.childPresentationAudit()};};
        globalThis.__capacitySetup=(type,boss=false)=>{
          const count=type==='transport'?4:2;
          const fillers=Array.from({length:219},(_,index)=>({type:'grunt',lane:2,x:.65,y:index<count-1?.84:.3,
            speed:index<count-1&&!boss?2:0,hp:1e9}));
          q.combatFixture({seed:703,...(boss?{boss:{hp:1e9,maxHp:1e9,y:.5,previousY:.5,attackTimer:100}}:{}),
            enemies:[{type,lane:1,x:0,y:.5,hp:1},...fillers],
            bullets:[{x:0,y:.41,vx:0,vy:0,power:100000,radius:.25,hitsLeft:1,age:4.91}]});
          q.advance(.1);return __capacityRead();
        };
      });
      for(const type of ['swarmer','transport']) {
        const count=type==='transport'?4:2,row={viewport,type};report.runs.push(row);
        row.blocked=await page.evaluate(type=>__capacitySetup(type),type);
        check(`${key}:${type}:full pool keeps exact owed indices`,row.blocked.physicalActors===220&&row.blocked.children.length===0&&row.blocked.admission.pending.length===count&&row.blocked.admission.pending.every((intent,index)=>intent.index===index));
        const blockedFile=`${key}-${type}-blocked.webp`;await page.screenshot({path:path.join(OUTPUT,blockedFile),type:'webp',quality:90});row.blockedImage=blockedFile;
        await page.keyboard.press('Escape');await page.evaluate(()=>__blastlineTest.freeze(false));
        row.paused=await page.evaluate(()=>__capacityRead());await page.waitForTimeout(120);row.held=await page.evaluate(()=>__capacityRead());
        check(`${key}:${type}:native pause holds backlog`,row.paused.state==='paused'&&row.held.state==='paused'&&row.paused.time===row.held.time&&row.held.admission.pending.length===count&&row.held.admission.counters.spawned===0);
        await page.locator('#resumeBtn').click();
        await page.waitForFunction(()=>__blastlineTest.childSpawnAudit().pending.length===0,{},{timeout:4000});
        row.delivered=await page.evaluate(()=>{__blastlineTest.freeze(true);return __capacityRead();});
        const children=row.delivered.children,ids=children.map(child=>child.id);
        check(`${key}:${type}:every actual child admitted once`,children.length===count&&new Set(ids).size===count&&children.every((child,index)=>child.splitIndex===index)&&row.delivered.admission.counters.due===count&&row.delivered.admission.counters.spawned===count&&row.delivered.admission.counters.cancelled===0);
        check(`${key}:${type}:cap220 and real delay`,row.delivered.physicalActors<=220&&row.delivered.admission.counters.maxDelay>=.2&&row.delivered.time>row.held.time);
        check(`${key}:${type}:no child kill or fake death presentation`,row.delivered.kills===1&&children.every(child=>!child.dead&&!child.deathAudit)&&row.delivered.presentation.records.length===0);
        const deliveredFile=`${key}-${type}-delivered.webp`;await page.screenshot({path:path.join(OUTPUT,deliveredFile),type:'webp',quality:90});row.deliveredImage=deliveredFile;
        row.beforeBossClear=await page.evaluate(type=>__capacitySetup(type,true),type);
        row.bossClear=await page.evaluate(()=>{__blastlineTest.defeatBoss();return __capacityRead();});
        check(`${key}:${type}:explicit boss clear cancels without actors`,row.beforeBossClear.admission.pending.length===count&&row.bossClear.admission.pending.length===0&&row.bossClear.admission.counters.cancelledByReason['boss-clear']===count&&row.bossClear.children.length===0&&row.bossClear.physicalActors===0);
        row.afterClear=await page.evaluate(()=>{__blastlineTest.advance(.3);return __capacityRead();});
        check(`${key}:${type}:canceled passengers cannot reappear`,row.afterClear.admission.counters.spawned===0&&row.afterClear.children.length===0&&row.afterClear.admission.pending.length===0);
        write();
      }
    } finally {await context.close();}
  }
  workCompleted=true;
} catch(error) {report.errors.push({type:'observer',message:error.stack||String(error)});}
finally {
  if(browser)try{await browser.close();}catch(error){report.errors.push({type:'browser-close',message:String(error)});}
  try{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}catch(error){report.errors.push({type:'server-close',message:String(error)});}
}
report.changedRuntime=snapshot.changedFiles();check('runtime unchanged through closure',report.changedRuntime.length===0);
check('observer and helper unchanged',toolHash===hash(fs.readFileSync(toolPath))&&helperHash===hash(fs.readFileSync(helperPath)));
check('all four cases complete',report.runs.length===4&&report.runs.every(row=>row.afterClear));
check('no browser/network/cleanup errors',report.errors.length===0);
report.complete=workCompleted;report.pass=workCompleted&&report.checks.every(item=>item.pass);report.endedAt=new Date().toISOString();write();
console.log(JSON.stringify({output:OUTPUT,revision,pass:report.pass,checks:report.checks.length,failures:report.checks.filter(item=>!item.pass),errors:report.errors}));
process.exitCode=report.pass?0:1;
