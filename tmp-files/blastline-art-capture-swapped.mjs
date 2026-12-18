import { chromium } from '/media/bryan/OptiData1/VS Code/Personal Projects/blastline/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
const server=spawn(process.execPath,['tools/static-preview-server.mjs','--host','127.0.0.1','--port','44137'],{cwd:process.cwd()});
await once(server.stdout,'data');
const browser=await chromium.launch({headless:true});
try {
  for(const [label,width,height] of [['phone',390,844],['desktop',1365,768]]) {
    const page=await browser.newPage({ viewport:{width,height},deviceScaleFactor:1 });
    await page.goto('http://127.0.0.1:44137/?qa=1');
    await page.waitForFunction(()=>window.__blastlineTest && document.querySelector('#game').dataset.assetsReady==='true');
    const data=await page.evaluate(async()=>{
      const p=await import('/src/projection.mjs');
      const a=await import('/src/boats.mjs');
      const { projectileRenderGeometry }=await import('/src/projectile-render.mjs');
      const { RIFLE_RADIUS, ORDNANCE_RADIUS }=await import('/src/projectiles.mjs');
      const q=window.__blastlineTest,w=innerWidth,h=innerHeight,proj=p.createProjection(w,h);
      const game=document.querySelector('#game');
      const capture=()=>game.toDataURL().split(',')[1];
      const fleet={boats:[{side:1,y:.38,phase:'inbound',bobSeed:0,troops:3},{side:-1,y:.62,phase:'unloading',bobSeed:0,troops:3,unloadTimer:1.15}]};
      const opts={perspectiveY:y=>p.groundY(proj,y),bridgeHalfWidth:y=>p.bridgeHalfWidth(proj,y),width:w,height:h,ambientTime:0,scale:(y,v)=>p.projectedPixels(proj,y,v)};
      const boats=fleet.boats.map(boat=>{
        const edge=opts.bridgeHalfWidth(boat.y)*1.03, channel=w/2-edge;
        return {...boat,x:w/2+boat.side*(edge+channel*.5),screenY:opts.perspectiveY(boat.y),beam:Math.min(opts.scale(boat.y,90),channel*.62)};
      });
      const scenery={player:{troops:34,plates:2,protectedFor:0},enemies:Array.from({length:14},(_,i)=>({x:(i%7-3)*.21,y:.31+Math.floor(i/7)*.10,type:i%6===0?'shield':'grunt',bob:0}))};
      q.combatFixture(scenery); q.drawAtInterpolation(1);
      const base=capture();
      const boatCanvas=document.createElement('canvas'); boatCanvas.width=w; boatCanvas.height=h;
      a.drawBoatFleet(boatCanvas.getContext('2d'),fleet,opts);
      const currentBoats=boatCanvas.toDataURL().split(',')[1];
      const effectShots = {};
      for (const name of ['squad-hit','plate-block','muzzle-flash','shell-impact']) {
        const block=name==='plate-block';
        const impact=name==='shell-impact';
        q.combatFixture({...scenery,player:{troops:34,plates:block?1:0,platesMax:block?1:0,protectedFor:0},autoFire:name==='muzzle-flash',
          hostile:impact?[{x:.30,y:.865,vy:3,radius:.14,damage:2,kind:'hazard'}]:[]});
        if (name==='squad-hit'||block) q.damageTroops(2);
        if (impact||name==='muzzle-flash') q.advance(1/60);
        q.drawAtInterpolation(1); effectShots[name]=capture();
      }
      const vehicleItems=[{type:'technical',x:-.44,y:.65,bob:0,dead:true,deathLife:.25},{type:'transport',x:.34,y:.65,bob:0,dead:true,deathLife:.25}];
      q.combatFixture({...scenery,enemies:vehicleItems});q.drawAtInterpolation(1);
      const wrecks=capture();
      const wreckPoints=vehicleItems.map(e=>p.projectGround(proj,e.x,e.y));
      const projectiles=[
        { name:'rifle', kind:'rifle',x:-.65,y:.58,vy:-1.05,radius:RIFLE_RADIUS },
        { name:'ordnance',kind:'ordnance',x:-.22,y:.58,vy:-.6,radius:ORDNANCE_RADIUS },
        { name:'hostile-shell',kind:'hazard',x:.22,y:.72,vy:.43,radius:.11 },
        { name:'reflected-shot',kind:'reflect',x:.65,y:.72,vy:.56,radius:.058 },
      ];
      const bullets=projectiles.map(b=>({...b,vx:0,previousX:b.x,previousY:b.y,headY:b.y,originX:b.x,originY:b.y-b.vy*.2,age:.2,color:b.kind==='reflect'?'#ffd56a':'#ff704e'}));
      q.combatFixture({...scenery,bullets:bullets.slice(0,2),hostile:bullets.slice(2)});q.drawAtInterpolation(1);
      const currentShots=capture();
      const positions=bullets.map(b=>{let {head,tail,radius}=projectileRenderGeometry(proj,b,1,{});return {...b,head,tail,pixelRadius:radius};});
      return {base,currentBoats,currentShots,wrecks,boats,positions,wreckPoints,...effectShots};
    });
    for(const key of ['base','currentBoats','currentShots','wrecks','squad-hit','plate-block','muzzle-flash','shell-impact']) {await fs.writeFile('/tmp/blastline-art-swapped-'+label+'-'+key+'.png',Buffer.from(data[key],'base64'));delete data[key];}
    await fs.writeFile('/tmp/blastline-art-swapped-'+label+'.json',JSON.stringify(data,null,2));
    await page.close();
  }
} finally {await browser.close();server.kill();}
