import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import * as core from '../src/core.mjs';
import { eliteForWave, eliteRewardPoints } from '../src/encounters.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import { pruneChildPresentations } from '../src/child-emergence.mjs';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';

const source=process.env.BLASTLINE_CHILD_CAPACITY_REVISION
  ? execFileSync('git',['show',`${process.env.BLASTLINE_CHILD_CAPACITY_REVISION}:src/game.js`],{cwd:new URL('..',import.meta.url),encoding:'utf8'})
  : fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
function fixture(type='transport',fill=true) {
  const c=createLoopFixture(source),effects=[],awards=[];let randomCalls=0,opened=0;
  Object.assign(c,{recordEnemyDeath,pruneChildPresentations,enemySerial:0,hordeSerial:0,
    eliteForWave,eliteRewardPoints,rng:()=>{randomCalls++;return .4;},
    audio:{kill(){},explosion(){},streak(){},bossPhase(){}},
    burst:(...args)=>effects.push(['burst',...args]),debrisBurst:(...args)=>effects.push(['debris',...args]),
    addScorch(){},addTrauma(){},addFloater:(...args)=>effects.push(['floater',...args]),addCombatFloater(){},triggerHitStop(){},
    FRENZY_CHARGE_TARGET:1000,awardEcoInterest(){},
    damageSquad:(damage,x)=>{effects.push(['contact',damage,x]);return false;},
    openArmory(){opened++;c.state=core.GAME_STATE.BOSS_REWARD;},
    dom:{bossHud:{classList:{add(){}}}},format:String,
  });
  c.run.enemies=[];c.run.bullets=[];c.run.events=[];c.keys={};c.run.wave=1;c.run.waveTime=0;
  c.run.player._shot=1e9;c.config={...core.getWaveConfig(1,'veteran'),activeTarget:0};
  c.pools.enemies.take=values=>({...values});c.pools.particles={release(){}};c.pools.floaters={release(){}};
  vm.runInContext(source.match(/const TYPE_STATS = Object\.freeze\(\{[^]*?\n\}\);/)[0],c);
  for(const name of ['FORMATIONS','FORMATION_ENTRY_SECONDS'])vm.runInContext(source.match(new RegExp(`const ${name} = [^;]+;`))[0],c);
  for(const name of ['spawnEnemy','enemyMarchFrame','spawnEnemyChild','spillEnemyChildren','drainEnemyChildren','childSpawnStats','cancelPendingChildren',
    'defeatEnemy','awardPoints','releaseAll','clearPlayerVolley','clearTransient','finishBoss',
    'chooseEnemyType','formationLanes','spawnFormation','clampToLaneLocal','spawnElite','triggerWaveEvent','maintainStressPressure']) {
    const match=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));if(match)vm.runInContext(match[0],c);
  }
  const originalAward=c.awardPoints;c.awardPoints=value=>{awards.push(value);return originalAward(value);};
  const parent=c.spawnEnemy(type,{lane:1,x:0,y:.3,speed:0,marchPhase:0,shotTimer:1e9});
  if(fill)while(c.run.enemies.length<core.MAX_ACTIVE_ENEMIES)c.spawnEnemy('grunt',{lane:1,x:0,y:.4,speed:0,marchPhase:0,shotTimer:1e9});
  return {c,parent,effects,awards,randomCalls:()=>randomCalls,opened:()=>opened};
}
const step=(c,count=1)=>{for(let n=0;n<count;n++)c.update(1/60);};

test('a full physical pool retains all four due transport children without phantom spawns or repeated RNG',()=>{
  const f=fixture();f.parent.hp=-1;f.c.defeatEnemy(f.parent);
  assert.equal(f.c.run.pendingChildren?.length,4,'all actual passengers must remain owed when every actor slot is occupied');
  assert.equal(f.c.run.enemiesSpawned,core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.c.run.enemies.filter(enemy=>enemy.splitParentId===f.parent.id).length,0);
  assert.equal(f.c.run.childSpawnAudit.due,4);assert.equal(f.c.run.childSpawnAudit.attempted,1);assert.equal(f.c.run.childSpawnAudit.spawned,0);
  const draws=f.randomCalls(),effects=JSON.stringify(f.effects),points=f.c.run.points;
  step(f.c,10);
  assert.equal(f.c.run.pendingChildren.length,4);assert.equal(f.randomCalls(),draws);
  assert.equal(JSON.stringify(f.effects),effects);assert.equal(f.c.run.points,points);
  f.c.defeatEnemy(f.parent);assert.equal(f.c.run.pendingChildren.length,4,'repeated death cannot duplicate intent');
});

test('normal corpse reclamation admits every passenger once, with original child stats and one reward each',()=>{
  const f=fixture(),c=f.c;c.defeatEnemy(f.parent);
  step(c,24);
  let children=c.run.enemies.filter(enemy=>enemy.splitParentId===f.parent.id);
  assert.equal(children.length,1);assert.equal(c.run.pendingChildren.length,3);
  for(const enemy of c.run.enemies.filter(enemy=>!enemy.dead&&enemy.splitParentId==null).slice(0,3))c.defeatEnemy(enemy);
  step(c,17);children=c.run.enemies.filter(enemy=>enemy.splitParentId===f.parent.id);
  assert.equal(children.length,4);assert.equal(c.run.pendingChildren.length,0);
  assert.deepEqual(children.map(enemy=>enemy.splitIndex),[0,1,2,3]);
  assert.ok(children.every(enemy=>enemy.hp===core.enemyHitPoints('grunt',1,undefined,c.config.enemyGrowthOffset)));
  assert.equal(c.run.childSpawnAudit.due,4);assert.equal(c.run.childSpawnAudit.spawned,4);assert.equal(c.run.childSpawnAudit.deferred,4);
  assert.ok(c.run.childSpawnAudit.maxDelay>=.36);assert.ok(c.run.enemies.length<=core.MAX_ACTIVE_ENEMIES);
  const kills=c.run.kills;for(const child of children)c.defeatEnemy(child);
  const points=c.run.points,awards=f.awards.length;
  for(const child of children)c.defeatEnemy(child);
  assert.equal(c.run.kills,kills+4);assert.equal(c.run.points,points);assert.equal(f.awards.length,awards);
});

test('due children receive freed slots before normal, elite and stress refills',()=>{
  const f=fixture('swarmer'),c=f.c;c.defeatEnemy(f.parent);
  c.run.enemies.pop();c.run.spawnTimer=0;c.config.activeTarget=c.config.activeCap=core.MAX_ACTIVE_ENEMIES;
  c.run.events=[{kind:'elite',at:0}];c.stressMode=true;
  step(c);
  assert.equal(c.run.enemies.filter(enemy=>enemy.splitParentId===f.parent.id).length,1);
  assert.equal(c.run.pendingChildren.length,1);assert.equal(c.hordeSerial,0);
  assert.equal(c.run.events.length,1,'due elite remains retained behind the already-owed child');
  const draws=f.randomCalls();
  assert.equal(c.spawnFormation(),0);assert.equal(c.spawnElite(eliteForWave(1)),null);c.maintainStressPressure();
  assert.equal(f.randomCalls(),draws,'capacity reservation occurs before unrelated spawn RNG');
  c.run.enemies.pop();step(c);assert.equal(c.run.pendingChildren.length,0);
  c.run.enemies.pop();step(c);assert.equal(c.run.events.length,0);assert.equal(c.run.enemies.filter(enemy=>enemy.elite).length,1);
});

test('a blocked normal refill leaves its timer due and consumes no scheduling draw while child corpses occupy slots',()=>{
  const f=fixture(),c=f.c;c.defeatEnemy(f.parent);
  for(const enemy of c.run.enemies)if(enemy!==f.parent){enemy.dead=true;enemy.deathLife=0;}
  c.run.spawnTimer=0;c.config.activeTarget=c.config.activeCap=core.MAX_ACTIVE_ENEMIES;c.run.events=[];
  const draws=f.randomCalls();step(c);
  assert.equal(c.run.pendingChildren.length,4);assert.equal(c.run.enemies.length,1,'ordinary compaction reclaims expired slots after scheduling');
  assert.equal(f.randomCalls(),draws,'the outer normal refill branch must not consume its timer draw on a known child reservation');
  assert.ok(c.run.spawnTimer<0,'a blocked refill remains due instead of receiving an invented future cadence');
  assert.equal(c.hordeSerial,0);
});

test('normal cleanup cannot clear a wave ahead of pending children',()=>{
  const f=fixture(),c=f.c;c.defeatEnemy(f.parent);
  for(const enemy of c.run.enemies){enemy.dead=true;enemy.deathLife=0;}
  c.run.waveTime=c.config.duration+1;
  step(c);assert.equal(f.opened(),0);assert.equal(c.run.enemies.length,0);
  step(c);assert.equal(f.opened(),0);assert.equal(c.run.enemies.length,4);assert.equal(c.run.pendingChildren.length,0);
  for(const enemy of c.run.enemies)c.defeatEnemy(enemy);
  step(c);assert.equal(f.opened(),1);assert.equal(c.state,core.GAME_STATE.BOSS_REWARD);
});

test('all 220 admitted transports preserve 880 passenger intents within the bounded physical pool',()=>{
  const f=fixture('transport',false),c=f.c;
  while(c.run.enemies.length<core.MAX_ACTIVE_ENEMIES)c.spawnEnemy('transport',{lane:1,x:0,y:.3,speed:0,marchPhase:0,shotTimer:1e9});
  for(const parent of [...c.run.enemies])c.defeatEnemy(parent);
  assert.equal(c.run.pendingChildren.length,core.MAX_PENDING_CHILDREN);
  assert.equal(c.run.childSpawnAudit.peakPending,core.MAX_PENDING_CHILDREN);
  const draws=f.randomCalls();assert.equal(c.spawnEnemy('transport'),null);assert.equal(f.randomCalls(),draws);
  const ids=new Set();let peak=0,iterations=0;
  while(c.run.pendingChildren.length||c.run.enemies.some(enemy=>!enemy.dead)) {
    step(c);peak=Math.max(peak,c.run.enemies.length);
    for(const child of c.run.enemies)if(!child.dead){assert.ok(!ids.has(child.id));ids.add(child.id);c.defeatEnemy(child);}
    assert.ok(++iterations<100,'normal corpse expiry must make bounded progress');
  }
  assert.equal(ids.size,880);assert.equal(c.run.childSpawnAudit.spawned,880);assert.equal(c.run.childSpawnAudit.due,880);
  assert.equal(c.run.childSpawnAudit.cancelled,0);assert.ok(peak<=core.MAX_ACTIVE_ENEMIES);
  assert.equal(c.run.enemiesSpawned,1100);assert.equal(c.run.kills,1100);
});

test('explicit encounter/reset clears cancel pending intents once and cannot respawn them afterward',()=>{
  for(const transition of ['reset','boss-clear']) {
    const f=fixture(),c=f.c;c.defeatEnemy(f.parent);
    if(transition==='boss-clear'){c.run.boss={x:0,y:.5,hp:0,maxHp:1};c.finishBoss();}
    else c.clearTransient();
    assert.equal(c.run.pendingChildren.length,0);assert.equal(c.run.childSpawnAudit.cancelled,4);
    assert.equal(c.run.childSpawnAudit.cancelledByReason[transition],4);
    c.clearTransient();assert.equal(c.run.childSpawnAudit.cancelled,4);
    assert.equal(c.run.enemies.length,0);assert.equal(c.run.enemiesSpawned,core.MAX_ACTIVE_ENEMIES);
  }
});

test('actual pause holds a pending admission and normal Resume releases exactly the next child',()=>{
  const f=fixture('swarmer'),c=f.c;c.defeatEnemy(f.parent);c.run.enemies.pop();
  c.pauseGame();const time=c.simulationTime,draws=f.randomCalls();step(c,120);
  assert.equal(c.simulationTime,time);assert.equal(c.run.pendingChildren.length,2);assert.equal(f.randomCalls(),draws);
  c.resumeGame();step(c);assert.equal(c.run.pendingChildren.length,1);
  const child=c.run.enemies.find(enemy=>enemy.splitParentId===f.parent.id);
  assert.equal(child.splitIndex,0);assert.equal(child.spawnedAt,c.simulationTime);assert.equal(child.splitDueAt,time);
  assert.equal(child.visibleDrawFrames,0);assert.equal(child.firstVisibleDrawAt,null);assert.equal(child.damageEligible,false);
});

test('a below-entry backlog clears through real movement and breach without invented visibility or forced wave completion',()=>{
  const f=fixture(),c=f.c;f.parent.y=f.parent.previousY=-.05;c.defeatEnemy(f.parent);
  for(const enemy of c.run.enemies){enemy.dead=true;enemy.deathLife=0;}
  c.run.waveTime=c.config.duration+1;step(c,2);
  assert.equal(c.run.pendingChildren.length,0);assert.equal(c.run.enemies.length,4);
  assert.ok(c.run.enemies.every(enemy=>enemy.y<0&&enemy.visibleDrawFrames===0&&enemy.damageEligible===false));
  let steps=0;while(c.state===core.GAME_STATE.PLAYING&&steps++<6000)step(c);
  assert.equal(f.opened(),1);assert.ok(steps>60,'children actually marched rather than being silently cleared');
  assert.equal(c.run.childSpawnAudit.spawned,4);assert.equal(c.run.childSpawnAudit.cancelled,0);
  assert.equal(f.effects.filter(event=>event[0]==='contact').length,4);
  assert.equal(c.run.kills,1,'breach removals are not fabricated kills or rewards');
});
