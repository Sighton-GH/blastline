// Exact production function pair, frozen equivalence and short live diagnostics.
// These samples do not replace the mandatory full-duration performance gates.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync,spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { captureRuntimeSnapshot,snapshotMatchesGitTree } from './validation-snapshot.mjs';
import { installFrameProbe,measureFrames,summarizeIntervals } from './browser-metrics.mjs';

const lock='/workspace/scratch/d24462a695cd/browser-validation.lock';
if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1'){
  const child=spawnSync('flock',[lock,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  if(child.error)throw child.error;process.exit(child.status??1);
}
const toolRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.resolve(process.env.BLASTLINE_PROFILE_ROOT||toolRoot);
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024}).trim();
const revision=git('rev-parse','HEAD'),baselineFunctionRevision=git('rev-parse',process.env.BLASTLINE_INDEX_BASELINE||'5b0e084');
const snapshot=captureRuntimeSnapshot(root);
if(!snapshotMatchesGitTree(snapshot,git('ls-tree','-r',revision)))throw Error('Commit the runtime before profiling');
const source=snapshot.read('src/game.js').toString();
const extract=text=>{const match=text.match(/function rebuildBuckets\([^]*?\n}/);if(!match)throw Error('Missing rebuild function');return match[0];};
const original=extract(git('show',`${baselineFunctionRevision}:src/game.js`)),filtered=extract(source);
const addition=`    // Both indexed queries reject an ineligible body. Keep geometry/exposure
    // current above so its first eligible step is indexed immediately, while
    // avoiding grid records that cannot produce an aim target or a hit.
    if (enemy.damageEligible !== false) indexEnemy(enemyBuckets, Y_BUCKETS, enemy);`;
if(filtered.replace(addition,'    indexEnemy(enemyBuckets, Y_BUCKETS, enemy);')!==original)throw Error('Rebuild pair differs beyond the reviewed insertion rule');
const dispatcher=`const bucketDiagnostic={mode:'baseline',samples:null};
${original.replace('function rebuildBuckets(','function rebuildBucketsBaseline(')}
${filtered.replace('function rebuildBuckets(','function rebuildBucketsFiltered(')}
function rebuildBuckets(){const start=bucketDiagnostic.samples?performance.now():0;
  const value=bucketDiagnostic.mode==='baseline'?rebuildBucketsBaseline():rebuildBucketsFiltered();
  if(bucketDiagnostic.samples)bucketDiagnostic.samples.push(performance.now()-start);return value;
}`;
const hooks=`
if(qaMode)globalThis.__bucketDiagnostic={
  mode(value){if(!['baseline','filtered'].includes(value))throw Error('Unknown mode');bucketDiagnostic.mode=value;rebuildBuckets();},
  stats(){return {clock:simulationTime,active:run.enemies.filter(e=>!e.dead&&!e.charmed).length,
    eligible:run.enemies.filter(e=>!e.dead&&!e.charmed&&e.damageEligible!==false).length,
    records:enemyBuckets.usedRecords,cells:enemyBuckets.reduce((n,b)=>n+b.length,0),
    squad:visibleSquadCount(run.player.troops,run.player.formationDensity),bullets:run.bullets.length,bossPhase:run.boss?.phase,renderQualityScale};},
  prepare(){qaFrozen=true;setupStressScene();qaFrozen=true;for(let i=0;i<180;i++)update(SIM_STEP);
    ambientTime=12;renderAlpha=1;accumulator=0;rebuildBuckets();return this.stats();},
  benchmark(n){const values=[];for(let i=0;i<n;i++){const start=performance.now();rebuildBuckets();values.push(performance.now()-start);}return values;},
  queries(){const hits=[];renderAlpha=1;return {contacts:run.bullets.map(b=>collectProjectileHits(enemyBuckets,Y_BUCKETS,b,engageWorldY,collisionPadding,hits,prepareProjectileSweep(sceneProjection,b,{})).map(h=>[h.enemy.id,h.t])),
    aim:squadLogicalSlots().map(slot=>[slot.index,findAimTarget(enemyBuckets,Y_BUCKETS,squadMuzzle(slot,false,0),engageWorldY)?.id??null])};},
  pixels(){ambientTime=12;renderAlpha=1;draw();return ctx.getImageData(0,0,canvas.width,canvas.height).data;},
  begin(){bucketDiagnostic.samples=[];qaFrozen=false;accumulator=0;},
  end(){qaFrozen=true;const value=bucketDiagnostic.samples;bucketDiagnostic.samples=null;return value;},
};`;
const served=source.replace(filtered,dispatcher)+hooks,sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const output=path.join(root,'docs/visual-audit/recovery-2026-12-07',`collision-index-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'runtime-manifest.json'),JSON.stringify({revision,sha256:snapshot.sha256,manifest:snapshot.manifest})+'\n');
const report={generatedAt:new Date().toISOString(),complete:false,acceptanceEligible:false,revision,baselineFunctionRevision,
  scope:'Same captured runtime in both modes; only exact production rebuild functions differ. Frozen direct-function timing and four6-second native4× samples are diagnostics, not release acceptance. No actors/render layers omitted.',
  sourceSha256:snapshot.sha256,servedGameSha256:sha(served),originalFunctionSha256:sha(original),filteredFunctionSha256:sha(filtered),
  toolSha256:sha(fs.readFileSync(fileURLToPath(import.meta.url))),lock,viewport:{width:1365,height:768},cpuThrottlingRate:4,
  checks:[],frozen:[],live:[],errors:[]};
const check=(name,pass,details=null)=>report.checks.push({name,pass:Boolean(pass),details});
const persist=()=>fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
persist();
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((request,response)=>{const file=decodeURIComponent(new URL(request.url,'http://localhost').pathname).replace(/^\/+/, '')||'index.html';const data=file==='src/game.js'?served:snapshot.read(file);response.writeHead(data?200:404,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});response.end(data||'Not in frozen runtime');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true,...(process.env.BLASTLINE_CHROMIUM_PATH?{executablePath:process.env.BLASTLINE_CHROMIUM_PATH}:{})});report.browser=browser.version();
  const browserCdp=await browser.newBrowserCDPSession();report.systemInfo=await browserCdp.send('SystemInfo.getInfo');
  const context=await browser.newContext({viewport:report.viewport,deviceScaleFactor:1});const page=await context.newPage();
  page.on('pageerror',error=>report.errors.push(error.stack||error.message));page.on('console',message=>{if(message.type()==='error')report.errors.push(`console:${message.text()}`);});
  page.on('requestfailed',request=>{if(request.failure()?.errorText!=='net::ERR_ABORTED')report.errors.push(`request:${request.url()}:${request.failure()?.errorText}`);});
  await installFrameProbe(page);await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
  await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');await page.click('#playBtn');
  report.contextAttributes=await page.locator('#game').evaluate(canvas=>canvas.getContext('2d').getContextAttributes());
  const cdp=await context.newCDPSession(page);await page.evaluate(()=>__bucketDiagnostic.prepare());
  const proof=await page.evaluate(()=>{
    __bucketDiagnostic.mode('baseline');const before=__bucketDiagnostic.stats(),queriesBefore=__bucketDiagnostic.queries(),a=__bucketDiagnostic.pixels();
    __bucketDiagnostic.mode('filtered');const after=__bucketDiagnostic.stats(),queriesAfter=__bucketDiagnostic.queries(),b=__bucketDiagnostic.pixels();
    let pixelsDifferent=0,maximumChannelDifference=0;for(let i=0;i<a.length;i+=4){let changed=false;for(let c=0;c<4;c++){const delta=Math.abs(a[i+c]-b[i+c]);if(delta)changed=true;maximumChannelDifference=Math.max(maximumChannelDifference,delta);}if(changed)pixelsDifferent++;}
    return {before,after,queriesBefore,queriesAfter,pixelsDifferent,maximumChannelDifference,pixelCount:a.length/4};
  });
  fs.writeFileSync(path.join(output,'frozen-queries.json'),JSON.stringify({before:proof.queriesBefore,after:proof.queriesAfter})+'\n');
  report.proof={before:proof.before,after:proof.after,pixelsDifferent:proof.pixelsDifferent,maximumChannelDifference:proof.maximumChannelDifference,pixelCount:proof.pixelCount,
    beforeQuerySha256:sha(JSON.stringify(proof.queriesBefore)),afterQuerySha256:sha(JSON.stringify(proof.queriesAfter))};
  check('frozenExactIndexedQueries',report.proof.beforeQuerySha256===report.proof.afterQuerySha256);
  check('frozenExactCanvasPixels',proof.pixelsDifferent===0,report.proof);
  check('frozenActorsUnchanged',proof.before.active===proof.after.active&&proof.before.squad===proof.after.squad&&proof.before.bullets===proof.after.bullets&&proof.after.bossPhase===3);
  check('onlyEligibleBodiesIndexed',proof.after.records===proof.after.eligible&&proof.after.records<proof.before.records,{before:proof.before,after:proof.after});
  await page.evaluate(()=>{const label=document.createElement('div');label.id='bucketLabel';label.textContent='DIAGNOSTIC · FROZEN SCENE · ALL ACTORS RETAINED';label.style.cssText='position:fixed;bottom:8px;left:8px;z-index:999999;padding:6px;background:#701b25;color:#fff;font:bold 11px system-ui';document.body.append(label);});
  await page.screenshot({path:path.join(output,'frozen-scene.png')});await page.evaluate(()=>document.querySelector('#bucketLabel').remove());persist();
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  for(const [index,mode]of ['baseline','filtered','filtered','baseline','baseline','filtered'].entries()){
    const raw=await page.evaluate(mode=>{__bucketDiagnostic.mode(mode);__bucketDiagnostic.benchmark(20);return {times:__bucketDiagnostic.benchmark(150),stats:__bucketDiagnostic.stats()};},mode);
    report.frozen.push({index,mode,measuredAt:new Date().toISOString(),stats:raw.stats,rebuild:summarizeIntervals(raw.times)});persist();
  }
  console.log(JSON.stringify({phase:'frozen-complete',output,checks:report.checks.map(({name,pass})=>({name,pass}))}));
  for(const [index,mode]of ['baseline','filtered','filtered','baseline'].entries()){
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});const initial=await page.evaluate(mode=>{__bucketDiagnostic.mode(mode);return __bucketDiagnostic.prepare();},mode);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await page.evaluate(()=>__bucketDiagnostic.begin());const startedAt=new Date().toISOString();
    const frames=await measureFrames(page,6000);const ending=await page.evaluate(()=>({rebuild:__bucketDiagnostic.end(),stats:__bucketDiagnostic.stats(),audio:__blastlineTest.audioAudit()}));
    report.live.push({index,mode,startedAt,endedAt:new Date().toISOString(),initial,final:ending.stats,frames,rebuild:summarizeIntervals(ending.rebuild),audio:ending.audio});
    check(`live:${index}:drawEveryCallback`,frames.renderedPerRaf>=.98,frames.renderedPerRaf);check(`live:${index}:fullPopulation`,frames.entities.enemies>=180&&frames.entities.squad>=60,frames.entities);
    // This fixture remains in a phase-three boss encounter. Some approved
    // getState snapshots omit the optional global simulationTime field; the
    // actual encounter clock is present and must advance in the measured span.
    check(`live:${index}:simulationAdvances`,frames.simulation.before.state==='boss'&&frames.simulation.after.state==='boss'&&
      frames.simulation.after.bossTime>frames.simulation.before.bossTime,{clock:'production bossTime',...frames.simulation});
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});await page.screenshot({path:path.join(output,`live-${index}-${mode}.png`)});persist();
    console.log(JSON.stringify({phase:'live-complete',index,mode,output,drawP95:frames.rendered.p95}));
  }
  report.complete=true;await context.close();
}catch(error){report.errors.push(error.stack||error.message);}
finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));report.pass=report.complete&&!report.errors.length&&report.checks.every(value=>value.pass);persist();}
console.log(JSON.stringify({output,complete:report.complete,pass:report.pass,errors:report.errors,frozen:report.frozen.map(({mode,rebuild,stats})=>({mode,p50:rebuild.p50,p95:rebuild.p95,stats})),live:report.live.map(({mode,frames,rebuild})=>({mode,drawP95:frames.rendered.p95,over50:frames.rendered.over50,rebuildP50:rebuild.p50,rebuildP95:rebuild.p95}))},null,2));
if(!report.pass)process.exitCode=1;
