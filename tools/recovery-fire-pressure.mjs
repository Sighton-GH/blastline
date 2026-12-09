import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {captureRuntimeSnapshot,snapshotMatchesGitTree}=await import(pathToFileURL(path.join(ROOT,'tools/validation-snapshot.mjs')).href);
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
const snapshot=captureRuntimeSnapshot(ROOT);
const OUTPUT=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`fire-pressure-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});
fs.writeFileSync(path.join(OUTPUT,'runtime-manifest.json'),JSON.stringify(snapshot.manifest,null,2)+'\n');
const server=http.createServer((req,res)=>{
  const relative=decodeURIComponent(new URL(req.url,'http://local').pathname.slice(1)||'index.html');
  const bytes=snapshot.read(relative);
  if(!bytes){res.writeHead(404).end();return;}
  const mime=/\.m?js$/.test(relative)?'text/javascript':relative.endsWith('.css')?'text/css':relative.endsWith('.html')?'text/html':'application/octet-stream';
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'}).end(bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const report={revision,browser:await browser.version(),snapshot:{sha256:snapshot.sha256,capturedAt:snapshot.capturedAt,
  matchesGitTree:snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r','HEAD'],{cwd:ROOT,encoding:'utf8'}))},
  scope:'Actual runtime, immutable bytes. Funded legal purchase paths with explicit boss-earned tier allowances, not claimed naturally acquired. Ten-second due windows report pending work and separately drain it. Optional native RAF profile is a legal boss-duel workload, not the full180-enemy stress acceptance.',
  checks:[],errors:[],requests:[],profiles:[],startedAt:new Date().toISOString()};
async function check(name,fn){try{const details=await fn();report.checks.push({name,pass:true,details});console.log(`PASS ${name}`);}
  catch(error){report.checks.push({name,pass:false,error:error.stack});console.log(`FAIL ${name}: ${error.message}`);}}

try {
  for(const viewport of [{width:390,height:844},{width:1365,height:768}]){
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push(error.message));
    page.on('requestfailed',request=>report.requests.push({url:request.url(),error:request.failure()?.errorText}));
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(()=>__blastlineTest.getState().assetsReady==='true');
    await check(`${viewport.width}:adjacent normal and saturated paid Rate tiers increase fully delivered damage`,async()=>{
      const results=await page.evaluate(async()=>{
        const core=await import('/src/core.mjs'),rows=[];
        for(const rateTiers of [0,1,70,71]){
          let purchased=core.createCleanRun();purchased.points=1e12;
          purchased.bossesDefeated=Math.max(0,Math.ceil((5+rateTiers-6)/2));
          for(const [id,count] of [['reinforcements',11],['multishot',5],['fireRate',rateTiers]])for(let i=0;i<count;i++){
            purchased.armoryPicks=0;const result=core.purchaseUpgrade(purchased,id);
            if(!result.ok)throw Error(`Illegal fixture purchase ${id}: ${result.reason}`);purchased=result.session;
          }
          const q=__blastlineTest;
          q.combatFixture({autoFire:true,player:purchased.player,boss:{x:0,y:.75,previousX:0,previousY:.75,hp:1e9,maxHp:1e9,dmgGate:1,attackTimer:1e9}});
          q.setUpgradeTiers(purchased.upgradeTiers);
          let peak=0;for(let i=0;i<40;i++){q.advance(.25);peak=Math.max(peak,q.projectileAudit().bullets.length);}
          const boundary=q.projectileAudit();
          q.setBuild({_shot:1e6});q.advance(6);const drained=q.projectileAudit();
          rows.push({rateTiers,rate:purchased.player.fireRate,troops:purchased.player.troops,projectiles:purchased.player.projectiles,
            combatLines:core.buildLines(purchased),items:core.buildItemCount(purchased),bossAllowances:purchased.bossesDefeated,
            peak,damageAtBoundary:1e9-boundary.boss.hp,damageAfterDrain:1e9-drained.boss.hp,
            boundary:{logical:boundary.logical,physicalVolleys:boundary.completedVolleys,physicalRounds:boundary.shotsEmitted,pending:boundary.pending,inFlight:boundary.bullets.length},
            drained:{logical:drained.logical,physicalVolleys:drained.completedVolleys,physicalRounds:drained.shotsEmitted,pending:drained.pending,inFlight:drained.bullets.length}});
        }
        return rows;
      });
      for(const row of results){
        assert.ok(row.peak<=1000);assert.equal(row.drained.pending,null);assert.equal(row.drained.inFlight,0);
        assert.equal(row.drained.logical.debt,0);assert.equal(row.drained.logical.cancelled,0);
        assert.equal(row.drained.logical.pendingTrajectoryRounds,0);assert.equal(row.drained.logical.activeRounds,0);
        assert.ok(row.drained.logical.collisionWorkPeak<=4096);
        assert.equal(row.drained.logical.completed,row.drained.logical.due);
        assert.equal(row.drained.logical.roundsEmitted,row.drained.logical.due*312);
        assert.ok(row.drained.logical.workPeak<=8192);assert.ok(row.drained.logical.maxPacketMultiplicity<=128);
      }
      assert.ok(results[1].damageAfterDrain>results[0].damageAfterDrain*1.06);
      assert.ok(results[3].damageAfterDrain>results[2].damageAfterDrain*1.006,'33.2→33.6 must yield material additional delivered damage');
      assert.ok(results[3].drained.logical.completed>results[3].drained.physicalVolleys,'the saturated fixture must actually exercise packet grouping');
      return results;
    });
    await check(`${viewport.width}:five-second blocked-pool spike and accelerated drain preserve all due work`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({autoFire:true,player:{troops:120,veterans:120,formationDensity:4,projectiles:6,fireRate:40},
          boss:{x:0,y:.75,previousX:0,previousY:.75,hp:1e12,maxHp:1e12,dmgGate:1,attackTimer:1e9},
          bullets:Array.from({length:1000},()=>({x:.95,y:.95,vx:0,vy:0,age:0,power:0}))});
        q.setFrenzy(100);let peak=0;
        for(let i=0;i<60;i++){q.advance(.25);peak=Math.max(peak,q.projectileAudit().bullets.length);}
        const boundary=q.projectileAudit();q.setBuild({_shot:1e6});q.advance(10);const drained=q.projectileAudit();
        return {peak,boundary:{logical:boundary.logical,pending:boundary.pending},drained:{logical:drained.logical,pending:drained.pending,inFlight:drained.bullets.length}};
      });
      assert.ok(result.peak<=1000);assert.equal(result.drained.pending,null);assert.equal(result.drained.inFlight,0);
      assert.equal(result.drained.logical.debt,0);assert.equal(result.drained.logical.cancelled,0);
      assert.equal(result.drained.logical.pendingTrajectoryRounds,0);assert.equal(result.drained.logical.activeRounds,0);
      assert.ok(result.drained.logical.collisionWorkPeak<=4096);
      assert.equal(result.drained.logical.completed,result.drained.logical.due);
      assert.ok(result.drained.logical.maxDeliveryLag<12);assert.ok(result.drained.logical.workPeak<=8192);
      assert.ok(result.drained.logical.maxPacketMultiplicity<=128);return result;
    });
    if(process.env.BLASTLINE_PACKET_PROFILE==='1'&&viewport.width===1365){
      const cdp=await context.newCDPSession(page);
      for(const throttle of [1,4]){
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});
        await page.evaluate(()=>{const q=__blastlineTest;q.combatFixture({autoFire:true,player:{troops:102,projectiles:6,fireRate:33.6},boss:{x:0,y:.75,previousX:0,previousY:.75,hp:1e9,maxHp:1e9,dmgGate:1,attackTimer:1e9}});q.advance(4);q.freeze(false);});
        await page.waitForTimeout(1500);
        await page.evaluate(()=>{globalThis.__packetFrames=[];globalThis.__packetFrameRun=true;let previous;function sample(t){if(previous!==undefined)__packetFrames.push(t-previous);previous=t;if(__packetFrameRun)requestAnimationFrame(sample);}requestAnimationFrame(sample);});
        await page.waitForTimeout(8000);
        const data=await page.evaluate(()=>{__packetFrameRun=false;__blastlineTest.freeze(true);return{rawFrames:__packetFrames,audit:__blastlineTest.projectileAudit(),heap:performance.memory?.usedJSHeapSize??null};});
        const sorted=[...data.rawFrames].sort((a,b)=>a-b);
        report.profiles.push({throttle,samples:sorted.length,p50:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],
          over50:sorted.filter(ms=>ms>50).length/sorted.length,max:sorted.at(-1),rawFrames:data.rawFrames,heap:data.heap,
          physicalInFlight:data.audit.bullets.length,logical:data.audit.logical});
        await page.screenshot({path:path.join(OUTPUT,`legal-pressure-${throttle}x.webp`),type:'webp',quality:88});
      }
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    }
    await context.close();
  }
} finally {
  report.finishedAt=new Date().toISOString();report.snapshot.changedFilesAfterCapture=snapshot.changedFiles();
  report.pass=report.checks.length>0&&report.checks.every(c=>c.pass)&&report.errors.length===0&&report.requests.length===0;
  fs.writeFileSync(path.join(OUTPUT,'pressure-report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify({pass:report.pass,passed:report.checks.filter(c=>c.pass).length,total:report.checks.length,output:OUTPUT,profiles:report.profiles.map(({rawFrames,...rest})=>rest)}));
}
if(!report.pass)process.exitCode=1;
