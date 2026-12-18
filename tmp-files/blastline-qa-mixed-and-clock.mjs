import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from '/tmp/blastline-resumed/node_modules/playwright/index.mjs';
import {captureRuntimeSnapshot,snapshotMatchesGitTree} from '/tmp/blastline-resumed/tools/validation-snapshot.mjs';

const output='/tmp/blastline-qa-mixed-and-clock';
fs.mkdirSync(output);
const snapshots=new Map();
const result={sources:{},checks:[],errors:[]};
for (const [name,root] of Object.entries({before:'/tmp/blastline-resumed',after:'/tmp/blastline-ammo-color'})) {
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const snapshot=captureRuntimeSnapshot(root);
  assert.ok(snapshotMatchesGitTree(snapshot,git('ls-tree','-r','HEAD')));
  snapshots.set(name,snapshot);
  result.sources[name]={commit:git('rev-parse','HEAD'),snapshot:snapshot.sha256};
}
const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const [variant,...parts]=new URL(req.url,'http://localhost').pathname.slice(1).split('/');
  const file=parts.join('/')||'index.html';
  const bytes=snapshots.get(variant)?.read(file);
  res.writeHead(bytes?200:404,{'Content-Type':type[path.extname(file)]||'application/octet-stream'}).end(bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch();
try {
  for (const variant of snapshots.keys()) for (const viewport of [{width:390,height:844},{width:1365,height:768}]) {
    const page=await browser.newPage({viewport,deviceScaleFactor:1});
    page.on('pageerror',error=>result.errors.push(error.message));
    page.on('response', response=>{if(response.status()>=400)result.errors.push(response.url());});
    await page.addInitScript(()=>{
      const arcs=[];
      const proto=CanvasRenderingContext2D.prototype;
      const nativeArc=proto.arc, nativeFill=proto.fill;
      proto.arc=function(x,y,r,...rest){
        if(window.captureRoundPaint&&this.canvas.id==='game')arcs.push({x,y,r});
        return nativeArc.call(this,x,y,r,...rest);
      };
      proto.fill=function(...args){
        if(window.captureRoundPaint&&this.canvas.id==='game'&&arcs.length){
          window.roundPaint.push(...arcs.map(a=>({...a,tint:this.fillStyle}))); arcs.length=0;
        }
        return nativeFill.apply(this,args);
      };
      const nativeRaf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=function(callback){
        return nativeRaf(timestamp=>{
          if(window.firstStaleGameFrame!==undefined&&callback.name==='loop'){
            const stale=window.firstStaleGameFrame;
            delete window.firstStaleGameFrame;
            callback(stale);
            window.afterStale=window.__blastlineTest.clockAudit();
          }else callback(timestamp);
        });
      };
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/'+variant+'/?qa=1');
    await page.waitForFunction(()=>__blastlineTest.getState().assetsReady==='true');
    const shots=await page.evaluate(async variant=>{
      const {createProjection}=await import('/'+variant+'/src/projection.mjs');
      const {projectileRenderGeometry}=await import('/'+variant+'/src/projectile-render.mjs');
      const q=__blastlineTest;
      const cases=[
        { x:-.39,kind:'rifle', tint:'#ffd366' },
        { x:-.18,kind:'rifle',frost:1,tint:'#b5eaff' },
        { x:.03,kind:'rifle',shock:1,tint:'#ffe477' },
        { x:.24,kind:'rifle',taming:1,tint:'#9bffa9' },
        { x:.43,kind:'ordnance',radius:.010,shock:1,frost:1,tint:'#e4ffc8' },
      ].map(shot=>({y:.66,previousX:shot.x,previousY:.67,vx:0,vy:-1,age:.4,radius:.004,...shot}));
      q.combatFixture({bullets:cases});
      window.roundPaint=[]; window.captureRoundPaint=true; q.drawAtInterpolation(1); window.captureRoundPaint=false;
      const p=createProjection(innerWidth,innerHeight);
      return cases.map(shot=>{
        const {head,radius}=projectileRenderGeometry(p,shot,1);
        const found=window.roundPaint.find(a=>Math.abs(a.x-head.x)<1e-8&&Math.abs(a.y-head.y)<1e-8&&Math.abs(a.r-radius)<1e-8);
        return {expected:shot.tint,painted:found?.tint||null,x:head.x,y:head.y,radius};
      });
    },variant);
    await page.screenshot({path:path.join(output,variant+'-'+viewport.width+'-mixed.webp'),type:'webp'});
    const kickoff=await page.evaluate(()=>{
      const q=__blastlineTest;
      q.combatFixture({autoFire:true});
      q.advance(.5);
      const handoff=q.resumeRealtime();
      window.firstStaleGameFrame=handoff.after.lastTimestamp-75;
      return handoff;
    });
    await page.waitForFunction(()=>window.afterStale);
    const after=await page.evaluate(()=>({stale:window.afterStale,live:__blastlineTest.clockAudit()}));
    assert.equal(after.stale.lastTimestamp,kickoff.after.lastTimestamp);
    assert.equal(after.stale.simulationTime,kickoff.after.simulationTime);
    assert.equal(after.stale.ambientTime,kickoff.after.ambientTime);
    assert.ok(shots.every(shot=>shot.painted));
    const correct=shots.filter(shot=>shot.expected===shot.painted).length;
    assert.equal(correct,variant==='after'?shots.length:2);
    result.checks.push({variant,viewport,kickoff,after,shots});
    await page.close();
  }
  assert.deepEqual(result.errors,[]);
  result.pass=true;
} finally {
  result.browser=browser.version();
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(result,null,2));
  await browser.close(); server.close();
}
console.log(JSON.stringify({pass:result.pass,checks:result.checks.length,errors:result.errors,output}));
