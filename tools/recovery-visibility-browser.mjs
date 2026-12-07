import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {captureRuntimeSnapshot,snapshotMatchesGitTree}=await import(pathToFileURL(path.join(ROOT,'tools/validation-snapshot.mjs')).href);
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),snapshot=captureRuntimeSnapshot(ROOT);
const label=process.env.BLASTLINE_VISIBILITY_LABEL||'diagnostic';
const OUTPUT=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`visibility-${label}-${new Date().toISOString().replace(/[:.]/g,'-')}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});
fs.writeFileSync(path.join(OUTPUT,'runtime-manifest.json'),JSON.stringify(snapshot.manifest,null,2)+'\n');
const source=snapshot.read('src/game.js').toString();
const functions=Object.fromEntries(['gateVisual','refreshEngagementY'].map(name=>[name,source.match(new RegExp(`function ${name}\\([^]*?\\n}`))[0]]));
const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://local').pathname.slice(1)||'index.html'),bytes=snapshot.read(name);
  if(!bytes){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':/\.m?js$/.test(name)?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const report={revision,label,browser:await browser.version(),toolSha256:crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  scope:'Immutable production runtime. Native Deploy starts real-time combat at a reproducible seed (Date.now fixed only; performance and simulation clocks untouched). No steering, upgrades, accelerated advance, invulnerability, or damage override during observation. Gate approach is a separate labelled stationary fixture with actual GATE_LIBRARY labels. Hull exposure is a conservative screen bounding rectangle against visible DOM HUD rectangles, not an alpha-pixel silhouette test or a performance benchmark.',
  snapshot:{sha256:snapshot.sha256,matchesGitTree:snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r','HEAD'],{cwd:ROOT,encoding:'utf8'}))},complete:false,runs:[],gates:[],errors:[],requests:[]};
const checkpoint=stage=>{report.stage=stage;fs.writeFileSync(path.join(OUTPUT,'visibility-report.json'),JSON.stringify(report,null,2)+'\n');};
checkpoint('starting');
try{
  for(const viewport of [{width:390,height:844},{width:1365,height:768},{width:844,height:390},{width:320,height:568}]){
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    await context.addInitScript(()=>{Date.now=()=>1796688004107;});
    const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push({viewport,error:error.message}));
    page.on('requestfailed',request=>report.requests.push({viewport,url:request.url(),error:request.failure()?.errorText}));
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
    await page.locator('#playBtn').click();
    await page.evaluate(async ({functions})=>{
      const projection=await import('/src/projection.mjs'),core=await import('/src/core.mjs');
      const W=innerWidth,H=innerHeight,sceneProjection=projection.createProjection(W,H);
      const gateVisual=new Function('sceneProjection','W','H','clamp','laneBounds','worldToScreen','projectedPixels','horizonFade',`${functions.gateVisual};return gateVisual;`)(
        sceneProjection,W,H,core.clamp,core.laneBounds,(x,y)=>projection.projectGround(sceneProjection,x,y),projection.projectedPixels,projection.horizonFade);
      const engageWorldY=__blastlineTest.visibilityAudit?.().engageWorldY??new Function('sceneProjection','ENGAGEMENT_Y','clamp',`let engageWorldY;${functions.refreshEngagementY};refreshEngagementY();return engageWorldY;`)(sceneProjection,core.ENGAGEMENT_Y,core.clamp);
      const q=__blastlineTest,seen=new Map(),deaths=[],frames=[];
      const selectors=['#hud','#floatingStats','#bossHud','#frenzyBadge'];
      const visibleRects=()=>selectors.map(selector=>{
        const element=document.querySelector(selector),style=getComputedStyle(element),r=element.getBoundingClientRect();
        return style.display!=='none'&&style.visibility!=='hidden'&&r.width&&r.height?{selector,left:r.left,right:r.right,top:r.top,bottom:r.bottom}:null;
      }).filter(Boolean);
      function exposure(shape,rects){
        if(!shape)return null;
        const rect={left:shape.x-shape.radiusX,right:shape.x+shape.radiusX,top:shape.y-shape.radiusY,bottom:shape.y+shape.radiusY};
        const overlaps=rects.filter(r=>r.left<rect.right&&r.right>rect.left&&r.top<rect.bottom&&r.bottom>rect.top);
        return {rect,overlaps,fullyClear:rect.left>=0&&rect.right<=W&&rect.top>=0&&rect.bottom<=H&&!overlaps.length};
      }
      const started=performance.now();let active=true,frame=0;
      function observe(now){
        if(!active)return;
        const state=q.getState(),audit=q.projectileAudit(),time=q.ambient(),rects=visibleRects();
        const liveById=new Map(state.sampleEnemies.map(enemy=>[enemy.id,enemy]));
        for(const enemy of audit.enemies){
          let record=seen.get(enemy.id);const visible=exposure(enemy.shape,rects),alpha=projection.horizonFade(sceneProjection,enemy.y);
          if(!record){record={id:enemy.id,type:enemy.type,firstSample:time,firstClear:null,firstOpaqueClear:null,firstEligible:null,liveFrames:0,fullyClearFrames:0};seen.set(enemy.id,record);}
          const live=liveById.get(enemy.id);if(live)record.lastFormation={formation:live.formation,hordeId:live.hordeId,hordeRow:live.hordeRow,speed:live.speed,lane:live.lane,x:live.x,y:live.y,hp:live.hp};
          if(!enemy.dead){
            record.liveFrames++;
            if(visible?.fullyClear){record.fullyClearFrames++;record.firstClear??=time;if(alpha>=.999)record.firstOpaqueClear??=time;}
            if((enemy.damageEligible??enemy.y>=engageWorldY)&&record.firstEligible===null)record.firstEligible={time,y:enemy.y,alpha,visible};
            record.lastLive={time,y:enemy.y,hp:enemy.hp,alpha,visible};
          }else if(!record.death){
            record.death={time,y:enemy.y,hp:enemy.hp,alpha,visible,observedClearSeconds:record.firstClear===null?0:Math.max(0,time-record.firstClear),observedOpaqueClearSeconds:record.firstOpaqueClear===null?0:Math.max(0,time-record.firstOpaqueClear)};
            deaths.push(record);
          }
        }
        if(frame++%15===0)frames.push({wallSeconds:(now-started)/1000,simulationTime:time,state:state.state,kills:state.kills,activeEnemies:state.activeEnemies,occluders:rects,gateCount:state.gates.length});
        requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
      globalThis.__visibilityObserver={stop(){active=false;return {engageWorldY,profile:sceneProjection.profile.name,state:q.getState(),deaths,seen:[...seen.values()],frames};},gateVisual,visibleRects};
    },{functions});
    const shots=[];
    for(const second of [2,4,7,10]){
      await page.waitForTimeout((second-(shots.at(-1)?.second||0))*1000);
      const file=`${viewport.width}x${viewport.height}-natural-${String(second).padStart(2,'0')}s.webp`;
      await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:88});
      shots.push({second,file,state:await page.evaluate(()=>({time:__blastlineTest.ambient(),...__blastlineTest.getState()}))});
    }
    const observation=await page.evaluate(()=>__visibilityObserver.stop());
    report.runs.push({viewport,shots,...observation});
    checkpoint(`observed-${viewport.width}x${viewport.height}`);
    console.log(JSON.stringify({viewport,kills:observation.state.kills,observedDeaths:observation.deaths.length,unclearDeaths:observation.deaths.filter(r=>!r.death.visible?.fullyClear).length,fadedDeaths:observation.deaths.filter(r=>r.death.alpha<.999).length}));
    if(viewport.width===390||viewport.width===1365){
      await page.evaluate(()=>__blastlineTest.freeze());
      const rows=await page.evaluate(async()=>{
        const {GATE_LIBRARY}=await import('/src/core.mjs'),q=__blastlineTest,ctx=document.querySelector('#game').getContext('2d'),original=ctx.fillText;
        const rows=[],parts=new Set(GATE_LIBRARY.flatMap(g=>g.title.split(' / ')));let calls=[];
        ctx.fillText=function(text,x,y,...rest){if(parts.has(text))calls.push({text,x,y,font:this.font,width:this.measureText(text).width});return original.call(this,text,x,y,...rest);};
        try{
          for(const y of [.16,.30,.45,.55,.65,.75])for(let i=0;i<GATE_LIBRARY.length;i+=2){
            const definitions=[GATE_LIBRARY[i],GATE_LIBRARY[(i+1)%GATE_LIBRARY.length]];
            q.combatFixture();q.setGateEncounter(definitions.map(g=>({...g,text:g.title})),y,1);calls=[];q.drawAtInterpolation(1);
            const gates=q.getState().gates.map(g=>{const visual=__visibilityObserver.gateVisual({...g,encounter:{y,resolved:false}});return{id:g.id,lane:g.lane,title:g.text,centerX:visual.center.x,worldY:y,laneWidth:visual.width,panelHeight:visual.panelHeight,frameTop:visual.topY,deckY:visual.deckY,frameWidth:visual.width*.76,textLimit:visual.width*.34};});
            rows.push({y,gates,calls:[...calls]});
          }
        }finally{ctx.fillText=original;}
        return rows;
      });
      const pictures=[];
      for(const y of [.55,.75]){
        await page.evaluate(async y=>{const {GATE_LIBRARY}=await import('/src/core.mjs');__blastlineTest.combatFixture();__blastlineTest.setGateEncounter(GATE_LIBRARY.filter(g=>['rapid-ranks','overclock'].includes(g.id)).map(g=>({...g,text:g.title})),y,1);__blastlineTest.drawAtInterpolation(1);},y);
        const file=`${viewport.width}-real-gates-y${y}.webp`;await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:90});pictures.push({y,file});
      }
      report.gates.push({viewport,rows,pictures});
      checkpoint(`gates-${viewport.width}x${viewport.height}`);
    }
    await context.close();
  }
  report.complete=true;
}finally{
  report.snapshot.changedFilesAfterCapture=snapshot.changedFiles();
  checkpoint(report.complete?'complete':'interrupted');
  await browser.close();await new Promise(resolve=>server.close(resolve));console.log(JSON.stringify({output:OUTPUT,errors:report.errors.length,requests:report.requests.length}));
}
if(report.errors.length||report.requests.length)process.exitCode=1;
