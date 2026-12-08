import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import { createProjection, projectGround as worldToScreen, projectedPixels } from '../src/projection.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import { splitDeathPose } from '../src/split-death-presentation.mjs';

test('instant split corpses separate their bodies without mutating gameplay state', () => {
  const p=createProjection(390,844), screen=worldToScreen(p,0,.05), height=projectedPixels(p,.05,109);
  const common={dead:true,instantSplitDeath:true,deathLife:.24,x:0,y:.05,hp:-9,visibleDrawFrames:0};
  const left={...common,splitSide:-1}, right={...common,splitSide:1}, before=JSON.stringify([left,right]);
  const a=splitDeathPose(left,p,{...screen,x:screen.x-3.2},height,.62);
  const b=splitDeathPose(right,p,{...screen,x:screen.x+3.2},height,.62);
  assert.ok(a.right<b.left,'both full rotated sprite rectangles are distinct at the first death frame');
  assert.equal(JSON.stringify([left,right]),before,'render offsets never alter positions, HP, lifetime or live-draw counts');
  assert.ok(a.traceToX<a.traceFromX && b.traceToX>b.traceFromX);
  const reused={};assert.equal(splitDeathPose(left,p,screen,height,.62,reused),reused);
  splitDeathPose({...left,dead:false},p,screen,height,.62,reused);assert.equal(reused.active,false);
});

test('split corpse rectangles and streaks stay inside the road through the complete fade', () => {
  let cases=0;
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1365,768]]) {
    const p=createProjection(width,height),near=Math.min(122,height*.17,width*.28);
    for(const x of [-.85,-.65,0,.65,.85])for(const y of [.04,.2,.5,.8])for(const side of [-1,1])for(let frame=0;frame<=14;frame++) {
      const e={dead:true,instantSplitDeath:true,splitSide:side,deathLife:.24-frame/60};
      const pose=splitDeathPose(e,p,worldToScreen(p,x,y),projectedPixels(p,y,near),.7);
      assert.ok(pose.left>=pose.roadLeft-1e-9 && pose.right<=pose.roadRight+1e-9,`${width}×${height},x=${x},y=${y},frame=${frame}`);
      assert.ok(pose.traceFromX>=pose.roadLeft && pose.traceFromX<=pose.roadRight);
      assert.ok(pose.traceToX>=pose.roadLeft && pose.traceToX<=pose.roadRight);
      cases++;
    }
  }
  assert.equal(cases,3000);
});

const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
function runtime(recycled=null) {
  const noop=()=>{};let randomCalls=0;
  const context={...core,recordEnemyDeath,Math,simulationTime:0,enemySerial:0,
    state:core.GAME_STATE.PLAYING,config:{enemySpeed:.1,density:1},rng:()=>{randomCalls++;return .25;},
    run:{...core.createCleanRun(),enemies:[],enemiesSpawned:0,waveTime:0,bossTime:0},
    TYPE_STATS:{grunt:{scale:1,speed:1},swarmer:{scale:1.02,speed:.82}},
    pools:{enemies:{take:values=>recycled?Object.assign(recycled,values):({...values})}},
    burst:noop,debrisBurst:noop,addScorch:noop,addTrauma:noop,awardPoints:noop,addCombatFloater:noop,
    addFloater:noop,triggerHitStop:noop,FRENZY_CHARGE_TARGET:1000,
    audio:{kill:noop,explosion:noop,streak:noop,bossPhase:noop}};
  vm.createContext(context);
  for(const name of ['spawnEnemy','enemyMarchFrame','enemySpriteName','childSpawnStats','spawnEnemyChild','spillEnemyChildren','defeatEnemy']) {
    const match=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));assert.ok(match);
    vm.runInContext(match[0],context);
  }
  context.randomCalls=()=>randomCalls;
  return context;
}

test('actual split/death functions preserve two children, spawn data, timing and corpse lifetime', () => {
  const c=runtime();
  const parent=c.spawnEnemy('swarmer',{lane:1,x:0,y:.05,speed:0,marchPhase:0,shotTimer:0});
  parent.hp=-9;c.simulationTime=1/60;c.defeatEnemy(parent);
  const children=c.run.enemies.filter(e=>e!==parent);
  assert.equal(children.length,2);assert.equal(c.randomCalls(),6,'presentation consumes no extra gameplay RNG');
  assert.deepEqual(children.map(e=>[e.x,e.y,e.splitSide,e.splitParentId,e.spawnedAt]),[[-.05,.05,-1,parent.id,1/60],[.05,.05,1,parent.id,1/60]]);
  for(const child of children) {
    assert.equal(child.hp,core.enemyHitPoints('grunt',c.run.wave));
    child.hp=-9;c.simulationTime=2/60;c.defeatEnemy(child);
    assert.equal(child.deathLife,.24);assert.equal(child.instantSplitDeath,true);
    assert.equal(child.deathAudit.time,2/60);assert.equal(child.deathAudit.visibleDrawFrames,0);
    const image=c.enemySpriteName(child);c.run.waveTime+=.125;
    assert.equal(c.enemySpriteName(child),image,'a dead newborn does not keep marching while tumbling');
  }
  assert.equal(c.run.kills,3);assert.equal(c.run.enemiesSpawned,3);
});

test('actual pool reset and capacity limit cannot manufacture a second child or stale tumble', () => {
  const c=runtime(),parent=c.spawnEnemy('swarmer',{lane:1,x:0,y:.05,speed:0,marchPhase:0,shotTimer:0});
  while(c.run.enemies.length<core.MAX_ACTIVE_ENEMIES-1)c.run.enemies.push({dead:true});
  c.defeatEnemy(parent);
  const children=c.run.enemies.filter(e=>e.splitParentId===parent.id);
  assert.equal(children.length,1);assert.equal(children[0].splitSide,-1);
  const old={splitParentId:77,splitSide:1,instantSplitDeath:true,deathFrame:3,splitDeathPose:{active:true},spawnedAt:-1};
  const pooled=runtime(old);pooled.simulationTime=42;
  const fresh=pooled.spawnEnemy('grunt',{lane:1,x:0,y:.5,speed:0,marchPhase:0,shotTimer:0});
  assert.equal(fresh,old);assert.equal(fresh.spawnedAt,42);
  assert.equal(fresh.splitParentId,null);assert.equal(fresh.splitSide,0);assert.equal(fresh.instantSplitDeath,false);
  assert.equal(fresh.deathFrame,null);assert.equal(fresh.splitDeathPose,null);
});
