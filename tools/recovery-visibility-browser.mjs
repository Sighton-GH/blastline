import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assessObservedKillVisibility} from './visibility-evidence.mjs';

const lock='/tmp/blastline-browser.lock';
if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1'){
  const result=spawnSync('flock',[lock,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  if(result.error)throw result.error;
  process.exit(result.status??1);
}
const ROOT=process.env.BLASTLINE_TEST_ROOT||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {captureRuntimeSnapshot,snapshotMatchesGitTree}=await import(pathToFileURL(path.join(ROOT,'tools/validation-snapshot.mjs')).href);
const {chromium}=await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href:'playwright');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),snapshot=captureRuntimeSnapshot(ROOT);
if(!snapshotMatchesGitTree(snapshot,execFileSync('git',['ls-tree','-r',revision],{cwd:ROOT,encoding:'utf8'})))throw Error('Commit the exact runtime before visibility validation');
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
  scope:'Immutable production runtime. Native Deploy starts real-time combat at a reproducible seed (Date.now fixed only; performance and simulation clocks untouched). No steering, upgrades, accelerated advance, invulnerability, or damage override during observation. This short opening observation is not a complete natural run. Gate approach is a separate labelled stationary fixture with actual GATE_LIBRARY labels. Hull exposure is a conservative screen bounding rectangle against visible DOM HUD rectangles, not an alpha-pixel silhouette test or a performance benchmark. Alpha and exact death records are read from the actual runtime; geometry is independently compared with current DOM rectangles. Previously this observer incorrectly substituted environment horizonFade for the different ordinary-enemy fade.',
  snapshot:{sha256:snapshot.sha256,matchesGitTree:true},lock,complete:false,runs:[],gates:[],checks:[],errors:[],requests:[],consoleErrors:[],httpErrors:[]};
const check=(name,pass,details=null)=>report.checks.push({name,pass:Boolean(pass),details});
const checkpoint=stage=>{report.stage=stage;fs.writeFileSync(path.join(OUTPUT,'visibility-report.json'),JSON.stringify(report,null,2)+'\n');};
checkpoint('starting');
try{
  for(const viewport of [{width:390,height:844},{width:1365,height:768},{width:844,height:390},{width:320,height:568}]){
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    await context.addInitScript(()=>{Date.now=()=>1796688004107;});
    const page=await context.newPage();
    page.on('pageerror',error=>report.errors.push({viewport,error:error.message}));
    page.on('requestfailed',request=>report.requests.push({viewport,url:request.url(),error:request.failure()?.errorText}));
    page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push({viewport,message:message.text()});});
    page.on('response',response=>{if(response.status()>=400)report.httpErrors.push({viewport,url:response.url(),status:response.status()});});
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`);
    await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
    await page.locator('#playBtn').click();
    await page.evaluate(async ({functions})=>{
      const projection=await import('/src/projection.mjs'),core=await import('/src/core.mjs');
      const W=innerWidth,H=innerHeight,sceneProjection=projection.createProjection(W,H);
      const gateVisual=new Function('sceneProjection','W','H','clamp','laneBounds','worldToScreen','projectedPixels','entryOpacity',`${functions.gateVisual};return gateVisual;`)(
        sceneProjection,W,H,core.clamp,core.laneBounds,(x,y)=>projection.projectGround(sceneProjection,x,y),projection.projectedPixels,projection.entryOpacity);
      const engageWorldY=__blastlineTest.visibilityAudit?.().engageWorldY??new Function('sceneProjection','ENGAGEMENT_Y','clamp',`let engageWorldY;${functions.refreshEngagementY};refreshEngagementY();return engageWorldY;`)(sceneProjection,core.ENGAGEMENT_Y,core.clamp);
      const q=__blastlineTest,seen=new Map(),deaths=[],frames=[];
      const selectors=['#hud','#floatingStats','#bossHud','#frenzyBadge','#comboBadge','#gateChoices'];
      const visibleRects=()=>selectors.map(selector=>{
        const element=document.querySelector(selector),style=getComputedStyle(element),r=element.getBoundingClientRect();
        return style.display!=='none'&&style.visibility!=='hidden'&&r.width&&r.height?{selector,left:r.left,right:r.right,top:r.top,bottom:r.bottom}:null;
      }).filter(Boolean);
      function exposure(rect,rects){
        if(!rect)return null;
        const overlaps=rects.filter(r=>r.left<rect.right&&r.right>rect.left&&r.top<rect.bottom&&r.bottom>rect.top);
        const left=Math.max(0,rect.left),right=Math.min(W,rect.right),top=Math.max(0,rect.top),bottom=Math.min(H,rect.bottom);
        const fullyClear=rect.left>=0&&rect.right<=W&&rect.top>=0&&rect.bottom<=H&&!overlaps.length;
        let exposed=fullyClear;
        if(!exposed&&left<right&&top<bottom){
          // Check the union of the actual DOM rectangles independently of the runtime partition.
          const cuts=[left,right,...overlaps.flatMap(r=>[Math.max(left,r.left),Math.min(right,r.right)])]
            .filter(x=>x>=left&&x<=right).sort((a,b)=>a-b);
          const ordered=overlaps.slice().sort((a,b)=>a.top-b.top);
          for(let i=1;i<cuts.length&&!exposed;i++){
            if(cuts[i]<=cuts[i-1])continue;
            const x=(cuts[i]+cuts[i-1])/2;
            let coveredTo=top;
            for(const r of ordered){
              if(x<=r.left||x>=r.right||r.bottom<=coveredTo)continue;
              if(r.top>coveredTo)break;
              coveredTo=r.bottom;
            }
            exposed=coveredTo<bottom;
          }
        }
        return {rect,overlaps,fullyClear,exposed};
      }
      const started=performance.now();let active=true,frame=0;
      function observe(now){
        if(!active)return;
        const state=q.getState(),audit=q.projectileAudit(),time=q.ambient(),rects=visibleRects();
        const liveById=new Map(state.sampleEnemies.map(enemy=>[enemy.id,enemy]));
        for(const enemy of audit.enemies){
          let record=seen.get(enemy.id);const {shape,alpha}=enemy;
          const visible=exposure(shape&&{left:shape.x-shape.radiusX,right:shape.x+shape.radiusX,top:shape.y-shape.radiusY,bottom:shape.y+shape.radiusY},rects);
          if(!record){record={id:enemy.id,type:enemy.type,firstSample:time,firstClear:null,firstOpaqueClear:null,firstEligible:null,liveFrames:0,fullyClearFrames:0};seen.set(enemy.id,record);}
          const live=liveById.get(enemy.id);if(live)record.lastFormation={formation:live.formation,hordeId:live.hordeId,hordeRow:live.hordeRow,speed:live.speed,lane:live.lane,x:live.x,y:live.y,hp:live.hp};
          if(!enemy.dead){
            record.liveFrames++;
            if(visible?.fullyClear){record.fullyClearFrames++;record.firstClear??=time;if(alpha>=.999)record.firstOpaqueClear??=time;}
            if((enemy.damageEligible??enemy.y>=engageWorldY)&&record.firstEligible===null)record.firstEligible={time,y:enemy.y,alpha,visible};
            record.lastLive={time,y:enemy.y,hp:enemy.hp,alpha,visible};
          }else if(!record.death){
            const exact=enemy.deathAudit||null;
            record.death={time,y:enemy.y,hp:enemy.hp,alpha,visible,exact,impactExposure:exposure(exact?.bounds,rects),splitParentId:enemy.splitParentId??null,splitSide:enemy.splitSide??null,visibleDrawFrames:enemy.visibleDrawFrames||0,observedClearSeconds:record.firstClear===null?0:Math.max(0,time-record.firstClear),observedOpaqueClearSeconds:record.firstOpaqueClear===null?0:Math.max(0,time-record.firstOpaqueClear)};
            deaths.push(record);
          }
        }
        if(frame++%15===0)frames.push({wallSeconds:(now-started)/1000,simulationTime:time,state:state.state,kills:state.kills,activeEnemies:state.activeEnemies,occluders:rects,gateCount:state.gates.length});
        requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
      globalThis.__visibilityObserver={stop(){active=false;return {engageWorldY,profile:sceneProjection.profile.name,state:q.getState(),audit:q.visibilityAudit(),clocks:q.clockAudit(),deaths,seen:[...seen.values()],frames};},gateVisual,visibleRects};
    },{functions});
    const shots=[];
    for(const second of [2,4,7,10]){
      await page.waitForTimeout((second-(shots.at(-1)?.second||0))*1000);
      const file=`${viewport.width}x${viewport.height}-natural-${String(second).padStart(2,'0')}s.webp`;
      await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:88});
      shots.push({second,file,state:await page.evaluate(()=>({time:__blastlineTest.ambient(),...__blastlineTest.getState()}))});
    }
    const observation=await page.evaluate(()=>__visibilityObserver.stop());
    observation.killVisibility=assessObservedKillVisibility(observation);
    report.runs.push({viewport,shots,...observation});
    const key=`${viewport.width}x${viewport.height}`;
    check(`${key}:actualDeathsObserved`,observation.deaths.length>0,{kills:observation.state.kills,observedDeaths:observation.deaths.length});
    check(`${key}:eligibleBodiesExposed`,observation.seen.filter(enemy=>enemy.firstEligible).every(enemy=>enemy.firstEligible.alpha>0&&enemy.firstEligible.visible?.exposed));
    check(`${key}:completeUniqueKillRecords`,observation.killVisibility.complete,{kills:observation.state.kills,auditedKills:observation.killVisibility.kills.length,killVizKills:observation.audit.killViz?.kills});
    check(`${key}:nonkillRemovalsRemainExplained`,!observation.killVisibility.unexplainedRemovals.length,observation.killVisibility.removals);
    check(`${key}:observedBodiesExposedOnImpact`,observation.killVisibility.observedBodiesExposed);
    check(`${key}:exactKillEventsExposed`,observation.killVisibility.eventsExposed);
    check(`${key}:noConcealedKills`,observation.audit.killViz?.hidden===0,observation.audit.killViz);
    // Report undrawn children and short visible lifetimes explicitly. No frame
    // counter is relabelled as a natural-play or subjective-quality pass.
    checkpoint(`observed-${viewport.width}x${viewport.height}`);
    console.log(JSON.stringify({viewport,kills:observation.state.kills,observedDeaths:observation.deaths.length,concealedKills:observation.killVisibility.kills.filter(r=>!r.death.impactExposure?.exposed).length}));
    if(viewport.width===390||viewport.width===1365){
      await page.evaluate(()=>__blastlineTest.freeze());
      const rows=await page.evaluate(async()=>{
        const {GATE_LIBRARY}=await import('/src/core.mjs'),q=__blastlineTest,ctx=document.querySelector('#game').getContext('2d'),original=ctx.fillText;
        const rows=[];let calls=[];
        ctx.fillText=function(text,x,y,...rest){calls.push({text:String(text),x,y,font:this.font,width:this.measureText(text).width,strokeWidth:this.lineWidth,alpha:this.globalAlpha});return original.call(this,text,x,y,...rest);};
        try{
          for(const y of [.16,.30,.45,.55,.65,.75])for(let i=0;i<GATE_LIBRARY.length;i+=2){
            const definitions=[GATE_LIBRARY[i],GATE_LIBRARY[(i+1)%GATE_LIBRARY.length]];
            q.combatFixture();q.setGateEncounter(definitions.map(g=>({...g,text:g.title})),y,1);calls=[];q.drawAtInterpolation(1);
            const gates=q.getState().gates.map(g=>{
              const visual=__visibilityObserver.gateVisual({...g,encounter:{y,resolved:false}});
              const postWidth=visual.width*.15,panelLeft=visual.left.x+postWidth*1.22,panelRight=visual.right.x-postWidth*1.22;
              // Read all actual canvas text, then associate by the sign's
              // measured centre. No old full-title filter can erase shorthand.
              const painted=calls.filter(call=>Math.abs(call.x-visual.center.x)<1e-7&&call.y>visual.topY&&call.y<visual.deckY);
              return{id:g.id,lane:g.lane,title:g.text,centerX:visual.center.x,worldY:y,laneWidth:visual.width,panelHeight:visual.panelHeight,frameTop:visual.topY,deckY:visual.deckY,panelLeft,panelRight,painted};
            });
            const panel=document.querySelector('#gateChoices'),bounds=panel.getBoundingClientRect();
            const cards=[...panel.querySelectorAll('.gate-choice')].map(card=>({lane:Number(card.dataset.lane),label:card.querySelector('strong')?.textContent,effects:[...card.querySelectorAll('span')].map(span=>span.textContent)}));
            rows.push({y,gates,calls:[...calls],panel:{hidden:panel.hidden,visible:getComputedStyle(panel).display!=='none',text:panel.textContent,cards,neutral:panel.querySelector('.gate-choice-neutral')?.textContent,bounds:{left:bounds.left,right:bounds.right,top:bounds.top,bottom:bounds.bottom},scrollWidth:panel.scrollWidth,clientWidth:panel.clientWidth}});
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
      for(const [index,row]of rows.entries()){
        const key=`${viewport.width}x${viewport.height}:gate-row${index}`;
        check(`${key}:visibleFullChoicePanel`,!row.panel.hidden&&row.panel.visible&&row.panel.bounds.left>=0&&row.panel.bounds.right<=viewport.width&&row.panel.bounds.top>=0&&row.panel.bounds.bottom<=viewport.height&&row.panel.scrollWidth<=row.panel.clientWidth+1);
        check(`${key}:completeEffectsAndNeutral`,row.gates.every(gate=>JSON.stringify(row.panel.cards.find(card=>card.lane===gate.lane)?.effects)===JSON.stringify(gate.title.split(' / ')))&&row.panel.neutral?.includes('NO CHANGE'));
        check(`${key}:actualPaintedSigns`,row.gates.every(gate=>gate.painted.length===gate.title.split(' / ').length));
        check(`${key}:paintedSignsWithinPanels`,row.gates.every(gate=>gate.painted.every(call=>call.x-call.width/2-call.strokeWidth/2>=gate.panelLeft-1e-7&&call.x+call.width/2+call.strokeWidth/2<=gate.panelRight+1e-7)));
      }
      checkpoint(`gates-${viewport.width}x${viewport.height}`);
    }
    await context.close();
  }
  report.complete=true;
}finally{
  report.snapshot.changedFilesAfterCapture=snapshot.changedFiles();
  report.pass=report.complete&&report.checks.every(value=>value.pass)&&![report.errors,report.requests,report.consoleErrors,report.httpErrors].some(values=>values.length);
  checkpoint(report.complete?'complete':'interrupted');
  await browser.close();await new Promise(resolve=>server.close(resolve));console.log(JSON.stringify({output:OUTPUT,errors:report.errors.length,requests:report.requests.length}));
}
if(!report.pass)process.exitCode=1;
