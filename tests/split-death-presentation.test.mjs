import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import { createProjection, projectGround as worldToScreen, projectedPixels } from '../src/projection.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import * as momentum from '../src/momentum.mjs';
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
    TYPE_STATS:{grunt:{scale:1,speed:1},swarmer:{scale:1.02,speed:.82},transport:{scale:1.6,speed:.5}},
    pools:{enemies:{take:values=>recycled?Object.assign(recycled,values):({...values})}},
    burst:noop,debrisBurst:noop,addScorch:noop,addTrauma:noop,awardPoints:noop,addCombatFloater:noop,
    addFloater:noop,triggerHitStop:noop,...momentum,COMBO_SECONDS:2.6,
    audio:{kill:noop,explosion:noop,streak:noop,frenzy:noop,bossPhase:noop}};
  vm.createContext(context);
  for(const name of ['spawnEnemy','admitDescendant','spawnDescendants','deliverPendingDescendants','enemyMarchFrame','enemySpriteName','defeatEnemy']) {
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
    child.hp=-9;c.simulationTime=2/60;c.defeatEnemy(child,.02,.053);
    assert.equal(child.deathLife,.24);assert.equal(child.instantSplitDeath,true);
    assert.equal(child.deathAudit.time,2/60);assert.equal(child.deathAudit.visibleDrawFrames,0);
    assert.deepEqual([child.deathContactX,child.deathContactY],[.02,.053]);
    const image=c.enemySpriteName(child);c.run.waveTime+=.125;
    assert.equal(c.enemySpriteName(child),image,'a dead newborn does not keep marching while tumbling');
  }
  assert.equal(c.run.kills,3);assert.equal(c.run.enemiesSpawned,3);
});

test('full enemy pool delivers each real child in birth order as slots become available', () => {
  const c = runtime(), options = {lane:1,x:0,y:.5,speed:0,marchPhase:0,shotTimer:0};
  const swarmer = c.spawnEnemy('swarmer', options);
  const transport = c.spawnEnemy('transport', options);
  const enemies = c.run.enemies;
  while (enemies.length < core.MAX_ACTIVE_ENEMIES - 1) enemies.push({dead:true});
  c.defeatEnemy(swarmer);
  c.defeatEnemy(transport);
  c.defeatEnemy(transport);
  assert.equal(enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(c.run.pendingDescendants.length, 5);
  assert.equal(c.run.debugSpills ?? 0, 0);
  c.deliverPendingDescendants();
  assert.equal(c.run.pendingDescendants.length, 5);

  c.simulationTime = .36;
  enemies.splice(2, 3);
  c.deliverPendingDescendants();
  assert.equal(enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(c.run.pendingDescendants.length, 2);
  assert.equal(c.run.debugSpills, 2);
  assert.deepEqual(enemies.slice(-4).map(child => [child.splitParentId,child.splitSide,child.spawnedAt]),
    [[swarmer.id,-1,0],[swarmer.id,1,.36],[transport.id,-1,.36],[transport.id,-1,.36]]);
  enemies.splice(2, 2);
  c.deliverPendingDescendants();
  assert.equal(c.run.pendingDescendants.length, 0);
  assert.equal(enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(c.run.debugSpills, 4);
  assert.equal(c.run.enemiesSpawned, 8);
  assert.equal(new Set(enemies.slice(-6).map(child => child.id)).size, 6);
  assert.ok(enemies.slice(-6).every(child => !child.dead && child.hp === core.enemyHitPoints('grunt',c.run.wave)));
});

test('an already painted descendant uses the regular death animation', () => {
  const c = runtime();
  const parent = c.spawnEnemy('transport', {lane:1,y:.5});
  c.defeatEnemy(parent);
  const child = c.run.enemies[1];
  child.visibleDrawFrames = 1;
  c.defeatEnemy(child);
  assert.equal(child.instantSplitDeath, false);
  assert.equal(child.deathFrame, null);
  assert.equal(child.deathLife, .24);
});

test('unpainted descendant pose displays emergence, impact and collapse within the original lifetime', () => {
  const p = createProjection(390,844), screen = worldToScreen(p,0,.5);
  const child = {dead:true,instantSplitDeath:true,splitSide:1,deathLife:.24,visibleDrawFrames:0};
  const sampled = [0,.055,.12,.24].map(age => splitDeathPose(child,p,screen,40,.65,{},.24-age));
  assert.deepEqual(sampled.map(pose => pose.stage), ['emergence','impact','collapse','collapse']);
  assert.equal(sampled[0].impactAlpha, 0);
  assert.ok(sampled[1].impactAlpha > .7);
  assert.ok(sampled[2].rotation > sampled[1].rotation);
  assert.equal(sampled.at(-1).opacity, 0);
  assert.equal(child.visibleDrawFrames, 0);
});

test('pool reset removes stale descendant attribution and death presentation', () => {
  const old={splitParentId:77,splitSide:1,splitSource:'transport',deathContactX:.5,instantSplitDeath:true,deathFrame:3,splitDeathPose:{active:true},spawnedAt:-1};
  const pooled=runtime(old);pooled.simulationTime=42;
  const fresh=pooled.spawnEnemy('grunt',{lane:1,x:0,y:.5,speed:0,marchPhase:0,shotTimer:0});
  assert.equal(fresh,old);assert.equal(fresh.spawnedAt,42);
  assert.equal(fresh.splitParentId,null);assert.equal(fresh.splitSide,0);assert.equal(fresh.instantSplitDeath,false);
  assert.equal(fresh.splitSource,null);assert.equal(fresh.deathContactX,null);assert.equal(fresh.deathContactY,null);
  assert.equal(fresh.deathFrame,null);assert.equal(fresh.splitDeathPose,null);
});

test('outer transport children separate from inner children on both sides', () => {
  for (const [width, height] of [[390,844],[1365,768]]) {
    const projection = createProjection(width, height);
    const depth = .55;
    const size = projectedPixels(projection, depth, Math.min(122,height*.17,width*.28));
    const enemies = [-.055,-.018,.018,.055].map(x => ({
      x, dead:true, instantSplitDeath:true, splitSide:Math.sign(x), splitSource:'transport',
      splitOuter:Math.abs(x)>.04, deathLife:.24,
    }));
    const poses = enemies.map(enemy => {
      const screen = worldToScreen(projection,enemy.x,depth);
      return { screen, pose: splitDeathPose(enemy,projection,screen,size,.62) };
    });
    assert.ok(poses[0].screen.x - poses[0].pose.x > poses[1].screen.x - poses[1].pose.x);
    assert.ok(poses[3].pose.x - poses[3].screen.x > poses[2].pose.x - poses[2].screen.x);
    assert.ok(poses.every(({ pose }) => pose.left >= pose.roadLeft && pose.right <= pose.roadRight));
  }
});

test('children born from a kill at the breach line enter behind it with room to engage', () => {
  for (const [type, count] of [['swarmer', 2], ['transport', 4]]) {
    const c = runtime();
    const parent = c.spawnEnemy(type, {lane: 0, x: -.7, y: core.ENEMY_BREACH_Y});
    c.defeatEnemy(parent);
    const children = c.run.enemies.slice(1);
    assert.equal(children.length, count);
    assert.ok(children.every(child => !child.dead && child.lane === 0 && child.splitParentId === parent.id));
    assert.ok(children.every(child => child.y <= core.ENEMY_BREACH_Y - .06 + 1e-12));
    if (type === 'transport') assert.ok(Math.abs(children[1].y - children[0].y - .012) < 1e-12);
  }
});

test('reserve recovery clears nearby hostiles without deleting a converted ally', () => {
  const c = runtime();
  const ally = c.spawnEnemy('grunt', {lane: 1, y: .65});
  ally.charmed = true;
  ally.charmedUntil = 8;
  const threat = c.spawnEnemy('grunt', {lane: 1, y: .65});
  const distant = c.spawnEnemy('grunt', {lane: 1, y: .42});
  c.run.lives = 1;
  Object.assign(c, {
    recoveryReturnState: null, clearPlayerVolley() {}, updateHud() {}, setText() {},
    setState: state => { c.state = state; },
    dom: { recoveryCount: {}, recoveryReserves: { classList: { toggle() {} } } },
  });
  for (const name of ['triggerRevival', 'releaseAll', 'compactEntities', 'compactPlain']) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match);
    vm.runInContext(match[0], c);
  }
  c.pools.enemies.release = () => {};
  c.triggerRevival();
  assert.equal(c.state, core.GAME_STATE.RECOVERY);
  assert.equal(c.run.lives, 0);
  assert.equal(c.run.recoveryTime, 3);
  assert.equal(c.run.player.protectedFor, 3);
  assert.equal(c.run.enemies.includes(threat), false);
  assert.equal(c.run.enemies.includes(distant), true);
  assert.equal(c.run.enemies.includes(ally), true);
  assert.equal(ally.charmed, true);
  assert.equal(ally.charmedUntil, 8);
});
