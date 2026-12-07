import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const expectedHit=process.env.BLASTLINE_EXPECT_RICOCHET_HIT==='1';
const {captureRuntimeSnapshot,snapshotMatchesGitTree}=await import(pathToFileURL(path.join(ROOT,'tools/validation-snapshot.mjs')).href);
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),snapshot=captureRuntimeSnapshot(ROOT);
const OUTPUT=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`ricochet-${expectedHit?'after':'before'}-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});fs.writeFileSync(path.join(OUTPUT,'runtime-manifest.json'),JSON.stringify(snapshot.manifest,null,2)+'\n');
const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://local').pathname.slice(1)||'index.html'),bytes=snapshot.read(name);
 if(!bytes){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const report={revision,browser:await browser.version(),expectedHit,toolSha256:crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
 scope:'Actual immutable game runtime; labelled deterministic stationary-target ricochet fixture, not natural play or performance evidence. Before capture intentionally expects and records the missed-body defect.',
 snapshot:{sha256:snapshot.sha256,matchesGitTree:snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r','HEAD'],{cwd:ROOT,encoding:'utf8'}))},checks:[],errors:[],requests:[]};
try{
 for(const viewport of [{width:390,height:844},{width:1365,height:768}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1}),page=await context.newPage();
  page.on('pageerror',e=>report.errors.push(e.message));page.on('requestfailed',r=>report.requests.push({url:r.url(),error:r.failure()?.errorText}));
  await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);await page.waitForFunction(()=>__blastlineTest.getState().assetsReady==='true');
  const setup=await page.evaluate(()=>{const q=__blastlineTest;
   const first=q.combatFixture({enemies:[{type:'grunt',x:0,y:.6,hp:100,maxHp:100,bob:0}]});
   const originY=first.enemies[0].aim.y+.01,targetY=originY-.005;
   q.combatFixture({enemies:[{type:'grunt',x:0,y:.6,hp:100,maxHp:100,bob:0},{type:'grunt',x:.3,y:targetY,hp:100,maxHp:100,bob:2}],
    bullets:[{x:0,y:originY,vx:0,vy:-1,power:10,sourceCount:1,hitsLeft:1,bouncesLeft:1,critical:false}]});
   return{originY,targetY};
  });
  const frames=[];let previous=0;
  for(const step of [0,1,8,16,24,36,78]){
   const state=await page.evaluate(count=>{const q=__blastlineTest;for(let i=0;i<count;i++)q.advance(1/60);q.drawAtInterpolation(1);const a=q.projectileAudit();
    return{enemies:a.enemies.map(e=>({type:e.type,x:e.x,y:e.y,hp:e.hp,dead:e.dead,aim:e.aim,shape:e.shape})),bullets:a.bullets.map(b=>({x:b.x,y:b.y,vx:b.vx,vy:b.vy,power:b.power,hitsLeft:b.hitsLeft,hitIds:b.hitIds,age:b.age,dead:b.dead})),logical:a.logical};},step-previous);
   const file=`${viewport.width}-frame-${String(step).padStart(3,'0')}.webp`;await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:88});frames.push({step,seconds:step/60,file,...state});previous=step;
  }
  let error=null;try{assert.equal(frames[1].enemies[0].hp,90);assert.equal(frames.at(-1).enemies[1].hp,expectedHit?94:100);
   assert.ok(frames[1].bullets[0].vx>0,'the first hit really creates the sideward ricochet');assert.ok(Math.abs(Math.hypot(frames[1].bullets[0].vx,frames[1].bullets[0].vy)-1)<1e-9);
  }catch(e){error=e.stack;}
  report.checks.push({viewport,setup,frames,pass:!error,error});console.log(`${error?'FAIL':'PASS'} ${viewport.width} ${expectedHit?'body hit':'known miss reproduced'}`);
  await context.close();
 }
}finally{
 report.snapshot.changedFilesAfterCapture=snapshot.changedFiles();report.pass=report.checks.length===2&&report.checks.every(c=>c.pass)&&!report.errors.length&&!report.requests.length;
 fs.writeFileSync(path.join(OUTPUT,'ricochet-report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();await new Promise(resolve=>server.close(resolve));console.log(JSON.stringify({pass:report.pass,output:OUTPUT}));
}
if(!report.pass)process.exitCode=1;
