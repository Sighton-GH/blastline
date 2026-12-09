import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const ROOT = process.env.BLASTLINE_TEST_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lock=process.env.BLASTLINE_BROWSER_LOCK || path.resolve(ROOT, '..', 'browser-validation.lock');
if(process.env.BLASTLINE_BROWSER_LOCK_HELD!=='1'){
  const result=spawnSync('flock',[lock,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,BLASTLINE_BROWSER_LOCK_HELD:'1'}});
  if(result.error)throw result.error;
  process.exit(result.status??1);
}

const { captureRuntimeSnapshot, snapshotMatchesGitTree } = await import(pathToFileURL(path.join(ROOT,'tools/validation-snapshot.mjs')).href);
const { chromium } = await import(process.env.BLASTLINE_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.BLASTLINE_PLAYWRIGHT_MODULE).href : 'playwright');
const revision = execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
const snapshot=captureRuntimeSnapshot(ROOT);
const tree=execFileSync('git',['ls-tree','-r','HEAD'],{cwd:ROOT,encoding:'utf8'});
if(!snapshotMatchesGitTree(snapshot,tree))throw Error('Combat audit requires a committed immutable runtime snapshot');
const sources=Object.fromEntries(Object.entries(snapshot.manifest).filter(([file])=>file.startsWith('src/')||file==='index.html'||file==='styles.css')
  .map(([file,metadata])=>[file,metadata.sha256]));
const stamp = new Date().toISOString().replace(/[:.]/g,'-');
const OUTPUT=path.join(ROOT,'docs/visual-audit/recovery-2026-12-07',`combat-${stamp}-${revision.slice(0,12)}`);
fs.mkdirSync(OUTPUT,{recursive:true});
fs.writeFileSync(path.join(OUTPUT,'runtime-manifest.json'),JSON.stringify(snapshot.manifest,null,2)+'\n');
const MIME={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(ROOT,pathname==='/'?'index.html':pathname.replace(/^\//,''));
  if(!file.startsWith(ROOT+path.sep)){res.writeHead(403).end();return;}
  const data=snapshot.read(path.relative(ROOT,file));
  if(!data){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,executablePath:process.env.BLASTLINE_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const report={revision,sources,runtimeSnapshot:{sha256:snapshot.sha256,capturedAt:snapshot.capturedAt,matchesGitTree:snapshotMatchesGitTree(snapshot,tree)},browser:await browser.version(),startedAt:new Date().toISOString(),
  scope:'Real Chromium DOM controls and labelled deterministic combat fixtures; these are not complete natural-run or performance acceptance.',complete:false,lock,checks:[],consoleErrors:[],failedRequests:[],httpErrors:[],runnerErrors:[],captures:[]};
async function check(name,fn){try{const details=await fn();report.checks.push({name,pass:true,details});console.log(`PASS ${name}`);}
  catch(error){report.checks.push({name,pass:false,error:error.stack});console.log(`FAIL ${name}: ${error.message}`);}}
async function capture(page,name){const file=`${name}.webp`;await page.screenshot({path:path.join(OUTPUT,file),type:'webp',quality:84});report.captures.push(file);}

try {
  for(const [label,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:1365,height:768}]]) {
    const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:true});
    const page=await context.newPage();
    page.on('pageerror',error=>report.consoleErrors.push(`${label}: ${error.message}`));
    page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(`${label}: ${message.text()}`);});
    page.on('requestfailed',request=>{if(request.failure()?.errorText!=='net::ERR_ABORTED')report.failedRequests.push({label,url:request.url(),error:request.failure()?.errorText});});
    page.on('response',response=>{if(response.status()>=400)report.httpErrors.push({label,url:response.url(),status:response.status()});});
    await page.goto(`http://127.0.0.1:${server.address().port}/?qa=1`,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>globalThis.__blastlineTest?.getState().assetsReady==='true');
    await check(`${label}:natural keyboard, pointer, pause and resume`,async()=>{
      await page.locator('#playBtn').click();
      await page.keyboard.down('ArrowLeft');await page.waitForTimeout(260);await page.keyboard.up('ArrowLeft');
      const left=await page.evaluate(()=>__blastlineTest.getState().playerX);
      await page.mouse.move(viewport.width*.80,viewport.height*.67);await page.waitForTimeout(320);
      const right=await page.evaluate(()=>__blastlineTest.getState().playerX);
      assert.ok(left<-.05);assert.ok(right>left+.05);
      await page.locator('#pauseBtn').click();
      const paused=await page.evaluate(()=>({state:__blastlineTest.getState().state,time:__blastlineTest.ambient()}));
      await page.waitForTimeout(160);
      const stopped=await page.evaluate(()=>__blastlineTest.ambient());
      assert.equal(paused.state,'paused');assert.equal(stopped,paused.time);
      await page.locator('#resumeBtn').click();
      assert.equal(await page.evaluate(()=>__blastlineTest.getState().state),'playing');
      await capture(page,`${label}-natural-controls`);
      return {left,right,pausedSimulationTime:paused.time};
    });
    await check(`${label}:releasing a steering key after a modifier change stops steering`,async()=>{
      // Start from the centre without an active pointer or a retained hover target.
      await page.evaluate(()=>__blastlineTest.reset(391,'veteran'));
      await page.keyboard.down('a');
      await page.waitForFunction(()=>__blastlineTest.getState().targetX < -.09);
      await page.keyboard.down('Shift');
      await page.keyboard.up('A');
      await page.keyboard.up('Shift');
      const released=await page.evaluate(()=>__blastlineTest.getState().targetX);
      await page.waitForTimeout(200);
      const settled=await page.evaluate(()=>__blastlineTest.getState().targetX);
      assert.equal(settled,released);
      return {released,settled};
    });
    await check(`${label}:a second touch neither steals nor ends active steering`,async()=>{
      const cdp=await context.newCDPSession(page);
      const y=Math.round(viewport.height*.68);
      const steeringWidth=await page.evaluate(async()=>{
        const {createProjection,roadHalfWidth}=await import('/src/projection.mjs');
        return roadHalfWidth(createProjection(innerWidth,innerHeight),.9);
      });
      const touch=(id,laneX)=>({id,x:Math.round(viewport.width/2+steeringWidth*laneX),y});
      const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      const target=()=>page.evaluate(()=>__blastlineTest.getState().targetX);
      try {
        await send('touchStart',[touch(1,-.22)]);
        const initial=await target();
        await send('touchStart',[touch(1,-.22),touch(2,.74)]);
        const afterExtra=await target();
        await send('touchEnd',[touch(1,-.22)]);
        await send('touchMove',[touch(1,.22)]);
        const continued=await target();
        await send('touchEnd',[]);
        assert.ok(initial < -.1);
        assert.equal(afterExtra,initial);
        assert.ok(continued > .1);
        return {initial,afterExtra,continued};
      } finally {
        await send('touchCancel',[]).catch(()=>{});
        await cdp.detach();
      }
    });
    await check(`${label}:fixture visible tracers at zero, half and full interpolation`,async()=>{
      const results=await page.evaluate(async()=>{
        const {createProjection}=await import('/src/projection.mjs');
        const {projectileRenderGeometry}=await import('/src/projectile-render.mjs');
        const q=__blastlineTest,projection=createProjection(innerWidth,innerHeight);
        const bullet={x:.18,y:.6,previousX:.18,previousY:.6+1/60,vx:0,vy:-1,age:.4,kind:'ordnance',radius:.01};
        const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');
        const read=(x,y)=>{
          const dpr=canvas.width/innerWidth;
          return Array.from(ctx.getImageData(Math.round(x*dpr)-1,Math.round(y*dpr)-1,3,3).data);
        };
        return [0,.5,1].map(alpha=>{
          const geometry=projectileRenderGeometry(projection,bullet,alpha);
          const x=(geometry.head.x+geometry.tail.x)/2,y=(geometry.head.y+geometry.tail.y)/2;
          q.combatFixture();q.drawAtInterpolation(alpha);const before=read(x,y);
          q.combatFixture({bullets:[bullet]});q.drawAtInterpolation(alpha);const after=read(x,y);
          let strongestRedGain=0;for(let i=0;i<after.length;i+=4)strongestRedGain=Math.max(strongestRedGain,after[i]-before[i]);
          return {alpha,strongestRedGain,trailLength:Math.hypot(geometry.head.x-geometry.tail.x,geometry.head.y-geometry.tail.y),coreRadius:geometry.radius};
        });
      });
      for(const result of results){assert.ok(result.trailLength>1);assert.ok(result.strongestRedGain>20,`tracer at alpha=${result.alpha} has no visible pixels`);}
      await capture(page,`${label}-ordnance-tracer`);return results;
    });
    await check(`${label}:fixture kinetic damage, shield and near miss`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({enemies:[{x:0,y:.5,hp:10,shield:2}],bullets:[{x:0,y:.7,power:5,radius:.01}]});
        q.advance(.24);const hit=q.projectileAudit();
        const bounds=q.combatFixture({enemies:[{x:0,y:.5,hp:10,shield:2}]}).enemies[0].bounds;
        const missX=bounds.maxX+.02;
        q.combatFixture({enemies:[{x:0,y:.5,hp:10,shield:2}],bullets:[{x:missX,y:.7,power:5,radius:.01}]});
        q.advance(.4);const miss=q.projectileAudit();
        return {hit:hit.enemies[0],miss:miss.enemies[0],missX,bodyRightBound:bounds.maxX};
      });
      assert.equal(result.hit.hp,7);assert.equal(result.hit.shield,0);
      assert.equal(result.miss.hp,10);assert.equal(result.miss.shield,2);
      return result;
    });
    await check(`${label}:fixture ordinary torso and vehicle armour above feet take real damage`,async()=>{
      const results=await page.evaluate(async()=>{
        const {createProjection}=await import('/src/projection.mjs');
        const {unprojectGround}=await import('/src/projectiles.mjs');
        const q=__blastlineTest,p=createProjection(innerWidth,innerHeight);
        return ['grunt','shield','heavy','transport','technical'].map(type=>{
          const before=q.combatFixture({enemies:[{type,x:0,y:.75,hp:100,maxHp:100,shield:0}]});
          const shape=before.enemies[0].shape,origin=unprojectGround(p,shape.x,shape.y-shape.radiusY*.2);
          q.combatFixture({enemies:[{type,x:0,y:.75,hp:100,maxHp:100,shield:0}],bullets:[{x:origin.x,y:origin.y,vx:0,vy:-.15,power:10}]});
          q.advance(.18);q.drawAtInterpolation(1);
          return {type,origin,hp:q.projectileAudit().enemies[0].hp};
        });
      });
      for(const result of results){assert.ok(result.origin.y<.75);assert.equal(result.hp,90,`${result.type} visible hull takes 10 damage`);}
      await capture(page,`${label}-vehicle-hull-impact`);
      await page.evaluate(async()=>{
        const {createProjection}=await import('/src/projection.mjs');const {unprojectGround}=await import('/src/projectiles.mjs');
        const q=__blastlineTest,p=createProjection(innerWidth,innerHeight),shape=q.combatFixture({enemies:[{x:0,y:.75,hp:100,maxHp:100,shield:0}]}).enemies[0].shape;
        const origin=unprojectGround(p,shape.x,shape.y-shape.radiusY*.2);
        q.combatFixture({enemies:[{x:0,y:.75,hp:100,maxHp:100,shield:0}],bullets:[{x:origin.x,y:origin.y,vx:0,vy:-.15,power:10}]});
        q.advance(1/60);q.drawAtInterpolation(1);
      });
      await capture(page,`${label}-torso-impact`);return results;
    });
    await check(`${label}:fixture large hostile shell actually damages the squad`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({player:{troops:14,plates:0,platesMax:0,armor:0,protectedFor:0,x:0,targetX:0},hostile:[{x:0,y:.7,vx:0,vy:2,damage:2,radius:.17,kind:'hazard'}]});
        q.advance(.12);return {state:q.getState(),audit:q.projectileAudit()};
      });
      assert.equal(result.state.troops,12);
      assert.equal(result.audit.hostile.filter(b=>!b.dead).length,0);
      return {troops:result.state.troops,liveHostiles:result.audit.hostile.filter(b=>!b.dead).length};
    });
    await check(`${label}:fixture frame-aligned hostile and converted-vehicle muzzles`,async()=>{
      const results=await page.evaluate(()=>{
        const q=__blastlineTest,rows=[];
        for(const type of ['grunt','shield','heavy','technical'])for(let frame=0;frame<4;frame++){
          q.combatFixture({enemies:[{type,x:0,y:.75,bob:0,hp:100,maxHp:100}]});
          q.advance(frame/(type==='heavy'?6:8));q.warnLane(1,'demolition',.001,0);q.advance(1/60);
          const a=q.projectileAudit(),shot=a.hostile.find(b=>b.kind==='hazard'),muzzle=a.enemies[0].muzzle;
          rows.push({type,frame,kind:'hostile',origin:shot?{x:shot.originX,y:shot.originY}:null,muzzle});
        }
        return rows;
      });
      for(const row of results){assert.ok(row.origin);assert.ok(Math.hypot(row.origin.x-row.muzzle.x,row.origin.y-row.muzzle.y)<1e-10);}
      await page.evaluate(()=>__blastlineTest.drawAtInterpolation(1));
      await capture(page,`${label}-technical-muzzle`);
      for(const type of ['technical','transport']){
        const row=await page.evaluate(type=>{
          const q=__blastlineTest;
          q.combatFixture({enemies:[{type,x:0,y:.8,bob:0,hp:100,maxHp:100,charmed:true,charmedUntil:99,charmedShot:0},
            {type:'grunt',x:0,y:.35,hp:100,maxHp:100}]});
          q.advance(1/60);q.drawAtInterpolation(1);
          const a=q.projectileAudit(),shot=a.bullets.find(b=>b.kind==='ally');
          return {type,kind:'ally',origin:shot?{x:shot.originX,y:shot.originY}:null,muzzle:a.enemies[0].muzzle,shot};
        },type);
        assert.ok(row.origin);assert.ok(Math.hypot(row.origin.x-row.muzzle.x,row.origin.y-row.muzzle.y)<1e-10);
        assert.ok(row.shot.vy<0);results.push(row);
        await capture(page,`${label}-converted-${type}-muzzle`);
      }
      return results;
    });
    await check(`${label}:fixture reverse ricochet lifetime`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;q.combatFixture({bullets:[{x:0,y:.55,vx:0,vy:1,lastHitId:7}]});
        q.advance(1.1);return q.projectileAudit().bullets;
      });
      assert.equal(result.length,0);return {remaining:result.length};
    });
    await check(`${label}:fixture saturated 1920 rounds complete without starvation`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({player:{troops:120,veterans:120,projectiles:6,formationDensity:4,bulletSpeed:2.4,fireRate:40}});
        q.setFrenzy(6);const emitted=q.fireNow(2);const initial=q.projectileAudit();
        const counts=[];for(let i=0;i<240;i++){q.advance(1/60);counts.push(q.projectileAudit().bullets.length);}
        const done=q.projectileAudit();
        return {emitted,initialCount:initial.bullets.length,initialPending:initial.pending,peak:Math.max(...counts),
          shotsEmitted:done.shotsEmitted,completedVolleys:done.completedVolleys,pending:done.pending,remaining:done.bullets.length};
      });
      assert.deepEqual(result.emitted,[960,32]);assert.ok(result.initialPending);
      assert.equal(result.shotsEmitted,1920);assert.equal(result.completedVolleys,2);
      assert.equal(result.pending,null);assert.equal(result.remaining,0);assert.ok(result.peak<=1000);
      return result;
    });
    await check(`${label}:fixture adjacent fire-rate upgrades change delivered cadence`,async()=>{
      const results=await page.evaluate(()=>[5.2,5.6,6.0,6.4].map(fireRate=>{
        const q=__blastlineTest;q.combatFixture({autoFire:true,player:{troops:1,fireRate,bulletSpeed:2.4}});
        q.advance(10);const a=q.projectileAudit();return {fireRate,volleys:a.completedVolleys,rounds:a.shotsEmitted};
      }));
      for(let i=1;i<results.length;i++)assert.ok(results[i].volleys>=results[i-1].volleys+3);
      return results;
    });
    await check(`${label}:fixture boss missile follows the warned lane`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({boss:{x:0,y:.725,previousX:0,previousY:.725,hp:1e6,maxHp:1e6,attackTimer:1e6}});
        q.warnLane(0,'demolition',.1);q.advance(.12);
        const shot=q.projectileAudit().hostile.find(b=>b.kind==='hazard');
        if(!shot)return {shot:null};
        return {shot,crossingX:shot.x+shot.vx*((.885-shot.y)/shot.vy)};
      });
      assert.ok(result.shot);assert.ok(Math.abs(result.crossingX+.58)<1e-8);
      return result;
    });
    await check(`${label}:fixture boss visible hull takes real damage above its feet`,async()=>{
      const result=await page.evaluate(async()=>{
        const {createProjection}=await import('/src/projection.mjs');
        const {unprojectGround}=await import('/src/projectiles.mjs');
        const q=__blastlineTest;
        const boss={x:0,y:.75,previousX:0,previousY:.75,hp:1000,maxHp:1000,dmgGate:1,attackTimer:1e6};
        const initial=q.combatFixture({boss});
        const shape=initial.boss.shape;
        const p=unprojectGround(createProjection(innerWidth,innerHeight),shape.x,shape.y+shape.radiusY+4);
        q.combatFixture({boss,bullets:[{x:p.x,y:p.y,vx:0,vy:-2,power:10,radius:.01}]});
        q.advance(.15);return {start:p,boss:q.projectileAudit().boss};
      });
      assert.ok(result.start.y<.75);assert.equal(result.boss.hp,990);
      return result;
    });
    await check(`${label}:fixture pooled enemies return without stale charm`,async()=>{
      const result=await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({enemies:[{type:'reflector',x:0,y:.5,charmed:true,charmedUntil:100,reflectedOnce:true,elite:'stale'}]});
        return q.combatFixture({enemies:[{type:'grunt',x:0,y:.5}]}).enemies[0];
      });
      assert.equal(result.charmed,false);assert.equal(result.type,'grunt');return result;
    });
    await check(`${label}:genuine ordered massive-shell motion frames`,async()=>{
      await page.evaluate(()=>{
        const q=__blastlineTest;
        q.combatFixture({player:{x:.58,targetX:.58},boss:{x:0,y:.725,previousX:0,previousY:.725,hp:1e6,maxHp:1e6,attackTimer:1e6}});
        q.warnLane(0,'demolition',.01);q.advance(.03);
      });
      const frames=[];
      for(let i=0;i<9;i++){
        const frame=await page.evaluate(()=>{__blastlineTest.advance(.05);return __blastlineTest.projectileAudit();});
        const shell=frame.hostile.find(b=>b.kind==='hazard');frames.push(shell||null);
        await capture(page,`${label}-massive-motion-${String(i).padStart(2,'0')}`);
      }
      for(let i=1;i<frames.length;i++)if(frames[i]&&frames[i-1]){
        assert.ok(frames[i].y>frames[i-1].y);assert.equal(frames[i].vx,frames[i-1].vx);assert.equal(frames[i].vy,frames[i-1].vy);
      }
      return {frames};
    });
    await context.close();
  }
  report.complete=true;
} catch(error) {
  report.runnerErrors.push(error.stack||String(error));
} finally {
  report.finishedAt=new Date().toISOString();
  report.runtimeSnapshot.changedFilesAfterCapture=snapshot.changedFiles();
  report.pass=report.complete&&report.checks.length>0&&report.checks.every(check=>check.pass)&&!report.consoleErrors.length&&!report.failedRequests.length&&!report.httpErrors.length&&!report.runnerErrors.length;
  fs.writeFileSync(path.join(OUTPUT,'combat-report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify({pass:report.pass,passed:report.checks.filter(c=>c.pass).length,total:report.checks.length,errors:report.consoleErrors,output:OUTPUT}));
}
if(!report.pass)process.exitCode=1;
