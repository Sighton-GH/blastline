import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import { createProjection, projectGround, projectedPixels } from '../src/projection.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import { orderActors } from '../src/actor-render.mjs';
import { CHILD_PRESENTATION_LIMIT, recordChildPresentation, pruneChildPresentations,
  childPresentationFrame, paintChildPresentation, childPresentationPose } from '../src/child-emergence.mjs';

const current = fs.readFileSync(process.env.BLASTLINE_CHILD_SOURCE || new URL('../src/game.js', import.meta.url), 'utf8');
const original = fs.readFileSync(new URL('./fixtures/child-spawns-before-presentation.js.txt', import.meta.url), 'utf8');
function runtime(source = current, recycled = null) {
  const effects = [], rolls = [];
  let random = 0x8295ad32;
  const effect = name => (...args) => effects.push([name, ...args]);
  const c = { ...core, recordEnemyDeath, Math, simulationTime: 0, enemySerial: 0,
    state: core.GAME_STATE.PLAYING, config: { enemySpeed:.1, density:1, enemyGrowthOffset:.65 },
    rng: () => { random = (Math.imul(random,1664525) + 1013904223) >>> 0; const value=random/4294967296; rolls.push(value); return value; },
    run: { ...core.createCleanRun(), enemies:[], enemiesSpawned:0, waveTime:0, bossTime:0, wave:5 },
    TYPE_STATS: { grunt:{scale:1,speed:1}, swarmer:{scale:1.02,speed:.82}, transport:{scale:1.9,speed:.55} },
    pools: { enemies:{take:values => recycled ? Object.assign(recycled,values) : ({...values})} },
    burst:effect('burst'), debrisBurst:effect('debris'), addScorch:effect('scorch'), addTrauma:effect('trauma'),
    awardPoints:effect('points'), addCombatFloater:effect('combatFloater'), addFloater:effect('floater'),
    triggerHitStop:effect('hitStop'), FRENZY_CHARGE_TARGET:1000,
    audio:{kill:effect('killAudio'),explosion:effect('explosionAudio'),streak:effect('streakAudio'),bossPhase:effect('phaseAudio')},
  };
  vm.createContext(c);
  for (const name of ['spawnEnemy','enemyMarchFrame','enemySpriteName','childSpawnStats','spawnEnemyChild','spillEnemyChildren','defeatEnemy']) {
    const definition=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    if(!definition&&['childSpawnStats','spawnEnemyChild','spillEnemyChildren'].includes(name))continue;
    assert.ok(definition, name);
    vm.runInContext(definition[0],c);
  }
  return { c, effects, rolls };
}
function eligible(enemy) {
  Object.assign(enemy,{damageEligible:true,visibility:{bodyClear:true,left:10,right:30,top:100,bottom:140},hp:-9});
}
function family(type, { beforePaint = true, capacity = core.MAX_ACTIVE_ENEMIES, source = current } = {}) {
  const f=runtime(source),c=f.c;
  const parent=c.spawnEnemy(type,{lane:1,x:0,y:.3,speed:0,marchPhase:0,shotTimer:0});
  while(c.run.enemies.length<core.MAX_ACTIVE_ENEMIES-capacity)c.run.enemies.push({dead:true});
  eligible(parent); parent.visibleDrawFrames=8;c.simulationTime=1/60;c.defeatEnemy(parent);
  const children=c.run.enemies.filter(enemy=>enemy!==parent && enemy.type==='grunt');
  for(const child of children) {
    eligible(child);child.visibleDrawFrames=beforePaint?0:1;c.simulationTime=2/60;c.defeatEnemy(child);
  }
  return {...f,parent,children};
}

test('actual swarmer and transport deaths queue only their genuinely born, unpainted killed children',()=>{
  for(const [type,count] of [['swarmer',2],['transport',4]]) {
    const {c,parent,children}=family(type);
    assert.equal(children.length,count);
    assert.equal(c.run.childPresentations?.length,count,`${type} requires an explicit birth/impact/collapse presentation`);
    assert.deepEqual(c.run.childPresentations.map(record=>[record.id,record.parentId,record.kind,record.index,record.count]),
      children.map((child,index)=>[child.id,parent.id,type,index,count]));
    for(const [index,child] of children.entries()) {
      assert.equal(child.deathLife,.24);assert.equal(child.visibleDrawFrames,0);assert.equal(child.firstVisibleDrawAt,null);
      assert.equal(child.deathAudit.visibleDrawFrames,0);assert.equal(child.childPresentationClaimed,true);
      assert.equal(c.run.childPresentations[index].firstPaintAt,null);
    }
    assert.equal(c.run.killViz.neverDrawn,count,'visual records never fabricate a prior live draw');
    assert.equal(c.run.enemiesSpawned,count+1);assert.equal(c.run.kills,count+1);
    const seen=family(type,{beforePaint:false});assert.equal(seen.c.run.childPresentations,undefined);
  }
});

const visualKeys=new Set(['splitKind','splitIndex','splitCount','splitParentX','splitParentY','birthX','birthY','birthFrame',
  'childPresentationClaimed','childPresentations','childPresentationAudit','deathFrame','splitParentId','splitDueAt','childSpawnAudit']);
function combatRecord(value) {
  if(Array.isArray(value))return Array.from(value,combatRecord);
  if(!value || typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).filter(key=>!visualKeys.has(key)).sort().map(key=>[key,combatRecord(value[key])]));
}
test('frozen production comparison preserves immediate actors, rewards, effects and seeded draws before deferred admission',()=>{
  for(const type of ['swarmer','transport'])for(const beforePaint of [true,false])for(const capacity of [1,2,3,220]) {
    const before=family(type,{beforePaint,capacity,source:original}),after=family(type,{beforePaint,capacity});
    const {pendingChildren,...immediateRun}=after.c.run;
    assert.deepEqual(combatRecord(immediateRun),combatRecord(before.c.run),`${type}, capacity=${capacity}, beforePaint=${beforePaint}`);
    // R056 deliberately retains missing actors for future admission. Assert
    // that new logical state separately instead of claiming whole-run parity.
    const expected=(type==='swarmer'?2:4)-after.children.length;
    assert.equal(pendingChildren?.length||0,expected);
    if(expected)assert.deepEqual(Array.from(pendingChildren,intent=>intent.index),Array.from({length:expected},(_,index)=>after.children.length+index));
    assert.deepEqual(after.effects,before.effects);assert.deepEqual(after.rolls,before.rolls);
    assert.equal(after.c.run.enemies.length,before.c.run.enemies.length);
    assert.equal(after.c.run.childPresentations?.length||0,beforePaint?after.children.length:0);
  }
});

function record(overrides={}) {
  const run={},enemy={id:2,splitParentId:1,splitKind:'swarmer',splitIndex:0,splitCount:2,
    x:-.05,y:.3,splitParentX:0,splitParentY:.3,birthX:-.05,birthY:.3,birthFrame:2,deathFrame:2,
    spawnedAt:0,visibleDrawFrames:0,deathAudit:{damageEligible:true,bodyClear:true,alpha:1},...overrides};
  return {run,enemy,visual:recordChildPresentation(run,enemy,1/60)};
}
test('actual presentation phases remain ordered at 10–120 Hz, pause, repeated paints and stale timestamps',()=>{
  for(const hz of [10,20,30,60,120]) {
    const {run,enemy,visual}=record();let frame=1,time=1/60;
    const phases=[];
    while(!visual.done && frame<200) {
      const preview=childPresentationFrame(visual,time,frame);
      assert.equal(visual.firstPaintAt,frame===1?null:1/60,'preview never claims a paint');
      if(paintChildPresentation(run,visual,time,frame))phases.push(visual.phase);
      const counters=[visual.birthDraws,visual.impactDraws,visual.collapseDraws];
      paintChildPresentation(run,visual,time,frame);
      assert.deepEqual([visual.birthDraws,visual.impactDraws,visual.collapseDraws],counters,'same frame is not counted twice');
      if(frame===1) {
        for(let frozenFrame=200;frozenFrame<205;frozenFrame++)paintChildPresentation(run,visual,time,frozenFrame);
        assert.equal(visual.phase,'birth');assert.equal(visual.progress,0,'paused combat clock holds the pose');
        paintChildPresentation(run,visual,time-1,206);assert.equal(visual.lastPaintTime,time,'stale render time cannot rewind');
      }
      assert.equal(preview.time,time);frame++;time+=1/hz;
    }
    assert.deepEqual([...new Set(phases)],['birth','impact','collapse']);
    assert.ok(visual.birthDraws&&visual.impactDraws&&visual.collapseDraws);assert.ok(visual.done);
    assert.equal(enemy.visibleDrawFrames,0);assert.equal(run.killViz,undefined);
    assert.equal(pruneChildPresentations(run,time).length,0);assert.equal(run.childPresentationAudit.completed,1);
  }
});

test('record admission, accelerated expiry and capacity remain bounded without holding actor references',()=>{
  const {run,enemy,visual}=record();assert.ok(visual);
  assert.equal(recordChildPresentation(run,enemy,.02),null,'a corpse cannot enqueue twice');
  enemy.x=99;enemy.deathAudit.alpha=0;assert.equal(visual.x,-.05,'pool reuse cannot mutate a snapshot');
  for(const overrides of [{splitParentId:null},{splitKind:'grunt'},{visibleDrawFrames:1},{spawnedAt:2},
    {deathAudit:{damageEligible:false,bodyClear:true,alpha:1}}, {deathAudit:{damageEligible:true,bodyClear:false,alpha:1}},
    {deathAudit:{damageEligible:true,bodyClear:true,alpha:.99}}])assert.equal(record(overrides).visual,null);
  const full={};for(let id=0;id<CHILD_PRESENTATION_LIMIT+4;id++) {
    const candidate={...enemy,id,x:0,childPresentationClaimed:false,deathAudit:{damageEligible:true,bodyClear:true,alpha:1}};
    const accepted=recordChildPresentation(full,candidate,.02);
    assert.equal(Boolean(accepted),id<CHILD_PRESENTATION_LIMIT);
    if(!accepted)assert.equal(candidate.childPresentationClaimed,false,'overflow retains the original physical corpse render');
  }
  assert.equal(full.childPresentations.length,CHILD_PRESENTATION_LIMIT);assert.equal(full.childPresentationAudit.omitted,4);
  pruneChildPresentations(full,.6);assert.equal(full.childPresentations.length,0);
  assert.equal(full.childPresentationAudit.expiredUnpainted,CHILD_PRESENTATION_LIMIT);
});

test('two and four real sibling visuals stay distinct, bounded on deck and ground-depth sorted',()=>{
  let cases=0;
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1365,768]]) {
    const p=createProjection(width,height),near=Math.min(122,height*.17,width*.28);
    for(const count of [2,4])for(const reduced of [false,true])for(const x of [-.85,0,.85])for(const y of [.04,.2,.5,.8])for(const progress of [0,.5,.99]) {
      const screen=projectGround(p,x,y),h=projectedPixels(p,y,near),poses=[];
      for(let index=0;index<count;index++) {
        const pose=childPresentationPose({index,count,phase:'collapse',progress},p,screen,h,.7,reduced);
        assert.ok(pose.left>=pose.roadLeft-1e-8&&pose.right<=pose.roadRight+1e-8,`${width}×${height}, x=${x},y=${y},count=${count}`);
        assert.ok(pose.top>=0&&pose.bottom<=height,`${width}×${height},y=${y},top=${pose.top},bottom=${pose.bottom}`);
        poses.push(pose);cases++;
      }
      for(let a=0;a<count;a++)for(let b=a+1;b<count;b++)assert.notDeepEqual([poses[a].x,poses[a].y],[poses[b].x,poses[b].y]);
    }
  }
  assert.equal(cases,2160);
  const near={id:1,y:.8},far={id:2,y:.1},body={id:3,y:.4,childPresentation:true},boss={id:4,y:.6};
  const actors=[near,far],visuals=[body],out=[];
  assert.deepEqual(orderActors(actors,boss,1,out,visuals),[far,body,boss,near]);
  assert.deepEqual(actors,[near,far]);assert.deepEqual(visuals,[body]);
});

test('mixed sibling frame widths and independently progressing collapses share a stable rail-safe family origin',()=>{
  for(const [width,height] of [[320,568],[390,844],[568,320],[1365,768]])for(const x of [-.85,.85])for(const y of [.04,.4,.8]) {
    const p=createProjection(width,height),screen=projectGround(p,x,y),h=projectedPixels(p,y,Math.min(122,height*.17,width*.28));
    const left=childPresentationPose({count:2,index:0,phase:'birth',progress:0},p,screen,h,.42,false,{},undefined,.9);
    const right=childPresentationPose({count:2,index:1,phase:'collapse',progress:.71},p,screen,h,.9,false,{},undefined,.9);
    assert.equal(left.groupX,right.groupX);assert.equal(left.groupY,right.groupY);assert.equal(left.height,right.height);
    assert.ok(left.right<right.left);assert.ok(left.left>=left.roadLeft&&right.right<=right.roadRight);
  }
  assert.equal(pruneChildPresentations({},0),pruneChildPresentations({},1),'empty render path reuses one immutable view');
});

test('pooled child provenance is reset and the actual transition clears display-only records',()=>{
  const old={splitKind:'transport',splitParentId:91,splitIndex:3,splitCount:4,splitParentX:.3,splitParentY:.7,
    birthX:.35,birthY:.7,birthFrame:2,childPresentationClaimed:true};
  const {c}=runtime(current,old);const fresh=c.spawnEnemy('grunt',{lane:1,x:0,y:.4,speed:0,marchPhase:0,shotTimer:0});
  assert.equal(fresh,old);assert.equal(fresh.splitKind,null);assert.equal(fresh.splitParentId,null);
  assert.equal(fresh.splitIndex,null);assert.equal(fresh.splitCount,0);assert.equal(fresh.birthFrame,null);
  assert.equal(fresh.childPresentationClaimed,false);
  const definitions=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  c.clearPlayerVolley=()=>{};c.releaseAll=items=>{items.length=0;};
  for(const key of ['bullets','enemyBullets','enemies','particles','floaters','telegraphs','gates','hazards','muzzleFlashes'])c.run[key]=[];
  c.run.childPresentations=[record().visual];
  vm.runInContext(definitions.match(/function clearTransient\([^]*?\n}/)[0],c);c.clearTransient();
  assert.equal(c.run.childPresentations.length,0);
});

test('actual child renderer counts only submitted visible bodies and never invents a live paint',()=>{
  const {run,visual}=record(),p=createProjection(390,844),draws=[];
  const c={run,sceneProjection:p,projectionScratchA:{},simulationTime:.02,accumulator:0,frameCounter:1,H:844,
    projectToScreen:(x,y,out)=>projectGround(p,x,y,out),enemyHeightAt:()=>30,
    litAssets:{},runtimeAssets:{enemyGrunt3:{width:60,height:100}},litMicroLodAssets:{},microLodAssets:{},litLodAssets:{},lodAssets:{},
    childPresentationFrame,paintChildPresentation,childPresentationPose,REDUCED_MOTION:false,
    visibilityOccluders:[{left:0,right:390,top:0,bottom:844}],
    ctx:{globalAlpha:1,save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},translate(){},rotate(){}},
    drawSprite:(...args)=>draws.push(args),drawEnemyCombatant:(...args)=>draws.push(['fallback',...args]),actorMask:()=>null};
  vm.createContext(c);
  for(const name of ['childRenderImage','drawChildPresentation'])vm.runInContext(current.match(new RegExp(`function ${name}\\([^]*?\\n}`))[0],c);
  c.drawChildPresentation(visual);assert.equal(visual.firstPaintAt,null);assert.equal(visual.birthDraws,0);assert.equal(draws.length,0);
  c.visibilityOccluders=[];c.drawChildPresentation(visual);
  assert.equal(visual.birthDraws,1);assert.equal(draws.length,1);assert.equal(run.killViz,undefined);
  c.drawChildPresentation(visual);assert.equal(visual.birthDraws,1,'same frame cannot manufacture extra painted frames');
  c.simulationTime=.1;c.frameCounter=2;c.drawChildPresentation(visual);assert.equal(visual.impactDraws,1);
  c.simulationTime=.2;c.frameCounter=3;c.drawChildPresentation(visual);assert.equal(visual.collapseDraws,1);
  const missing=record();c.run=missing.run;c.runtimeAssets={};c.simulationTime=.02;c.frameCounter=4;
  c.drawChildPresentation(missing.visual);assert.equal(draws.at(-1)[0],'fallback');
  assert.equal(missing.visual.birthDraws,1,'procedural fallback is a real submitted body');
  assert.equal(missing.visual.type,'grunt');assert.equal(missing.visual.firstPaintAt,.02);
});
