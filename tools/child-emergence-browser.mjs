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
const BEFORE_INPUT=process.env.BLASTLINE_CHILD_BEFORE||'1f3604032fa484134265f7af3a047f3f6a9d6044';
const toolPath=fileURLToPath(import.meta.url),helperPath=fileURLToPath(new URL('./validation-snapshot.mjs',import.meta.url));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const toolHash=hash(fs.readFileSync(toolPath)),helperHash=hash(fs.readFileSync(helperPath));
const git=(...args)=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();
const BEFORE=git('rev-parse','--verify',`${BEFORE_INPUT}^{commit}`);
const revision=git('rev-parse','HEAD'),after=captureRuntimeSnapshot(ROOT);
if(!snapshotMatchesGitTree(after,git('ls-tree','-r',revision)))throw Error('Commit the exact after runtime before launching this observer');
const runtimePath=name=>['index.html','styles.css'].includes(name)||name.startsWith('src/')||name.startsWith('assets/');
function pinnedRevision(rev) {
  const files=new Map(),manifest={};
  for(const line of git('ls-tree','-r',rev).split('\n')) {
    const [metadata,name]=line.split('\t');if(!runtimePath(name))continue;
    const blob=metadata.split(' ')[2];
    const bytes=after.manifest[name]?.gitBlobSha1===blob?after.read(name):execFileSync('git',['show',`${rev}:${name}`],{cwd:ROOT,maxBuffer:128*1024*1024});
    files.set(name,bytes);manifest[name]={bytes:bytes.length,sha256:hash(bytes),gitBlobSha1:blob};
  }
  const snapshot={manifest,sha256:hash(JSON.stringify(manifest)),read:name=>files.get(name),owns:runtimePath};
  if(!snapshotMatchesGitTree(snapshot,git('ls-tree','-r',rev)))throw Error(`Pinned source differs from ${rev}`);
  return snapshot;
}
const before=pinnedRevision(BEFORE);
const OUTPUT=process.env.BLASTLINE_CHILD_OUTPUT||path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`child-emergence-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});
const report={schema:1,startedAt:new Date().toISOString(),complete:false,pass:false,lock,revision,beforeRevision:BEFORE,
  source:{before:{sha256:before.sha256,manifest:before.manifest},after:{sha256:after.sha256,manifest:after.manifest}},
  toolHash,helperHash,native:[],fixtures:[],checks:[],errors:[],
  scope:'Immutable exact production before/after. Native eight-second clean-profile opening uses trusted Deploy with a fixed Date.now seed, no steering/stat override/accelerated time; it is not a natural full run or performance test. Separate explicitly synthetic fixtures place a one-HP Swarmer or transport and a stationary wide test projectile, execute six real fixed updates before a paint, then capture actual birth/impact/collapse submissions. The fixture projectile expires normally. Display records are never called live paints or targets. Videos have no audio acceptance claim.'};
const check=(name,pass,details=null)=>report.checks.push({name,pass:Boolean(pass),details});
const write=()=>fs.writeFileSync(path.join(OUTPUT,'report.json'),JSON.stringify(report,null,2)+'\n');
const servers=[];let browser=null,workCompleted=false;
const urls={};
for(const [label,snapshot] of [['before',before],['after',after]]) {
  const server=http.createServer((request,response)=>{
    const name=decodeURIComponent(new URL(request.url,'http://local').pathname.slice(1)||'index.html'),bytes=snapshot.read(name);
    if(!bytes){response.writeHead(404).end();return;}
    response.writeHead(200,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  servers.push(server);urls[label]=`http://127.0.0.1:${server.address().port}/?qa=1`;
}
write();
try {
  const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
  browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  report.browser=await browser.version();
  async function open(label,viewport,video=false,reducedMotion='no-preference') {
    const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion,
      ...(video?{recordVideo:{dir:path.join(OUTPUT,'video'),size:viewport}}:{})});
    await context.addInitScript(()=>{Date.now=()=>1796688004107;});
    const page=await context.newPage(),key=`${label}-${viewport.width}x${viewport.height}${reducedMotion==='reduce'?'-reduced':''}`;
    page.on('pageerror',error=>report.errors.push({key,type:'pageerror',message:error.message}));
    page.on('console',message=>{if(message.type()==='error')report.errors.push({key,type:'console',message:message.text()});});
    page.on('requestfailed',request=>report.errors.push({key,type:'request',url:request.url(),error:request.failure()?.errorText}));
    page.on('response',response=>{if(response.status()>=400)report.errors.push({key,type:'http',url:response.url(),status:response.status()});});
    await page.goto(urls[label]);await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
    return {context,page,key};
  }
  for(const label of ['before','after']) {
    const viewport={width:390,height:844},{context,page,key}=await open(label,viewport,true);
    try {
      await page.locator('#playBtn').click();
      await page.evaluate(()=>{
        const q=__blastlineTest,deaths=new Map(),phases=[],lastPhase=new Map();let running=true;
        function observe(){
          if(!running)return;
          for(const enemy of q.projectileAudit().enemies)if(enemy.deathAudit&&!deaths.has(enemy.id))deaths.set(enemy.id,{
            id:enemy.id,type:enemy.type,parentId:enemy.splitParentId,kind:enemy.splitKind,
            visibleDrawFrames:enemy.visibleDrawFrames,exact:structuredClone(enemy.deathAudit)});
          const presentation=q.childPresentationAudit?.();
          if(presentation)for(const record of presentation.records)if(lastPhase.get(record.id)!==record.phase){
            phases.push({...record,observedAt:presentation.time});lastPhase.set(record.id,record.phase);
          }
          requestAnimationFrame(observe);
        }
        requestAnimationFrame(observe);
        globalThis.__childObserver={stop(){running=false;return {deaths:[...deaths.values()],phases,state:q.getState(),visibility:q.visibilityAudit(),presentation:q.childPresentationAudit?.()||null};}};
      });
      const started=Date.now(),images=[];
      for(const target of [6.65,6.8,6.9,7.0,7.15,8.1]) {
        await page.waitForTimeout(Math.max(0,target*1000-(Date.now()-started)));
        const file=`${key}-native-${String(Math.round(target*100)).padStart(4,'0')}.webp`;
        await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:90});images.push(file);
      }
      const outcome=await page.evaluate(()=>__childObserver.stop());
      report.native.push({label,viewport,images,...outcome});
      check(`${key}:native kills retain exact records`,outcome.state.kills===outcome.deaths.length,{kills:outcome.state.kills,records:outcome.deaths.length});
      check(`${key}:every queued child remains an unpainted logical kill`,outcome.phases.every(record=>outcome.deaths.some(death=>death.id===record.id&&death.exact.visibleDrawFrames===0)));
    } finally {
      const video=page.video();await context.close();if(video){await video.saveAs(path.join(OUTPUT,`${key}-native.webm`));}
    }
    write();
  }
  const fixtureJobs=['before','after'].flatMap(label=>[{width:390,height:844},{width:1365,height:768},{width:568,height:320},{width:320,height:568}].map(viewport=>({label,viewport})));
  fixtureJobs.push({label:'after',viewport:{width:390,height:844},reducedMotion:'reduce'});
  for(const {label,viewport,reducedMotion='no-preference'} of fixtureJobs) {
    const {context,page,key}=await open(label,viewport,false,reducedMotion);
    try {
      for(const type of ['swarmer','transport']) {
        const count=type==='swarmer'?2:4;
        const setup=await page.evaluate(type=>{
          const q=__blastlineTest;q.combatFixture({seed:703,enemies:[{type,x:0,y:.5,hp:1}],
            bullets:[{x:0,y:.41,vx:0,vy:0,power:100000,radius:.25,hitsLeft:100,age:4.91}]});
          q.advance(.1);return {state:q.getState(),combat:q.projectileAudit(),presentation:q.childPresentationAudit?.()||null};
        },type);
        const row={label,viewport,reducedMotion,type,setup,frames:[]};report.fixtures.push(row);
        check(`${key}:${type}:real family killed`,setup.state.kills===count+1,{kills:setup.state.kills,expected:count+1});
        check(`${key}:${type}:test round expired`,setup.combat.bullets.length===0);
        if(label==='after') {
          check(`${key}:${type}:exact successful children queued`,setup.presentation?.records.length===count);
          check(`${key}:${type}:no fabricated live draw`,setup.presentation?.records.every(record=>setup.combat.enemies.some(enemy=>enemy.id===record.id&&enemy.deathAudit?.visibleDrawFrames===0)));
        }
        for(const [phase,seconds] of [['birth',0],['impact',.08],['collapse',.07]]) {
          if(seconds)await page.evaluate(seconds=>__blastlineTest.advance(seconds),seconds);
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          const presentation=await page.evaluate(()=>__blastlineTest.childPresentationAudit?.()||null);
          const file=`${key}-${type}-${phase}.webp`;await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:92});
          row.frames.push({phase,file,presentation});
          if(label==='after')check(`${key}:${type}:${phase} submitted`,presentation.records.length===count&&presentation.records.every(record=>record.phase===phase&&record[`${phase}Draws`]>0));
          if(reducedMotion==='reduce')check(`${key}:${type}:${phase} suppresses rotation`,presentation.records.every(record=>record.pose?.rotation===0));
        }
        if(label==='after'&&viewport.width===390&&type==='swarmer'&&reducedMotion!=='reduce') {
          await page.keyboard.press('Escape');
          await page.evaluate(()=>__blastlineTest.freeze(false));
          const paused=await page.evaluate(()=>({state:__blastlineTest.getState().state,audit:__blastlineTest.childPresentationAudit()}));
          await page.waitForTimeout(160);
          const held=await page.evaluate(()=>({state:__blastlineTest.getState().state,audit:__blastlineTest.childPresentationAudit()}));
          row.pause={paused,held};
          check(`${key}:native pause holds presentation`,paused.state==='paused'&&held.audit.time===paused.audit.time&&held.audit.records.every((record,index)=>record.phase===paused.audit.records[index].phase&&record.progress===paused.audit.records[index].progress));
          await page.locator('#resumeBtn').click();
          await page.waitForTimeout(180);
          const resumed=await page.evaluate(()=>{__blastlineTest.freeze(true);return {state:__blastlineTest.getState().state,audit:__blastlineTest.childPresentationAudit()};});
          row.pause.resumed=resumed;
          check(`${key}:trusted Resume restarts actual time`,resumed.state==='playing'&&resumed.audit.time>held.audit.time+.05);
        }
        await page.evaluate(()=>__blastlineTest.advance(1.3));
        const expired=await page.evaluate(()=>({state:__blastlineTest.getState(),presentation:__blastlineTest.childPresentationAudit?.()||null}));
        row.expired=expired;if(label==='after')check(`${key}:${type}:accelerated expiry`,expired.presentation.records.length===0);
      }
    } finally {await context.close();}
    write();
  }
  workCompleted=true;
} catch(error) {
  report.errors.push({type:'observer',message:error.stack||String(error)});
} finally {
  if(browser)try{await browser.close();}catch(error){report.errors.push({type:'browser-close',message:String(error)});}
  for(const server of servers)try{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}catch(error){report.errors.push({type:'server-close',message:String(error)});}
}
report.changedRuntime=after.changedFiles();
check('runtime unchanged through closure',report.changedRuntime.length===0);
check('observer and helper unchanged through closure',toolHash===hash(fs.readFileSync(toolPath))&&helperHash===hash(fs.readFileSync(helperPath)));
check('both native variants and every fixture completed',report.native.length===2&&report.fixtures.length===18&&report.fixtures.every(row=>row.frames.length===3&&row.expired));
check('no browser, network or cleanup errors',report.errors.length===0);
report.complete=workCompleted;report.endedAt=new Date().toISOString();report.pass=workCompleted&&report.checks.every(item=>item.pass);write();
console.log(JSON.stringify({output:OUTPUT,revision,pass:report.pass,checks:report.checks.length,failures:report.checks.filter(item=>!item.pass),errors:report.errors}));
process.exitCode=report.pass?0:1;
