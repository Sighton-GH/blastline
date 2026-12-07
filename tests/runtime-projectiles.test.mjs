// Execute the actual runtime functions with isolated world/FX dependencies.
// This catches integration errors that tests of the geometry helpers cannot.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import * as geometry from '../src/combat-geometry.mjs';
import * as shots from '../src/projectiles.mjs';
import * as projection from '../src/projection.mjs';
import * as hitGeometry from '../src/enemy-hit-geometry.mjs';
import { cappedHitDamage, wardenAuraFactor } from '../src/encounters.mjs';

const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
function runtime(names, overrides={}) {
  const noop=()=>{};
  const context={...core,...geometry,...shots,console,Math,Set,
    config:{pressure:1},rng:()=>.99,simulationTime:0,engageWorldY:.04,Y_BUCKETS:32,collisionPadding:.1,
    collisionHits:[],collisionSweep:{},activeWardens:[],enemyBuckets:geometry.createEnemyBuckets(32),
    W:1365,H:768,SIM_STEP:1/60,state:core.GAME_STATE.PLAYING,TYPE_STATS:{},
    MAX_PLAYER_BULLETS:1000,MAX_ENEMY_BULLETS:150,
    pools:{bullets:{take:v=>({...v})},enemyBullets:{take:v=>({...v})},telegraphs:{take:v=>({...v})}},
    run:{player:core.createCleanRun().player,bullets:[],enemies:[],enemyBullets:[],telegraphs:[],muzzleFlashes:[],frenzyTimer:0,upgradeTiers:{},waveTime:0,bossTime:0},
    audio:{shot:noop,hit:noop,bossHit:noop},burst:noop,updateBossPhase:noop,awardPoints:noop,
    cappedHitDamage,wardenAuraFactor,defeatEnemy:e=>{e.dead=true;},bossHitShape:()=>null,
    projectedBossHitTime:()=>Infinity,rebuildBuckets:noop,
    bossMuzzle:b=>({x:b.x,y:b.y}),enemyMuzzle:e=>({x:e.x,y:e.y}),enemyHeightAt:()=>40,spriteMuzzle:(p,x,y)=>({x,y}),
    sceneProjection:null,squadMuzzle:slot=>({x:slot.index*.001,y:.8}),findAimTarget:()=>null,
    prepareProjectileSweep:()=>null,prepareEnemyHitGeometry:hitGeometry.prepareEnemyHitGeometry,
    ...overrides};
  vm.createContext(context);
  for(const name of names) {
    const match=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match,`runtime function ${name} exists`);
    vm.runInContext(match[0],context);
  }
  return context;
}

test('actual runtime drains every barrel of a saturated 960-round volley exactly once',()=>{
  const slots=Array.from({length:60},(_,index)=>({index,y:.85}));
  const c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley'],{squadLogicalSlots:()=>slots});
  Object.assign(c.run.player,{troops:120,veterans:120,formationDensity:4,projectiles:6,fireRate:40});
  c.run.frenzyTimer=6;
  // Non-volley shots already occupy some of the pool; all-or-nothing used to
  // refuse the entire legal build here.
  c.run.bullets=Array.from({length:80},()=>({shooter:-1}));
  const first=c.fireBurst();
  assert.equal(first,912);
  assert.equal(c.run.bullets.length,992);
  assert.equal(c.run.pendingVolley.cursor,57);
  assert.equal(c.fireBurst(),0,'no overlapping or unbounded volley backlog');
  const emitted=c.run.bullets.filter(b=>b.shooter>=0);
  c.run.bullets.splice(0,80);
  assert.equal(c.drainPlayerVolley(),48);
  emitted.push(...c.run.bullets.slice(-48));
  assert.equal(c.run.pendingVolley,null);
  assert.equal(emitted.length,960);
  for(let shooter=0;shooter<60;shooter++) {
    assert.equal(emitted.filter(b=>b.shooter===shooter&&b.barrel===-1).length,8);
    assert.equal(emitted.filter(b=>b.shooter===shooter&&b.barrel===1).length,8);
  }
  assert.equal(c.run.completedVolleys,1);
  assert.equal(c.run.lastVolley.rounds,960);
  assert.ok(c.run.bullets.length<=1000);
});

test('actual runtime damage respects shields, kinetic power, pierce, and hit ordering',()=>{
  const c=runtime(['collidePlayerBullets']);
  const front={id:1,type:'grunt',lane:1,x:0,y:.55,scale:1,hp:8,shield:2};
  const back={id:2,type:'grunt',lane:1,x:0,y:.4,scale:1,hp:8,shield:0};
  c.run.enemies=[back,front];
  for(const e of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,e);
  c.run.bullets=[{previousX:0,previousY:.7,x:0,y:.3,power:5,radius:shots.ORDNANCE_RADIUS,
    hitsLeft:2,bouncesLeft:0,lastHitId:-1,shock:0,frost:0,taming:0}];
  c.collidePlayerBullets();
  assert.equal(front.shield,0);
  assert.equal(front.hp,5);
  assert.equal(back.hp,3);
  assert.deepEqual(Array.from(c.run.bullets[0].hitIds),[1,2]);
  assert.equal(c.run.bullets[0].dead,true);
  c.run.bullets[0].dead=false;
  c.collidePlayerBullets();
  assert.equal(front.hp,5,'same round cannot repeatedly damage prior targets');
  assert.equal(back.hp,3);
});

test('actual runtime rebuild uses current positions after lateral movement and reuses warden storage',()=>{
  const c=runtime(['rebuildBuckets','collidePlayerBullets'],{Y_BUCKETS:16,enemyBuckets:geometry.createEnemyBuckets(16),
    sceneProjection:projection.createProjection(1365,768),prepareProjectileSweep:hitGeometry.prepareProjectileSweep});
  const target={id:1,type:'warden',lane:0,x:.48,previousX:.44,y:.5,previousY:.48,scale:1,hp:8,shield:0};
  c.run.enemies=[target];
  const wardens=c.activeWardens;
  c.rebuildBuckets();
  assert.equal(c.activeWardens,wardens);
  assert.equal(c.activeWardens[0],target);
  assert.equal(c.collisionPadding,0,'each full hull is indexed, without scene-wide radius padding');
  assert.ok(target.hitGeometry.aim.y<target.y);
  c.run.bullets=[{previousX:.46,previousY:.65,x:.46,y:.35,power:3,radius:shots.RIFLE_RADIUS,
    hitsLeft:1,bouncesLeft:0,lastHitId:-1,shock:0,frost:0,taming:0}];
  c.collidePlayerBullets();
  assert.equal(target.hp,5,'actual position wins over a stale gameplay lane label');
  target.dead=true;c.rebuildBuckets();
  assert.equal(c.activeWardens.length,0);
  assert.equal(c.enemyBuckets.reduce((sum,bucket)=>sum+bucket.length,0),0);
});

test('actual torso impact preserves shield, cap and frost semantics and places impact at the hit',()=>{
  const effects=[];
  const c=runtime(['rebuildBuckets','collidePlayerBullets'],{Y_BUCKETS:16,enemyBuckets:geometry.createEnemyBuckets(16),
    sceneProjection:projection.createProjection(390,844),W:390,H:844,
    prepareProjectileSweep:hitGeometry.prepareProjectileSweep,burst:(x,y)=>effects.push({x,y})});
  const enemy={id:1,type:'bulwark',lane:1,x:0,y:.75,previousX:0,previousY:.75,scale:1.45,hp:100,shield:3,bob:0};
  c.run.enemies=[enemy];c.rebuildBuckets();
  const shape=enemy.hitGeometry.current;
  const origin=shots.unprojectGround(c.sceneProjection,shape.x,shape.y);
  c.run.bullets=[{previousX:origin.x,previousY:origin.y,x:origin.x,y:origin.y-.02,power:10,sourceCount:1,radius:.004,
    hitsLeft:1,bouncesLeft:0,lastHitId:-1,frost:2,shock:0,taming:0}];
  c.collidePlayerBullets();
  assert.equal(enemy.shield,0);assert.equal(enemy.hp,98);
  assert.equal(enemy.chillFactor,.78);assert.equal(enemy.chillUntil,1.6);
  assert.equal(c.run.bullets[0].dead,true);
  assert.ok(effects.length>=2);
  assert.ok(effects.every(effect=>Math.abs(effect.y-origin.y)<1e-12),'shield and hit feedback use the torso contact, not the feet');
});

test('actual runtime ricochet stops its old sweep and killed reflectors finish correctly',()=>{
  const c=runtime(['collidePlayerBullets','spawnEnemyProjectile']);
  const front={id:1,type:'grunt',lane:1,x:0,y:.55,scale:1,hp:2,shield:0};
  const lower={id:2,type:'grunt',lane:1,x:.05,y:.65,scale:1,hp:8,shield:0};
  const behind={id:3,type:'grunt',lane:1,x:0,y:.4,scale:1,hp:8,shield:0};
  c.run.enemies=[front,lower,behind];
  for(const e of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,e);
  c.run.bullets=[{previousX:0,previousY:.7,x:0,y:.3,vx:0,vy:-1,power:3,radius:shots.RIFLE_RADIUS,
    hitsLeft:1,bouncesLeft:1,lastHitId:-1,shock:0,frost:0,taming:0}];
  c.collidePlayerBullets();
  assert.equal(front.dead,true);
  assert.equal(behind.hp,8,'abandoned old trajectory must not hit a later target');
  assert.ok(c.run.bullets[0].vy>0,'a genuine reverse ricochet was emitted');
  front.dead=false;front.hp=2;front.type='reflector';front.reflectedOnce=false;
  c.run.bullets=[{previousX:0,previousY:.7,x:0,y:.3,vx:0,vy:-1,power:3,
    hitsLeft:1,bouncesLeft:0,lastHitId:-1,shock:0,frost:0,taming:0}];
  c.collidePlayerBullets();
  assert.equal(front.dead,true);
  assert.equal(c.run.enemyBullets.length,1);
});

test('actual telegraph fires a meaningful warned-lane shell and ignores recycled sources',()=>{
  const c=runtime(['spawnEnemyProjectile','updateTelegraphs']);
  const boss={id:5,type:'boss',x:0,y:.65,attackSerial:1};
  c.run.boss=boss;
  c.run.telegraphs=[{lane:0,x:-.58,time:0,fired:false,kind:'demolition',source:boss,sourceId:5,speed:.43,damage:2}];
  c.updateTelegraphs(1/60);
  assert.equal(c.run.enemyBullets.length,1,'no misleading zero-damage missile lookalikes');
  const shell=c.run.enemyBullets[0];
  assert.equal(shell.kind,'hazard');
  assert.equal(shell.damage,2);
  assert.equal(shell.radius,.17);
  assert.ok(Math.abs(shell.x+shell.vx*shell.flightTime+.58)<1e-12);
  assert.ok(Math.abs(shell.y+shell.vy*shell.flightTime-shots.SQUAD_INTERCEPT_Y)<1e-12);
  c.run.telegraphs=[{lane:1,time:0,fired:false,source:boss,sourceId:4}];
  c.updateTelegraphs(1/60);
  assert.equal(c.run.enemyBullets.length,1);
});

test('every enemy frame and technical muzzle share the actual animated screen transform',()=>{
  for(const [W,H] of [[390,844],[1365,768],[844,390]]){
    const p=projection.createProjection(W,H);
    const c=runtime(['enemyMarchFrame','enemyMuzzle'],{W,H,sceneProjection:p,spriteMuzzle:shots.spriteMuzzle});
    for(const type of ['grunt','gunner','shield','demolition','heavy','technical','transport'])for(let frame=0;frame<4;frame++)for(const charmed of [false,true]){
      const enemy={type,x:.3,y:.7,bob:frame,charmed};
      const muzzle=c.enemyMuzzle(enemy),anchor=shots.enemyMuzzleAnchor(type,frame,charmed),foot=projection.projectGround(p,enemy.x,enemy.y);
      assert.ok(Math.abs(muzzle.screenX-foot.x-40*anchor.x)<1e-9);
      assert.ok(Math.abs(muzzle.screenY-foot.y-40*anchor.y-Math.sin(frame)*40*.006)<1e-9);
      const projected=projection.projectGround(p,muzzle.x,muzzle.y);
      assert.ok(Math.hypot(projected.x-muzzle.screenX,projected.y-muzzle.screenY)<1e-9);
    }
  }
});

test('charmed fire starts at the weapon, keeps scalar speed and resets pooled barrel state',()=>{
  const stale={barrel:1,sourceCount:99,critical:true};
  const c=runtime(['fireCharmedShot'],{enemyMuzzle:()=>({x:.05,y:.7}),pools:{bullets:{take:values=>Object.assign(stale,values)}}});
  const ally={type:'gunner',charmed:true,x:0,y:.8};
  const target={type:'grunt',x:.2,y:.75,hitGeometry:{aim:{x:.2,y:.5}}};
  c.run.enemies=[ally,target];
  assert.equal(c.fireCharmedShot(ally),true);
  const shot=c.run.bullets[0];
  assert.equal(shot.x,.05);assert.equal(shot.y,.7);assert.equal(shot.originY,.7);
  assert.ok(Math.abs(Math.hypot(shot.vx,shot.vy)-1.02*c.run.player.bulletSpeed)<1e-12);
  assert.ok(Math.abs(shot.x+shot.vx*((.5-shot.y)/shot.vy)-.2)<1e-12);
  assert.equal(shot.sourceCount,1);assert.equal(shot.barrel,0);assert.equal(shot.critical,false);
  assert.equal(ally.charmedShot,.8);
});

test('in-flight damaging missiles participate in safe-lane admission',()=>{
  const c=runtime(['addTelegraph']);
  c.run.enemyBullets=[{lane:0,kind:'lane',damage:1},{lane:1,kind:'hazard',damage:2}];
  assert.equal(c.addTelegraph(2,.8,'suppression'),null);
  c.run.enemyBullets[0].collisionResolved=true;
  assert.ok(c.addTelegraph(2,.8,'suppression'));
});


test('represented bodies preserve aggregate power and per-body armour caps',()=>{
  const slots=core.squadRepresentation(120,30,4).map(slot=>({...slot,y:.85}));
  const c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley'],{squadLogicalSlots:()=>slots});
  Object.assign(c.run.player,{troops:120,veterans:30,formationDensity:4,power:4,projectiles:1,criticalChance:0});
  c.fireBurst();
  const total=c.run.bullets.reduce((sum,b)=>sum+b.power,0);
  assert.ok(Math.abs(total-4*(90+30*2*1.05))<1e-9);
  assert.equal(c.run.bullets.filter(b=>b.barrel!==0).length,30,'15 displayed veterans each fire two barrels');
  const d=runtime(['collidePlayerBullets']);
  const enemy={id:1,type:'bulwark',x:0,y:.5,scale:1,hp:100,shield:0};
  d.run.enemies=[enemy];geometry.indexEnemy(d.enemyBuckets,32,enemy);
  d.run.bullets=[{previousX:0,previousY:.7,x:0,y:.3,power:30,sourceCount:3,hitsLeft:1,bouncesLeft:0,lastHitId:-1}];
  d.collidePlayerBullets();
  assert.equal(enemy.hp,94,'three represented ordinary hits each receive the two-damage cap');
  enemy.hp=100;enemy.shield=9;
  d.run.bullets=[{previousX:0,previousY:.7,x:0,y:.3,power:30,sourceCount:3,hitsLeft:1,bouncesLeft:0,lastHitId:-1}];
  d.collidePlayerBullets();
  assert.equal(enemy.shield,0);
  assert.equal(enemy.hp,95,'shield softens the first hit to one damage; two remaining hits each cap at two');
});

test('large formations keep separate columns inside the rails with one coherent centre',()=>{
  for(const [W,H] of [[320,568],[390,844],[1365,768],[844,390]]) {
    const sceneProjection=projection.createProjection(W,H);
    const c=runtime(['squadLogicalSlots','soldierHeightAt','squadFormationGeometry','constrainSquadPosition','squadSlotWorldX','veteranSlotSet'],{
      W,H,sceneProjection,projectedPixels:projection.projectedPixels,
      laneHalfWidth:y=>projection.roadHalfWidth(sceneProjection,y),
      squadLayoutCache:new Map(),squadRosterCacheKey:null,squadRosterCache:null,squadFormationCache:null,
    });
    Object.assign(c.run.player,{troops:140,veterans:35,formationDensity:4});
    for(const direction of [-1,1]) {
      c.run.player.x=c.run.player.targetX=direction*.86;
      const bounds=c.constrainSquadPosition(),slots=c.squadLogicalSlots();
      assert.ok(bounds.minCenter<=-.325&&bounds.maxCenter>=.325,'both outside gates stay reachable');
      const byRow=new Map();
      for(const slot of slots) {
        const x=c.squadSlotWorldX(slot);assert.ok(x>=-.86-1e-12&&x<=.86+1e-12);
        const row=byRow.get(slot.row)||[];row.push(x);byRow.set(slot.row,row);
      }
      for(const xs of byRow.values())assert.equal(new Set(xs).size,xs.length,'edge columns must not collapse');
      assert.equal(c.run.player.x,c.run.player.targetX,'visible body centre and collision centre agree');
      assert.equal(c.veteranSlotSet(slots,35).size,15);
    }
  }
});
