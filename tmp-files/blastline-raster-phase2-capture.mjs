import { chromium } from '/media/bryan/OptiData1/VS Code/Personal Projects/blastline/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
const output='/tmp/blastline-raster-phase2';
await fs.mkdir(output,{recursive:true});
const server=spawn(process.execPath,['tools/static-preview-server.mjs','--host','127.0.0.1','--port','44167'],{cwd:process.cwd()});
await once(server.stdout,'data');
const browser=await chromium.launch({headless:true});
try {
  for(const [label,width,height] of [['phone',390,844],['desktop',1365,768]]) {
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:44167/?qa=1');
    await page.waitForFunction(()=>window.__blastlineTest && document.querySelector('#game').dataset.assetsReady==='true');
    const data=await page.evaluate(async()=>{
      const p=await import('/src/projection.mjs');
      const { laneBounds }=await import('/src/core.mjs');
      const { RIFLE_RADIUS, ORDNANCE_RADIUS }=await import('/src/projectiles.mjs');
      const { projectileRenderGeometry }=await import('/src/projectile-render.mjs');
      const q=window.__blastlineTest,proj=p.createProjection(innerWidth,innerHeight);
      const unit=(x,y)=>p.projectGround(proj,x,y);
      const game=document.querySelector('#game');
      const capture=()=>{q.drawAtInterpolation(1);return game.toDataURL().split(',')[1];};
      const enemies=Array.from({length:24},(_,i)=>({x:(i%8-3.5)*.19,y:.28+Math.floor(i/8)*.085,type:i%7===0?'shield':'grunt',bob:0,hp:500,maxHp:500}));
      const scene={player:{troops:54,plates:2,protectedFor:0},enemies};
      const record={images:{}};
      q.combatFixture(scene);
      record.images.clean=capture();
      const def=[
        ['rifle',-.74,.675,-1.2,RIFLE_RADIUS,'rifle'],
        ['ordnance',-.49,.61,-.64,ORDNANCE_RADIUS,'ordnance'],
        ['ordinary-hostile',-.24,.705,.55,.044,'enemy'],
        ['suppression',.02,.658,.60,.063,'lane'],
        ['heavy-shell',.35,.69,.43,.13,'hazard'],
        ['reflected-shot',.73,.66,.55,.058,'reflect'],
      ];
      const shots=def.map(([name,x,y,vy,radius,kind])=>({name,x,y,vx:0,vy,kind,previousX:x,previousY:y,originX:x,originY:y,age:.2,radius,color:'#ff8068'}));
      q.combatFixture({...scene,bullets:shots.slice(0,2),hostile:shots.slice(2)});
      record.images.projectiles=capture();
      record.projectiles=shots.map(s=>({...s,...projectileRenderGeometry(proj,s,1,{})}));
      record.motion=[];
      for(let frame=0;frame<9;frame++){
        const audit=q.projectileAudit();
        const live=[...audit.bullets,...audit.hostile];
        record.motion.push(shots.flatMap(s=>{
          const current=live.find(b=>!b.dead&&Math.abs(b.x-s.x)<.001&&b.kind===s.kind);
          return current ? [{...s,...projectileRenderGeometry(proj,{...s,...current},1,{})}] : [];
        }));
        record.images['motion-'+frame]=capture();
        q.advance(1/60);
      }
      q.combatFixture({...scene,boss:{x:0,y:.30,previousY:.30,attackTimer:1000}});
      record.images.bossClean=capture();
      record.lanes=[0,2].map(i=>{const edge=laneBounds(i,.012);return {farLeft:unit(edge.min,.30),farRight:unit(edge.max,.30),nearLeft:unit(edge.min,.99),nearRight:unit(edge.max,.99)};});
      q.warnLane(0,'gunner',.8);q.warnLane(2,'demolition',1.0);
      record.images.warnings=capture();
      record.warnings={suppression:[.39,.55,.70,.84].map(y=>unit(-.58,y)),shell:unit(.58,.83),strafe:unit(.58,.7)};
      q.combatFixture({...scene,player:{...scene.player,plates:0,platesMax:0,protectedFor:3}});
      q.damageTroops(2);record.images.protection=capture();record.protection=unit(0,.885);
      q.combatFixture({...scene,player:{...scene.player,plates:0,platesMax:0},hostile:[{x:.22,y:.867,vy:3,radius:.14,damage:2,kind:'hazard'}]});
      q.advance(1/60);record.images.ground=capture();record.ground=unit(.22,.885);
      q.combatFixture({...scene,boss:{x:0,y:.62,previousY:.62,hp:400,maxHp:400,attackTimer:1000}});
      q.defeatBoss();q.advance(.18);record.images.defeat=capture();record.defeat=unit(0,.62);
      q.combatFixture({...scene});q.setFrenzy(6);record.images.frenzy=capture();
      q.combatFixture({...scene});q.forceRevival();record.images.reserve=capture();
      record.fx=[unit(-.68,.65),unit(-.44,.65),unit(-.19,.65),unit(.18,.65),unit(.43,.65),unit(.70,.65)];
      return record;
    });
    for(const [name,value] of Object.entries(data.images))await fs.writeFile(output+'/'+label+'-'+name+'.png',Buffer.from(value,'base64'));
    delete data.images;
    await fs.writeFile(output+'/'+label+'.json',JSON.stringify({width,height,errors,...data},null,2));
    await page.close();
  }
} finally {await browser.close();server.kill();}
