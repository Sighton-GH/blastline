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
import * as packets from '../src/fire-packets.mjs';
import * as visibility from '../src/enemy-visibility.mjs';
import * as muzzleFlashes from '../src/muzzle-flashes.mjs';
import { cappedHitDamage, wardenAuraFactor } from '../src/encounters.mjs';
import { shieldReturns } from '../src/boss-moves.mjs';

const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
function runtime(names, overrides={}) {
  const noop=()=>{};
  const context={...core,...geometry,...shots,...packets,...visibility,...muzzleFlashes,console,Math,Set,
    config:{pressure:1},rng:()=>.99,simulationTime:0,engageWorldY:core.ENGAGEMENT_Y,Y_BUCKETS:32,collisionPadding:.1,
    collisionHits:[],collisionSweep:{},collisionDamage:{},stableContactScratch:[],activeWardens:[],visibilityOccluders:[],enemyBuckets:geometry.createEnemyBuckets(32),
    W:1365,H:768,SIM_STEP:1/60,state:core.GAME_STATE.PLAYING,TYPE_STATS:{},
    MAX_PLAYER_BULLETS:1000,MAX_ENEMY_BULLETS:150,MAX_WARNED_LANES:2,WARNING_LANE_INSET:.012,
    pools:{bullets:{take:v=>({...v})},enemyBullets:{take:v=>({...v})},telegraphs:{take:v=>({...v})}},
    run:{player:core.createCleanRun().player,bullets:[],enemies:[],enemyBullets:[],telegraphs:[],muzzleFlashes:[],frenzyTimer:0,upgradeTiers:{},waveTime:0,bossTime:0},
    audio:{shot:noop,hit:noop,bossHit:noop},burst:noop,updateBossPhase:noop,awardPoints:noop,addCombatFloater:noop,
    cappedHitDamage,wardenAuraFactor,shieldReturns,BOSS_DAMAGE_PAY:.6,defeatEnemy:e=>{e.dead=true;},bossHitShape:()=>null,
    projectedBossHitTime:()=>Infinity,rebuildBuckets:noop,
    isUpgradeInfoOpen: () => false,
    bossMuzzle:b=>({x:b.x,y:b.y}),enemyMuzzle:e=>({x:e.x,y:e.y}),enemyHeightAt:()=>40,spriteMuzzle:(p,x,y)=>({x,y}),
    sceneProjection:null,squadMuzzle:slot=>({x:slot.index*.001,y:.8}),findAimTarget:()=>null,
    prepareProjectileSweep:()=>null,prepareEnemyHitGeometry:hitGeometry.prepareEnemyHitGeometry,
    ...overrides};
  vm.createContext(context);
  const functions=new Set(names);
  if(functions.has('chooseBossReward'))context.confirmPurchase??=()=>{};
  if(functions.has('damageSquad')){context.dropSoldiers??=()=>{};context.buzz??=()=>{};}
  if(functions.has('collidePlayerBullets')){functions.add('resolveProjectileContacts');functions.add('resolveStablePacketContacts');}
  if(functions.has('addTelegraph') || functions.has('updateTelegraphs'))functions.add('warnedShotRadius');
  if([...functions].some(name=>['advancePlayerFire','fireBurst','drainPlayerVolley','damageSquad','chooseBossReward','chooseFreeReward','buyFromShop','deliverBoatReinforcements'].includes(name)))functions.add('syncQueuedRoster');
  for(const name of functions) {
    const match=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match,`runtime function ${name} exists`);
    vm.runInContext(match[0],context);
  }
  return context;
}

// Preserve undefined properties and typed-array contents as well as numerical
// values. JSON alone would hide the absent-property copy regression.
function exactRecord(value) {
  if(value===undefined)return {$undefined:true};
  if(typeof value==='number'&&!Number.isFinite(value))return {$number:String(value)};
  if(value===null||typeof value!=='object')return value;
  if(ArrayBuffer.isView(value))return {$typed:value.constructor.name,values:Array.from(value)};
  if(Array.isArray(value))return Array.from(value,exactRecord);
  if(Object.prototype.toString.call(value)==='[object Map]')return { $map: Array.from(value,exactRecord) };
  return Object.fromEntries(Object.keys(value).filter(key=>key!=='weakAim').sort().map(key=>[key,exactRecord(value[key])]));
}

test('same-carrier logical reset matches the original contact loop, complete state, effects and RNG order',()=>{
  const collisionBeforeReset=fs.readFileSync(new URL('./fixtures/projectile-loop-before-reset.js.txt',import.meta.url),'utf8');
  const scenarios=['ricochet','reflector','tamingShockFrost','shieldCritical','marshalDeath','undefinedCriticalChance','sparseFallback','budget'];
  function play(scenario,reference,seed){
    const events=[],rolls=[];let randomState=seed>>>0,fastResets=0,fullCopies=0,finished=0;
    const random=()=>{
      randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;
      const value=scenario==='tamingShockFrost'?0:randomState/4294967296;
      rolls.push(value);return value;
    };
    const bossCase=scenario==='marshalDeath'||scenario==='budget';
    const c=runtime(['collidePlayerBullets','drainProjectileTrajectories','spawnEnemyProjectile','burst','updateBossPhase'],{
      rng:random,projectedBossHitTime:()=>bossCase?.5:Infinity,
      resetLogicalRound:(...args)=>{fastResets++;return packets.resetLogicalRound(...args);},
      unpackLogicalRound:(...args)=>{fullCopies++;return packets.unpackLogicalRound(...args);},
      awardPoints:value=>events.push(['points',value]),
      defeatEnemy:enemy=>{enemy.dead=true;events.push(['defeat',enemy.id]);},
      finishBoss:()=>{finished++;events.push(['finishBoss']);},
      addFloater:(...args)=>events.push(['floater',...args]),
      addTrauma:value=>events.push(['trauma',value]),triggerHitStop:value=>events.push(['hitStop',value]),
      audio:{hit:()=>events.push(['audio','hit']),bossHit:()=>events.push(['audio','bossHit']),bossPhase:()=>events.push(['audio','bossPhase'])},
    });
    // Isolate the per-round reset path; the stable-route shortcut has its own parity test.
    c.resolveStablePacketContacts=()=>false;
    if(reference)vm.runInContext(collisionBeforeReset,c);
    c.pools.particles={take:values=>({...values})};c.run.particles=[];c.run.wave=24;
    const actualBurst=c.burst;c.burst=(...args)=>{events.push(['burst',...args]);return actualBurst(...args);};
    const enemy=(id,x,y,hp,type='grunt',shield=0)=>({id,type,lane:1,x,y,previousX:x,previousY:y,scale:1,hp,shield,damageEligible:true});
    const make=(count,base=6,properties={})=>{
      let criticalIndex=0;
      return packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,originX:0,originY:.8,
        vx:0,vy:-1,age:.4,previousAge:.3,kind:'rifle',radius:shots.RIFLE_RADIUS,
        hitsLeft:1,bouncesLeft:2,lastHitId:-1,hitIds:null,shooter:3,barrel:1,
        shock:0,frost:0,taming:0,deliveryDelay:0,unchangedMetadata:'kept',...properties},
        count,1,base,.5,()=>[.9,.1,.9,.1][criticalIndex++%4]);
    };
    if(['ricochet','undefinedCriticalChance','sparseFallback'].includes(scenario)){
      c.run.enemies=[enemy(1,0,.55,8),enemy(2,0,.4,9),enemy(3,.1,.55,10)];
      c.run.bullets=[make(3)];
      if(scenario==='undefinedCriticalChance')c.run.bullets[0].criticalChance=undefined;
      if(scenario==='sparseFallback')delete c.run.bullets[0].criticalChance;
    }else if(scenario==='reflector'){
      c.run.enemies=[enemy(1,0,.55,30,'reflector'),enemy(2,0,.4,50),enemy(3,.1,.45,60)];
      c.run.bullets=[make(4,10,{hitsLeft:2})];
    }else if(scenario==='tamingShockFrost'){
      c.run.enemies=[enemy(1,0,.55,100),enemy(2,.1,.55,3),enemy(3,0,.4,100),enemy(4,.2,.55,100)];
      c.run.bullets=[make(6,4,{hitsLeft:3,taming:1,shock:3,frost:3})];
    }else if(scenario==='shieldCritical'){
      c.run.enemies=[enemy(1,0,.55,300,'bulwark',3),enemy(2,0,.4,300,'grunt',20)];
      c.run.bullets=[make(8,4,{hitsLeft:3,bouncesLeft:0})];
      // Reinitialize with two contributing bodies and the same ordered flags.
      let index=0;packets.initializePacket(c.run.bullets[0],8,2,4,.5,()=>index++%2?.1:.9);
    }else{
      c.run.boss={type:'boss',archetype:'marshal',hp:scenario==='budget'?1e9:21,maxHp:scenario==='budget'?1e9:21,
        dmgGate:1,reflectCount:3,x:0,y:.75,phase:1,audit:{hits:0,damageApplied:0,phases:[]}};
      c.run.bullets=scenario==='budget'?Array.from({length:70},()=>make(128,1,{hitsLeft:1,bouncesLeft:0})):[make(5,10,{bouncesLeft:0})];
      if(scenario==='budget')c.run.enemyBullets=Array.from({length:148},(_,id)=>({id}));
    }
    for(const target of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,target);
    const steps=[];
    for(let step=0;step<(scenario==='budget'?3:1);step++){
      const stopped=c.collidePlayerBullets();
      steps.push(exactRecord({stopped,run:c.run,events,rolls,finished}));
    }
    c.run.bullets=c.run.bullets.filter(bullet=>!bullet.dead);c.drainProjectileTrajectories();
    return {steps,final:exactRecord({run:c.run,events,rolls,finished}),fastResets,fullCopies};
  }
  for(const scenario of scenarios){
    for(const seed of [1,0x732d,0xdeadbeef]){
      const before=play(scenario,true,seed),after=play(scenario,false,seed);
      assert.deepEqual(after.steps,before.steps,`${scenario} seed${seed}: exact intermediate state and effect/RNG sequence`);
      assert.deepEqual(after.final,before.final,`${scenario} seed${seed}: drained survivor order/storage`);
      if(scenario==='sparseFallback'){
        assert.equal(after.fastResets,0,'absent property retains original full-copy semantics');
        assert.ok(after.fullCopies>1);
      }else assert.ok(after.fastResets>0,`${scenario} exercises the new path`);
    }
  }
});

test('lazy route grouping matches the original canonical map including A/B/A and string-equivalent edge cases',()=>{
  const originalLoop=fs.readFileSync(new URL('./fixtures/projectile-loop-before-reset.js.txt',import.meta.url),'utf8');
  const cases=[
    {name:'one route with independently allocated histories',routes:Array.from({length:8},()=>({hitIds:[7,11],lastHitId:11})),maps:0},
    {name:'A/B/A preserves group and critical order',routes:[{x:.1},{x:.2},{x:.1},{x:.3},{x:.2},{x:.1}],maps:1},
    {name:'NaN key equality uses canonical fallback',routes:[{vx:NaN},{vx:NaN},{vx:.2},{vx:NaN}],maps:1},
    {name:'null/undefined and empty histories have their original canonical equality',routes:[{vx:null,hitIds:null},{vx:undefined,hitIds:[]},{vx:'',hitIds:[]},{vx:.2,hitIds:[3]},{vx:null,hitIds:undefined}],maps:1},
    {name:'signed zero and equal independently allocated histories',routes:[{x:-0,hitIds:[3,8]},{x:0,hitIds:[3,8]},{x:-0,hitIds:[3,8]}],maps:0},
    {name:'hit history string-equivalence is preserved on fallback',routes:[{hitIds:[null]},{hitIds:[undefined]},{hitIds:[]},{hitIds:[NaN]},{hitIds:[NaN]}],maps:1},
  ];
  function play(entry,reference){
    let maps=0,keys=0,index=0;const calls=[];
    const c=runtime(['collidePlayerBullets','drainProjectileTrajectories'],{
      Map:class extends Map{constructor(...args){super(...args);maps++;}},
      survivorRouteKey:round=>{keys++;return packets.survivorRouteKey(round);},
      collectProjectileHits:()=>[{enemy:{id:91},t:.5}],
    });
    if(reference)vm.runInContext(originalLoop,c);
    let roll=0;
    c.run.bullets=[packets.initializePacket({x:0,y:.3,previousX:0,previousY:.6,originX:0,originY:.8,
      vx:0,vy:-1,age:.5,previousAge:.4,kind:'rifle',radius:shots.RIFLE_RADIUS,
      hitsLeft:3,bouncesLeft:2,lastHitId:-1,hitIds:null,shooter:4,barrel:-1,
      shock:0,frost:0,taming:0,deliveryDelay:.1,unchangedMetadata:'carrier'},
      entry.routes.length,2,6,.5,()=>[.9,.1,.1,.9][roll++%4])];
    // Grouping-only witness: supply deliberately different valid resolver
    // outputs. Actual damage/FX/RNG semantics are exercised by the oracle above.
    c.resolveProjectileContacts=round=>{
      calls.push({index,critical:round.critical,power:round.power});
      Object.assign(round,entry.routes[index++]);return false;
    };
    c.collidePlayerBullets();
    const beforeDrain=exactRecord(c.run);
    c.drainProjectileTrajectories();
    return {beforeDrain,afterDrain:exactRecord(c.run),calls,maps,keys};
  }
  for(const entry of cases){
    const before=play(entry,true),after=play(entry,false);
    assert.deepEqual(after.beforeDrain,before.beforeDrain,entry.name);
    assert.deepEqual(after.afterDrain,before.afterDrain,`${entry.name}: pooled trajectory delivery`);
    assert.deepEqual(after.calls,before.calls,`${entry.name}: every resolver call and ordered critical`);
    assert.equal(after.maps,entry.maps,`${entry.name}: actual lazy allocation path`);
    if(!entry.maps)assert.equal(after.keys,0,'the common route does not allocate canonical keys');
  }
});

test('actual pool allocation preserves firing, critical storage and reuse against the original Pool',()=>{
  const beforePool=fs.readFileSync(new URL('./fixtures/pool-before-layout.js.txt',import.meta.url),'utf8');
  const currentPool=source.match(/class Pool \{[^]*?\n\}/)[0];
  const slots=Array.from({length:6},(_,index)=>({index,y:.85,bodies:1,veteran:index<3}));
  function play(poolSource){
    const c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley','collidePlayerBullets'],{
      squadLogicalSlots:()=>slots,rng:core.mulberry32(0x7943),
    });
    vm.runInContext(poolSource+'\nthis.actualProjectilePool=new Pool(MAX_PLAYER_BULLETS);',c);
    c.pools.bullets=c.actualProjectilePool;
    Object.assign(c.run.player,{troops:6,veterans:3,projectiles:3,criticalChance:.37,formationDensity:4});
    const frames=[];let lastReleased=null;
    for(const [index,count] of [1,8,128,1,4].entries()){
      c.fireBurst(count);
      if(lastReleased)assert.equal(c.run.bullets[0],lastReleased,'reuses the original pooled object');
      c.collidePlayerBullets();
      const activeStorage=c.run.bullets.filter(bullet=>bullet.logicalMultiplicity>1).map(bullet=>bullet._criticalRolls);
      assert.equal(new Set(activeStorage).size,activeStorage.length,'live carriers never alias critical storage');
      frames.push({state:exactRecord(c.run),propertyOrder:c.run.bullets.map(b=>Object.keys(b)),
        created:c.pools.bullets.created,free:c.pools.bullets.free.length});
      if(index===0)c.run.bullets[0].retainedUnusedMetadata='same reuse semantics';
      lastReleased=c.run.bullets.at(-1);
      for(const bullet of c.run.bullets)c.pools.bullets.release(bullet);
      c.run.bullets=[];
    }
    return frames;
  }
  assert.deepEqual(play(currentPool),play(beforePool));
});

test('cached contact histories preserve actual per-round damage, effects and order against the frozen resolver', () => {
  const oldResolver = fs.readFileSync(new URL('./fixtures/projectile-contacts-before-history.js.txt', import.meta.url), 'utf8');
  function play(reference, count, special, seed) {
    const events = [], rolls = [], random = core.mulberry32(seed), histories = new Set();
    let appends = 0;
    const c = runtime(['collidePlayerBullets', 'drainProjectileTrajectories', 'spawnEnemyProjectile', 'burst'], {
      rng: () => { const value = random(); rolls.push(value); return value; },
      appendContactHistory: (...args) => { appends++; const value = packets.appendContactHistory(...args); histories.add(value); return value; },
      audio: { hit: () => events.push('hit'), bossHit: () => events.push('boss-hit') },
      defeatEnemy: enemy => { enemy.dead = true; events.push(['defeat', enemy.id]); },
    });
    if (reference) vm.runInContext(oldResolver, c);
    c.resolveStablePacketContacts = () => false;
    c.pools.particles = { take: value => ({ ...value }) }; c.run.particles = [];
    c.run.enemies = Array.from({ length: 24 }, (_, i) => ({
      id: i + 1, type: special && i === 3 ? 'reflector' : i % 4 === 0 ? 'bulwark' : 'grunt',
      x: 0, y: .6 - i * .01, previousX: 0, previousY: .6 - i * .01,
      hp: special ? 3 + i * 7 : 1e7, shield: special ? i % 5 : 0, damageEligible: true,
    }));
    c.collectProjectileHits = () => c.run.enemies.map((enemy, i) => ({ enemy, t: (i + 1) / 25 }));
    c.run.bullets = [packets.initializePacket({
      x: 0, y: .3, previousX: 0, previousY: .7, originX: 0, originY: .8,
      vx: 0, vy: -1, age: .4, previousAge: .3, kind: 'rifle', radius: shots.RIFLE_RADIUS,
      hitsLeft: 25, bouncesLeft: special ? 3 : 0, hitIds: null, lastHitId: -1,
      shooter: 0, barrel: 0, shock: special ? 3 : 0, frost: special ? 2 : 0,
      taming: special ? 1 : 0, deliveryDelay: 0,
    }, count, 1, 4, .37, random)];
    const snapshots = [];
    for (let sweep = 0; sweep < 3; sweep++) {
      c.collidePlayerBullets(); c.drainProjectileTrajectories();
      const { arcFlashes, ...run } = c.run;
      const flashes = reference ? arcFlashes : arcFlashes?.values();
      snapshots.push({ gameplay: exactRecord({ run, events, rolls }), flashes: Array.from(flashes || [], exactRecord) });
    }
    return { snapshots, appends, uniqueHistories: histories.size };
  }
  for (const count of [2, 8, 128]) for (const special of [false, true]) for (const seed of [19, 0xdeadbeef]) {
    const before = play(true, count, special, seed), after = play(false, count, special, seed);
    for (let sweep = 0; sweep < before.snapshots.length; sweep += 1) {
      const expected = before.snapshots[sweep], actual = after.snapshots[sweep];
      assert.deepEqual(actual.gameplay, expected.gameplay, `${count} rounds/special${special}/seed${seed}`);
      assert.equal(actual.flashes.length === 0, expected.flashes.length === 0);
      assert.ok(actual.flashes.length <= expected.flashes.length);
      const recordedConnections = new Set(expected.flashes.map(flash => JSON.stringify(flash)));
      for (const flash of actual.flashes) assert.ok(recordedConnections.has(JSON.stringify(flash)), 'each rendered connection came from a real arc');
    }
    if (!special) assert.ok(after.uniqueHistories < after.appends / 1.5, 'the common path actually reuses immutable arrays');
  }
});

test('stable packet contacts retain exact round-first combat and fall back before any route-changing event',()=>{
  const modes=['plain','frost','shield','aura','fractional','inactive','death','ricochet','reflector','special','boss','sparse','missingFlags',
    'hpAtBound','hpAboveBound','pierceEqual','pierceAbove','spentReflector','negativeShield','fractionalShield','nullBase'];
  const expectedFast=new Set(['plain','frost','shield','aura','fractional','inactive','hpAboveBound','pierceAbove','spentReflector','negativeShield','fractionalShield']);
  function play(mode,count,seed,reference){
    const events=[],rolls=[],random=core.mulberry32(seed);let stable=0;
    const c=runtime(['collidePlayerBullets','drainProjectileTrajectories','spawnEnemyProjectile','burst'],{
      rng:()=>{const value=random();rolls.push(value);return value;},
      audio:{hit:()=>events.push('hit'),bossHit:()=>events.push('boss-hit')},
      awardPoints:value=>events.push(['points',value]),
      defeatEnemy:enemy=>{enemy.dead=true;events.push(['death',enemy.id]);},
      projectedBossHitTime:()=>mode==='boss'?.8:Infinity,
    });
    if(reference)c.resolveStablePacketContacts=()=>false;
    else {
      const resolve=c.resolveStablePacketContacts;
      c.resolveStablePacketContacts=(...args)=>{const result=resolve(...args);stable+=Number(result);return result;};
    }
    c.pools.particles={take:value=>({...value})};
    // Empty, almost full and saturated effect pools exercise the exact RNG
    // frontier as every physical burst still runs in the original order.
    c.run.particles=Array.from({length:seed%3===0?210:seed%3===1?209:0},(_,i)=>({existing:i}));
    const actualBurst=c.burst;c.burst=(...args)=>{events.push(['burst',...args]);return actualBurst(...args);};
    c.run.enemies=Array.from({length:8},(_,i)=>({id:i+1,type:i%3===0?'bulwark':'grunt',
      x:i*.025,y:.6-i*.025,previousX:i*.025,previousY:.6-i*.025,
      hp:mode==='death'?i*9+3:1e7,shield:mode==='shield'?i*3+.75:mode==='negativeShield'?-3.125:mode==='fractionalShield'?i*.375+.0625:0,damageEligible:true}));
    if(mode==='inactive'){c.run.enemies[1].dead=true;c.run.enemies[3].charmed=true;c.run.enemies[5].damageEligible=false;}
    if(mode==='reflector')c.run.enemies[0].type='reflector';
    if(mode==='spentReflector'){c.run.enemies[0].type='reflector';c.run.enemies[0].reflectedOnce=true;}
    if(mode==='aura'){
      c.run.enemies[7].type='warden';
      c.activeWardens=[c.run.enemies[7],{id:99,type:'warden',x:0,y:.5,hp:1e7,auraFactor:.45,auraRadiusY:.5,auraRadiusX:1}];
    }
    if(mode==='boss')c.run.boss={type:'boss',archetype:'marshal',x:0,y:.3,hp:1e9,maxHp:1e9,dmgGate:.65,reflectCount:3,
      audit:{hits:0,damageApplied:0,phases:[]}};
    c.collectProjectileHits=()=>c.run.enemies.map((enemy,i)=>({enemy,t:(i+1)/12}));
    const initialHistory=Object.freeze([91]);
    c.run.bullets=[packets.initializePacket({x:0,y:.3,previousX:0,previousY:.7,originX:0,originY:.8,
      vx:0,vy:-1,age:.4,previousAge:.3,kind:'rifle',radius:shots.RIFLE_RADIUS,
      hitsLeft:mode==='ricochet'?1:mode==='pierceEqual'?8:['pierceAbove','spentReflector'].includes(mode)?9:25,
      bouncesLeft:['ricochet','spentReflector'].includes(mode)?3:0,hitIds:initialHistory,lastHitId:91,
      shooter:0,barrel:0,shock:mode==='special'?3:0,frost:mode==='frost'?3:0,taming:mode==='special'?1:0,
      deliveryDelay:.02,retainedMetadata:'unchanged'},count,['fractional','fractionalShield'].includes(mode)?1.75:1,4,.37,random)];
    if(mode==='nullBase')c.run.bullets[0].basePower=null;
    if(mode==='sparse')delete c.run.bullets[0].criticalChance;
    if(mode==='missingFlags')delete c.run.bullets[0]._criticalRolls;
    if(mode==='hpAtBound'||mode==='hpAboveBound'){
      const maximum=4*2*count*(1+count*Number.EPSILON*4);
      for(const enemy of c.run.enemies)enemy.hp=maximum+(mode==='hpAboveBound'?maximum*Number.EPSILON:0);
      c.run.bullets[0]._criticalRolls.fill(1);
      c.run.bullets[0].critical=true;c.run.bullets[0].criticalCount=count;c.run.bullets[0].power=4*2*count;
    }
    // Reused storage can be larger than the current packet. No stale flags
    // beyond logicalMultiplicity may enter the final packed state.
    if(mode==='fractional'){
      const flags=new Uint8Array(count+20);flags.fill(1);flags.set(c.run.bullets[0]._criticalRolls);
      c.run.bullets[0]._criticalRolls=flags;
    }
    const states=[],fastBySweep=[];
    for(let sweep=0;sweep<2;sweep++){
      const beforeStable=stable;
      const stopped=c.collidePlayerBullets();c.drainProjectileTrajectories();
      states.push(exactRecord({stopped,run:c.run,events,rolls}));
      fastBySweep.push(stable-beforeStable);
    }
    return {states,stable,fastBySweep};
  }
  for(const mode of modes)for(const count of [2,8,128])for(const seed of [19,20,21]){
    const before=play(mode,count,seed,true),after=play(mode,count,seed,false);
    assert.deepEqual(after.states,before.states,`${mode}/${count}/${seed}: complete state, effects, RNG and storage`);
    if(expectedFast.has(mode))assert.ok(after.fastBySweep[0]>0,`${mode} actually exercises stable contacts`);
    else assert.equal(after.fastBySweep[0],0,`${mode} first uses the general resolver`);
  }
});

test('repeated shock hits retain damage and refresh one visible connection per enemy pair', () => {
  const c = runtime(['resolveProjectileContacts'], { rng: () => 0 });
  const first = { id: 1, type: 'grunt', x: 0, y: .6, hp: 100 };
  const nearby = { id: 2, type: 'grunt', x: .2, y: .6, hp: 100 };
  c.run.enemies = [first, nearby];
  const hit = () => {
    const bullet = { x: 0, previousX: 0, y: .5, previousY: .7, hitsLeft: 1, shock: 3, power: 5 };
    c.resolveProjectileContacts(bullet, [{ enemy: first, t: .5 }], Infinity);
  };
  for (let i = 0; i < 4; i += 1) hit();
  assert.equal(first.hp, 80);
  assert.equal(nearby.hp, 88);
  assert.equal(nearby.haltUntil, .35);
  assert.equal(c.run.arcFlashes.size, 1);
  const visible = c.run.arcFlashes.get('1:2');
  assert.equal(visible.until, .12);

  c.simulationTime = .05;
  hit();
  assert.equal(nearby.hp, 85);
  assert.equal(c.run.arcFlashes.get('1:2'), visible);
  assert.ok(Math.abs(visible.until - .17) < 1e-12);
});

test('a sweep reuses Shock neighbors, then retargets after death or conversion',()=>{
  const c=runtime(['resolveProjectileContacts'],{rng:()=>0});
  const first={id:1,type:'grunt',x:0,y:.6,hp:100};
  const left={id:2,type:'grunt',x:-.1,y:.6,hp:100};
  const right={id:3,type:'grunt',x:.1,y:.6,hp:100};
  const far={id:4,type:'grunt',x:.2,y:.6,hp:100};
  c.run.enemies=[first,left,right,far];
  const targets=new Map();
  const hit=()=>c.resolveProjectileContacts({x:0,previousX:0,y:.5,previousY:.7,hitsLeft:1,shock:3,power:5},[{enemy:first,t:.5}],Infinity,undefined,null,targets);
  hit(); hit();
  assert.equal(left.hp,94,'ties resolve in original enemy order and hits retain individual damage');
  assert.equal(targets.get(first),left);
  left.dead=true;
  hit();
  assert.equal(right.hp,97);
  right.charmed=true;
  hit();
  assert.equal(far.hp,97);
  far.dead=true;
  hit(); hit();
  assert.equal(targets.get(first),null);
  assert.equal(first.hp,70);
});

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

test('a fan reuses muzzle and target lookups without changing any emitted round or RNG roll', () => {
  const beforeFanReuse = fs.readFileSync(new URL('./fixtures/projectile-fan-before-aim-reuse.js.txt', import.meta.url), 'utf8');
  const slots = [false, true, false].map((veteran, index) => ({ veteran, index, y: .84 + index * .005, bodies: 1 }));
  function play(reference, aim, projectiles, frenzy) {
    const random = core.mulberry32(0xfade), rolls = [];
    const lookups = { muzzle: 0, target: 0, boss: 0 };
    let squadX = .2, shotSounds = 0;
    const c = runtime(['veteranSlotSet', 'fireBurst', 'drainPlayerVolley'], {
      squadLogicalSlots: () => slots,
      squadMuzzle(slot, veteran, barrel) {
        lookups.muzzle++;
        return { x: squadX + slot.index * .05 + barrel * .01, y: slot.y - (veteran ? .023 : .02) };
      },
      findAimTarget(_buckets, _count, origin) {
        lookups.target++;
        return aim === 'enemy' ? { hitGeometry: { aim: { x: origin.x * .8, y: .48 } } } : null;
      },
      bossPose: () => ({ height: 85 }),
      spriteMuzzle(_projection, x, y) { lookups.boss++; return { x, y: y - .04 }; },
      rng() { const value = random(); rolls.push(value); return value; },
      audio: { shot: () => { shotSounds++; } },
    });
    if (reference) vm.runInContext(beforeFanReuse, c);
    Object.assign(c.run.player, { troops: 3, veterans: 1, projectiles, criticalChance: .37 });
    c.run.frenzyTimer = frenzy ? 8 : 0;
    if (aim === 'boss') c.run.boss = { x: -.07, y: .62 };
    const occupied = 1000 - 3 * (projectiles + (frenzy ? 2 : 0));
    c.run.bullets = Array.from({ length: occupied }, () => ({ shooter: -1 }));
    const admitted = c.fireBurst(4, { kind: 'ordnance' });
    const deferred = c.run.pendingVolley?.cursor;
    c.run.bullets.splice(0, occupied);
    // The deferred fan follows the current muzzle even after a previous fan
    // from the same volley has already emitted.
    squadX = -.2;
    const resumed = c.drainPlayerVolley();
    return { outcome: exactRecord({ admitted, deferred, resumed, run: c.run, rolls, shotSounds }), lookups };
  }
  for (const aim of ['enemy', 'boss', 'straight']) {
    for (const [projectiles, frenzy] of [[1, false], [6, true]]) {
      const before = play(true, aim, projectiles, frenzy), after = play(false, aim, projectiles, frenzy);
      const pellets = projectiles + (frenzy ? 2 : 0);
      assert.deepEqual(after.outcome, before.outcome, `${aim} with ${pellets} pellets per barrel`);
      assert.equal(after.outcome.deferred, 2);
      assert.equal(after.outcome.resumed, pellets);
      assert.deepEqual(before.lookups, { muzzle: 4 * pellets, target: 4 * pellets, boss: aim === 'boss' ? 4 * pellets : 0 });
      assert.deepEqual(after.lookups, { muzzle: 4, target: 4, boss: aim === 'boss' ? 4 : 0 });
    }
  }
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

test('a visible shooter that moves back behind the HUD margin cannot finish a queued shot',()=>{
  const c=runtime(['addTelegraph','spawnEnemyProjectile','updateTelegraphs']);
  const enemy={id:1,type:'heavy',x:0,y:.4,lane:1,visibility:{fireEligible:true},damageEligible:true};
  const warning=c.addTelegraph(1,.6,'heavy-rifle',enemy);
  assert.ok(warning);
  enemy.visibility.fireEligible=false;
  c.updateTelegraphs(.6);
  assert.equal(warning.fired,true);
  assert.equal(c.run.enemyBullets.length,0);
  assert.equal(enemy.shotFlash,undefined);
});

test('edge-aimed hostile shots keep their whole hit area within the painted warning',()=>{
  for(const [kind,radius] of [['demolition',.17],['gunner',.13]]){
    for(const [lane,targetX,safeX] of [[0,-.33,-.22],[1,.26,.37],[1,-.26,-.37],[2,.33,.22]]){
      const c=runtime(['addTelegraph','spawnEnemyProjectile','updateTelegraphs']);
      const enemy={id:5,type:'technical',x:core.laneCenter(lane),y:.5,lane,visibility:{fireEligible:true}};
      assert.equal(core.nearestLane(targetX),lane);
      assert.notEqual(core.nearestLane(safeX),lane);
      const warning=c.addTelegraph(lane,.4,kind,enemy,{targetX,speed:.43,damage:2});
      assert.ok(warning);
      c.updateTelegraphs(.4);
      const [shot]=c.run.enemyBullets;
      assert.ok(shot && warning.fired);
      assert.equal(shot.radius,radius);
      assert.equal(shot.damage,2);
      assert.ok(Math.abs(Math.hypot(shot.vx,shot.vy)-.43)<1e-12);
      let crossing=null;
      for(let i=0;i<180&&!crossing;i++){
        shots.moveProjectile(shot,1/60);
        crossing=shots.hostileLineCrossing(shot,safeX,safeX);
      }
      assert.ok(crossing && !crossing.hit,'moving into the adjacent unmarked lane is safe');
      const painted=core.laneBounds(lane,.012);
      assert.ok(crossing.x-radius>=painted.min-1e-10 && crossing.x+radius<=painted.max+1e-10);
      assert.equal(shots.hostileLineCrossing(shot,warning.targetX,warning.targetX)?.hit,true);
    }
  }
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
    // Compact changes continuously. Reuse only the static projection while
    // keeping every offset and the legal centre identical to a fresh calculation.
    for (const compact of [0, .09, .44, 1, .53, .0000001, 0]) {
      c.run.compact = compact;
      const slots = c.squadLogicalSlots();
      const density = core.lerp(1.08, .78, c.run.player.formationDensity / 6) * core.lerp(1, .55, compact);
      const aspect = core.clamp(.87 + W / H * .24, .96, 1.24);
      const raw = Array.from(slots, slot => slot.colOffset * c.soldierHeightAt(slot.y) * .33 * density * aspect / Math.max(1, c.laneHalfWidth(slot.y)));
      const minimum = Math.min(0, ...raw), maximum = Math.max(0, ...raw);
      const scale = Math.min(1, 1.04 / Math.max(.001, maximum - minimum));
      const actual = c.squadFormationGeometry();
      assert.deepEqual(Array.from(actual.offsets), raw.map(x => x * scale));
      assert.equal(actual.minCenter, -.86 - minimum * scale);
      assert.equal(actual.maxCenter, .86 - maximum * scale);
    }
  }
});

test('blocked physical pool preserves every due volley with bounded packet work and eventual drain',()=>{
  const slots=core.squadRepresentation(120,120,4).map(slot=>({...slot,y:.85}));
  const c=runtime(['veteranSlotSet','advancePlayerFire','fireBurst','drainPlayerVolley','clearPlayerVolley'],{squadLogicalSlots:()=>slots});
  Object.assign(c.run.player,{troops:120,veterans:120,formationDensity:4,projectiles:6,fireRate:40,_shot:0});
  c.run.frenzyTimer=100;
  c.run.bullets=Array.from({length:1000},()=>({x:0,y:.5,vx:0,vy:0,age:0,dead:false}));
  let peak=1000;
  for(let step=0;step<1500;step++){
    c.simulationTime+=1/60;c.run.logicalWorkRemaining=packets.MAX_LOGICAL_ROUND_WORK;
    if(step===900)c.run.player._shot=1e6;
    c.advancePlayerFire(1/60);
    for(const bullet of c.run.bullets)shots.moveProjectile(bullet,1/60);
    c.run.bullets=c.run.bullets.filter(shots.playerProjectileAlive);
    c.drainPlayerVolley();peak=Math.max(peak,c.run.bullets.length);
    assert.equal(c.run.logicalVolleysDue,(c.run.logicalVolleysCompleted||0)+(c.run.pendingVolley?.multiplicity||0)+(c.run.fireDebt||0));
  }
  assert.ok(peak<=1000);assert.ok(c.run.peakFireDebt<512,'the five-second blocked fixture retains the prior debt bound');
  assert.ok(c.run.maxPacketMultiplicity<=packets.MAX_PACKET_VOLLEYS);
  assert.ok(c.run.logicalWorkPeak<=packets.MAX_LOGICAL_ROUND_WORK);
  assert.ok(c.run.maxVolleyDeliveryLag<shots.PLAYER_SHOT_LIFETIME*2+2);
  assert.equal(c.run.fireDebt,0);assert.equal(c.run.pendingVolley,null);
  assert.equal(c.run.logicalVolleysCompleted,c.run.logicalVolleysDue);
  assert.equal(c.run.logicalRoundsEmitted,c.run.logicalVolleysDue*960);
  assert.ok(c.run.completedVolleys<c.run.logicalVolleysCompleted);
  assert.equal(c.run.bullets.length,0);
});

test('logical packets retain first-hit taming and paced Marshal returns',()=>{
  const c=runtime(['collidePlayerBullets'],{rng:()=>0});
  const enemy={id:1,type:'grunt',lane:1,x:0,y:.5,scale:1,hp:6,shield:0};
  c.run.enemies=[enemy];geometry.indexEnemy(c.enemyBuckets,32,enemy);
  const bullet=packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,hitsLeft:1,bouncesLeft:0,lastHitId:-1,taming:1,frost:0,shock:0},2,1,4,0,()=>.9);
  c.run.bullets=[bullet];c.collidePlayerBullets();
  assert.equal(enemy.charmed,true);assert.equal(enemy.hp,2);assert.equal(enemy.charmedUntil,core.TAME_DURATION_SECONDS);
  const d=runtime(['collidePlayerBullets','spawnEnemyProjectile'],{projectedBossHitTime:()=>.5});
  d.run.boss={type:'boss',archetype:'marshal',hp:1000,maxHp:1000,dmgGate:1,reflectCount:3,returnStore:2,x:0,y:.75};
  d.run.bullets=[{previousX:0,previousY:.8,x:0,y:.4,power:12,logicalMultiplicity:12,hitsLeft:1,bouncesLeft:0,lastHitId:-1}];
  d.collidePlayerBullets();
  assert.equal(d.run.boss.reflectCount,15);assert.equal(d.run.enemyBullets.length,2,'one packet spends the shield store and no more');
  assert.equal(d.run.logicalReturnsDue,2);assert.equal(d.run.logicalReturnsEmitted,2);
  assert.ok(d.run.enemyBullets.every(shot=>Math.abs(shot.originY-.6)<1e-12));
});

test('logical contacts match separate rounds across deaths, conversion, Shock retarget and reflection',()=>{
  function play(grouped,kind){
    const c=runtime(['collidePlayerBullets','spawnEnemyProjectile'],{rng:()=>0});
    const front={id:1,type:kind==='reflector'?'reflector':'grunt',lane:1,x:0,y:.55,scale:1,
      hp:kind==='shock'?100:kind==='taming'?6:kind==='reflector'?30:10,shield:0};
    const back={id:2,type:'grunt',lane:1,x:kind==='shock'?.1:0,y:kind==='shock'?.55:.4,scale:1,hp:['kill','reflector'].includes(kind)?10:6,shield:0};
    c.run.enemies=[front,back];if(kind==='shock')c.run.enemies.push({...back,id:3,x:.2});
    for(const enemy of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,enemy);
    const make=count=>packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,hitsLeft:kind==='reflector'?2:1,bouncesLeft:0,lastHitId:-1,
      shock:kind==='shock'?1:0,taming:kind==='taming'?1:0,frost:0},count,1,kind==='taming'?4:10,0,()=>.9);
    c.run.bullets=grouped?[make(2)]:[make(1),make(1)];c.collidePlayerBullets();
    return {enemies:c.run.enemies.map(e=>({id:e.id,hp:e.hp,shield:e.shield,dead:!!e.dead,charmed:!!e.charmed})),
      active:packets.activeLogicalRoundCount(c.run.bullets,c.run.pendingTrajectories||[]),returns:c.run.enemyBullets.length};
  }
  for(const kind of ['kill','taming','shock','reflector'])assert.deepEqual(play(true,kind),play(false,kind),kind);
});

test('boss killing logical hit stops income, audit and Marshal return counting immediately',()=>{
  for(const initialCount of [0,3,4]){
    function play(grouped){
      let points=0,finished=0;
      const c=runtime(['collidePlayerBullets','spawnEnemyProjectile'],{projectedBossHitTime:()=>.5,awardPoints:p=>points+=p,finishBoss:()=>finished++});
      c.run.boss={type:'boss',archetype:'marshal',hp:10,maxHp:10,dmgGate:1,x:0,y:.75,reflectCount:initialCount,audit:{hits:0,damageApplied:0}};
      const make=count=>packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,hitsLeft:1,bouncesLeft:0,lastHitId:-1},count,1,10,0,()=>.9);
      c.run.bullets=grouped?[make(2)]:[make(1),make(1)];c.collidePlayerBullets();
      return {points,finished,hp:c.run.boss.hp,reflectCount:c.run.boss.reflectCount,returns:c.run.enemyBullets.length,
        hits:c.run.logicalBossHits,audit:c.run.boss.audit};
    }
    assert.deepEqual(play(true),play(false));
  }
});

test('mixed critical shields and per-body caps retain ordered runtime semantics',()=>{
  function play(grouped){
    const c=runtime(['collidePlayerBullets']);
    c.run.enemies=[{id:1,type:'bulwark',lane:1,x:0,y:.55,scale:1,hp:30,shield:3,hitCap:6},
      {id:2,type:'grunt',lane:1,x:0,y:.4,scale:1,hp:50,shield:2}];
    for(const e of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,e);
    const flags=[0,1,0,1];let roll=0;
    const make=count=>packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,hitsLeft:2,bouncesLeft:0,lastHitId:-1},count,2,4,.5,()=>flags[roll++]?0:.9);
    c.run.bullets=grouped?[make(4)]:flags.map(()=>make(1));c.collidePlayerBullets();
    return c.run.enemies.map(e=>({hp:e.hp,shield:e.shield,dead:!!e.dead}));
  }
  assert.deepEqual(play(true),play(false));
});

test('ricochet survivors keep divergent routes, hit histories and critical storage',()=>{
  function play(grouped){
    const c=runtime(['collidePlayerBullets','drainProjectileTrajectories'],{rng:()=>.9});
    c.run.enemies=[{id:1,type:'grunt',lane:1,x:0,y:.55,scale:1,hp:15,shield:0},
      {id:2,type:'grunt',lane:1,x:0,y:.4,scale:1,hp:10,shield:0},
      {id:3,type:'grunt',lane:1,x:.12,y:.45,scale:1,hp:100,shield:0}];
    for(const e of c.run.enemies)geometry.indexEnemy(c.enemyBuckets,32,e);
    const make=count=>packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,vx:0,vy:-1,age:.4,hitsLeft:1,bouncesLeft:2,lastHitId:-1},count,1,10,0,()=>.9);
    c.run.bullets=grouped?[make(3)]:[make(1),make(1),make(1)];c.collidePlayerBullets();
    const queued=c.run.pendingTrajectories?.length||0;
    c.run.bullets=c.run.bullets.filter(b=>!b.dead);c.drainProjectileTrajectories();
    const routes=c.run.bullets.flatMap(b=>Array.from({length:b.logicalMultiplicity||1},()=>({x:b.x,y:b.y,vx:b.vx,vy:b.vy,
      power:b.basePower,hitsLeft:b.hitsLeft,bouncesLeft:b.bouncesLeft,history:Array.from(b.hitIds||[])})));
    return {queued,routes,enemies:c.run.enemies.map(e=>({hp:e.hp,dead:!!e.dead}))};
  }
  const a=play(false),b=play(true);
  assert.equal(b.queued,1,'a later logical round has a separate surviving redirect');
  assert.deepEqual(b.routes,a.routes);assert.deepEqual(b.enemies,a.enemies);
  const source=packets.initializePacket({x:0,y:.4,hitsLeft:1,bouncesLeft:1},2,1,3,.5,()=>.9);
  const first=packets.packLogicalSurvivors({},source,[0,1]),second=packets.packLogicalSurvivors({},source,[1,0]);
  assert.notEqual(first._criticalRolls,second._criticalRolls);second._criticalRolls[0]=0;
  assert.deepEqual(Array.from(first._criticalRolls),[0,1]);
});

test('bounded collision work holds a real position and subsequently delivers every logical hit',()=>{
  const c=runtime(['collidePlayerBullets'],{projectedBossHitTime:()=>.5});
  c.run.boss={type:'boss',archetype:'juggernaut',hp:1e9,maxHp:1e9,dmgGate:1,x:0,y:.75};
  c.run.bullets=Array.from({length:1000},()=>packets.initializePacket({previousX:0,previousY:.7,x:0,y:.3,vx:0,vy:-1,age:.4,previousAge:0,hitsLeft:1,bouncesLeft:0,lastHitId:-1},packets.MAX_PACKET_VOLLEYS,1,1,0,()=>.9));
  for(let i=0;i<Math.ceil(128000/packets.MAX_LOGICAL_COLLISION_WORK);i++){
    c.collidePlayerBullets();
    assert.ok(c.run.logicalCollisionWorkPeak<=packets.MAX_LOGICAL_COLLISION_WORK);
    for(const b of c.run.bullets)if(!b.dead)assert.equal(b.y,.7,'an unprocessed sweep cannot advance behind its target');
  }
  assert.equal(c.run.logicalBossHits,128000);assert.ok(c.run.bullets.every(b=>b.dead));
  assert.equal(c.run.boss.hp,1e9-128000);
});

test('queued firing snapshots Ordnance form and clears divergent work at transitions',()=>{
  const slots=[{index:0,bodies:1,veteran:false,y:.85}];
  const c=runtime(['veteranSlotSet','advancePlayerFire','fireBurst','drainPlayerVolley','clearPlayerVolley'],{squadLogicalSlots:()=>slots});
  Object.assign(c.run.player,{troops:1,projectiles:1,fireRate:5.2,_shot:0});
  c.run.bullets=Array.from({length:1000},()=>({x:0,y:.5,dead:false}));
  c.advancePlayerFire(.25);c.advancePlayerFire(.25);assert.ok(c.run.pendingVolley);assert.ok(c.run.fireDebt);
  c.run.upgradeTiers.heavyOrdnance=1;c.run.player.power+=2;
  c.run.bullets=[];c.drainPlayerVolley();
  assert.equal(c.run.bullets[0].kind,'rifle');assert.equal(c.run.bullets[0].radius,shots.RIFLE_RADIUS);assert.equal(c.run.bullets[0].basePower,1);
  c.advancePlayerFire(.01);assert.ok(c.run.bullets.every(b=>b.kind==='rifle'));
  c.advancePlayerFire(.2);assert.ok(c.run.bullets.some(b=>b.kind==='ordnance'&&b.radius===shots.ORDNANCE_RADIUS&&b.basePower===3));
  c.run.pendingTrajectories=[{logicalMultiplicity:4}];c.clearPlayerVolley();
  assert.equal(c.run.pendingTrajectories.length,0);assert.equal(c.run.cancelledTrajectoryRounds,4);
});

test('divergent trajectories defer intact at a full physical pool and take priority over new fire',()=>{
  const slots=[{index:0,bodies:1,veteran:false,y:.85}];
  const c=runtime(['veteranSlotSet','advancePlayerFire','fireBurst','drainPlayerVolley','drainProjectileTrajectories'],{squadLogicalSlots:()=>slots});
  Object.assign(c.run.player,{troops:1,_shot:0});
  c.run.bullets=Array.from({length:1000},()=>({dead:false}));
  const route=packets.initializePacket({x:.2,y:.5,vx:.3,vy:.4,age:.2,hitsLeft:1,bouncesLeft:1,hitIds:[1],lastHitId:1},3,1,4,.5,()=>.1);
  route.queuedAt=0;c.run.pendingTrajectories=[route];
  c.simulationTime=.2;c.advancePlayerFire(.2);
  assert.equal(c.run.pendingVolley,undefined);assert.equal(c.run.fireDebt,2);assert.equal(c.drainProjectileTrajectories(),0);
  c.run.bullets.pop();assert.equal(c.drainProjectileTrajectories(),1);
  const emitted=c.run.bullets.at(-1);
  assert.equal(c.run.bullets.length,1000);assert.equal(c.run.pendingTrajectories.length,0);
  assert.equal(emitted.logicalMultiplicity,3);assert.deepEqual(Array.from(emitted.hitIds),[1]);
  assert.equal(emitted.x,.2);assert.equal(emitted.y,.5);assert.equal(emitted.previousX,.2);assert.equal(emitted.previousY,.5);
  assert.equal(emitted.vx,.3);assert.equal(emitted.vy,.4);assert.equal(emitted.age,.2);assert.equal(emitted.deliveryDelay,.2);
  assert.equal(c.run.maxTrajectoryDeliveryLag,.2);assert.notEqual(emitted._criticalRolls,route._criticalRolls);
});

test('queued represented bodies survive reinforcements, training and formation changes without changing old damage',()=>{
  for(const deferredStart of [false,true])for(const change of [
    {before:{troops:71,veterans:69,formationDensity:4},after:{troops:79},bodyRounds:140,power:146.9},
    {before:{troops:20,veterans:0,formationDensity:0},after:{troops:19,veterans:1},bodyRounds:20,power:20},
    {before:{troops:6,veterans:4,formationDensity:0},after:{troops:5,veterans:5},bodyRounds:10,power:10.4},
    {before:{troops:120,veterans:40,formationDensity:4},after:{formationDensity:0},bodyRounds:160,power:164},
    {before:{troops:20,veterans:10,formationDensity:0},after:{troops:12},bodyRounds:22,power:23},
  ]){
    let c;const muzzles=[];
    c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley'],{
      squadLogicalSlots:()=>core.squadRepresentation(c.run.player.troops,c.run.player.veterans,c.run.player.formationDensity).map(s=>({...s,y:.85})),
      squadMuzzle:(slot,veteran,barrel)=>{muzzles.push({slot:slot.index,veteran,barrel});return{x:0,y:.8};},
    });
    Object.assign(c.run.player,change.before,{power:1,projectiles:1});
    const snapshot={...c.run.player};
    c.run.bullets=Array.from({length:1000},()=>({dead:false}));
    if(!deferredStart)c.fireBurst();
    Object.assign(c.run.player,change.after);c.run.bullets=[];
    if(deferredStart)c.fireBurst(1,{player:snapshot});else c.drainPlayerVolley();
    assert.equal(c.run.pendingVolley,null);
    assert.ok(Math.abs(c.run.logicalBodyRoundsEmitted-change.bodyRounds)<1e-9);
    assert.ok(Math.abs(c.run.bullets.reduce((sum,b)=>sum+b.power,0)-change.power)<1e-9);
    const current=core.squadRepresentation(c.run.player.troops,c.run.player.veterans,c.run.player.formationDensity);
    for(const muzzle of muzzles){assert.equal(muzzle.veteran,current[muzzle.slot].veteran);if(muzzle.veteran)assert.ok(Math.abs(muzzle.barrel)===1);}
  }
});

test('actual training, damage and boat hooks preserve owed work without resurrecting lost bodies',()=>{
  for(const prefixSlots of [0,3]){
    let c;const noop=()=>{};
    c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley','chooseBossReward','damageSquad','deliverBoatReinforcements'],{
      squadLogicalSlots:()=>core.squadRepresentation(c.run.player.troops,c.run.player.veterans,c.run.player.formationDensity).map(s=>({...s,y:.85})),
      updateHud:noop,showBossRewards:noop,addFloater:noop,addTrauma:noop,triggerHitStop:noop,
      audio:{shot:noop,purchase:noop,damage:noop,gateGood:noop},
    });
    Object.assign(c.run,core.createCleanRun(),{wave:5,points:1e6,armoryPicks:0,bullets:[],enemies:[],muzzleFlashes:[]});
    Object.assign(c.run.player,{troops:20,veterans:0,power:1,projectiles:1,plates:0,protectedFor:0});
    c.run.bullets=Array.from({length:1000-prefixSlots},()=>({placeholder:true,dead:false}));c.fireBurst();
    const prefix=c.run.bullets.filter(b=>!b.placeholder).map(b=>({...b}));
    c.state=core.GAME_STATE.PAUSED_SHOP;assert.equal(c.chooseBossReward('veteranTraining'),true);
    assert.equal(c.run.player.troops,19);assert.equal(c.run.player.veterans,1);
    assert.equal(c.run.pendingVolley.bodyState.ordinary,18);assert.equal(c.run.pendingVolley.bodyState.convertedOrdinary,2);
    c.state=core.GAME_STATE.PLAYING;c.damageSquad(10,0);
    assert.equal(c.run.player.troops,9);assert.equal(c.run.pendingVolley.bodyState.ordinary,8);
    c.deliverBoatReinforcements({troops:10,side:1});assert.equal(c.run.player.troops,19);
    assert.equal(c.run.pendingVolley.bodyState.ordinary+c.run.pendingVolley.bodyState.convertedOrdinary,10,'reinforcements cannot restore old retired shots');
    c.run.bullets=c.run.bullets.filter(b=>!b.placeholder);c.drainPlayerVolley();
    assert.ok(Math.abs(c.run.logicalBodyRoundsEmitted-(prefixSlots+(20-prefixSlots)*.5))<1e-9);
    prefix.forEach((b,i)=>assert.equal(c.run.bullets[i].power,b.power));
  }
});

test('a rebuilt roster creates fresh debt rather than merging with a damaged older cohort',()=>{
  let c;const noop=()=>{};
  c=runtime(['veteranSlotSet','advancePlayerFire','fireBurst','drainPlayerVolley','damageSquad','deliverBoatReinforcements'],{
    squadLogicalSlots:()=>core.squadRepresentation(c.run.player.troops,c.run.player.veterans,c.run.player.formationDensity).map(s=>({...s,y:.85})),
    updateHud:noop,addFloater:noop,addTrauma:noop,triggerHitStop:noop,audio:{shot:noop,damage:noop,gateGood:noop},
  });
  Object.assign(c.run.player,{troops:20,veterans:0,_shot:0,plates:0,protectedFor:0});
  c.run.bullets=Array.from({length:1000},()=>({dead:false}));c.advancePlayerFire(.2);c.advancePlayerFire(.2);
  assert.equal(c.run.fireDebtGroups.length,1);
  c.damageSquad(10,0);c.deliverBoatReinforcements({troops:10,side:1});c.advancePlayerFire(.2);
  assert.equal(c.run.player.troops,20);assert.equal(c.run.fireDebtGroups.length,2);
  assert.equal(c.run.fireDebtGroups[0].bodyState.ordinary,10);
  assert.equal(c.run.fireDebtGroups[1].bodyState.ordinary,20);
  assert.notEqual(c.run.fireDebtGroups[0].signature,c.run.fireDebtGroups[1].signature);
});

test('later veteran casualties retire both old veteran shares and ordinary work carried by converted pairs',()=>{
  for(const prefixSlots of [0,2]){
    let c;const noop=()=>{};
    c=runtime(['veteranSlotSet','fireBurst','drainPlayerVolley','chooseBossReward','damageSquad'],{
      squadLogicalSlots:()=>core.squadRepresentation(c.run.player.troops,c.run.player.veterans,c.run.player.formationDensity).map(s=>({...s,y:.85})),
      updateHud:noop,showBossRewards:noop,addFloater:noop,addTrauma:noop,triggerHitStop:noop,audio:{shot:noop,purchase:noop,damage:noop},
    });
    Object.assign(c.run,core.createCleanRun(),{wave:5,points:1e6,armoryPicks:0,bullets:[],enemies:[],muzzleFlashes:[]});
    Object.assign(c.run.player,{troops:6,veterans:4,power:1,projectiles:1,plates:0,protectedFor:0});
    c.run.bullets=Array.from({length:1000-prefixSlots},()=>({placeholder:true,dead:false}));c.fireBurst();
    c.state=core.GAME_STATE.PAUSED_SHOP;assert.equal(c.chooseBossReward('veteranTraining'),true);
    c.state=core.GAME_STATE.PLAYING;c.damageSquad(1,0);
    assert.equal(c.run.pendingVolley.bodyState.veterans,3.2);assert.equal(c.run.pendingVolley.bodyState.convertedOrdinary,1.6);
    c.run.bullets=c.run.bullets.filter(b=>!b.placeholder);c.drainPlayerVolley();
    const expectedRounds=prefixSlots+(10-prefixSlots)*.8;
    const expectedPower=prefixSlots*1.05+(10.4-prefixSlots*1.05)*.8;
    assert.ok(Math.abs(c.run.logicalBodyRoundsEmitted-expectedRounds)<1e-9);
    assert.ok(Math.abs(c.run.bullets.reduce((sum,b)=>sum+b.power,0)-expectedPower)<1e-9);
  }
});

test('sideward ricochets aim at the cached visible body instead of missing beneath animated feet',()=>{
  for(const [W,H] of [[390,844],[1365,768]])for(const offset of [-.005,0,.005])for(const bob of [0,1,2,3,4,5,6])for(const x of [-.3,-.25,-.2,.2,.25,.3]){
    const sceneProjection=projection.createProjection(W,H);
    const primaryAim=hitGeometry.prepareEnemyHitGeometry(sceneProjection,{type:'grunt',x:0,y:.6},Math.min(122,H*.17,W*.28),0).aim;
    const originY=primaryAim.y+.01,targetY=originY+offset;
    const c=runtime(['rebuildBuckets','collidePlayerBullets'],{W,H,sceneProjection,prepareProjectileSweep:hitGeometry.prepareProjectileSweep});
    const primary={id:1,type:'grunt',x:0,previousX:0,y:.6,previousY:.6,scale:1,hp:100,shield:0},target={...primary,id:2,x,previousX:x,y:targetY,previousY:targetY,bob};
    c.run.enemies=[primary,target];c.rebuildBuckets();
    const bullet={previousX:0,previousY:originY,x:0,y:originY-.02,vx:0,vy:-1,power:10,sourceCount:1,radius:.004,hitsLeft:1,bouncesLeft:1,lastHitId:-1,critical:false,age:.02};
    c.run.bullets=[bullet];c.collidePlayerBullets();
    assert.equal(primary.hp,90);assert.equal(bullet.bouncesLeft,0);
    const velocity={vx:bullet.vx,vy:bullet.vy};assert.ok(Math.abs(Math.hypot(velocity.vx,velocity.vy)-1)<1e-12);
    for(let step=0;step<60&&!bullet.dead;step++){
      shots.moveProjectile(bullet,1/60);c.simulationTime+=1/60;c.run.waveTime+=1/60;c.rebuildBuckets();c.collidePlayerBullets();
      assert.equal(bullet.vx,velocity.vx);assert.equal(bullet.vy,velocity.vy,'no in-flight steering');
    }
    assert.equal(target.hp,94,`${W}px x${x}, offset${offset}, bob${bob}`);
    assert.equal(bullet.dead,true);
  }
});

test('actual runtime lets the squad hit a partly exposed enemy before it can fire',()=>{
  const warnings=[];
  const c=runtime(['rebuildBuckets','collidePlayerBullets','updateEnemyAttacks'],{W:1365,H:768,
    sceneProjection:projection.createProjection(1365,768),prepareProjectileSweep:hitGeometry.prepareProjectileSweep,
    visibilityOccluders:[{left:0,right:1365,top:0,bottom:168}],findAimTarget:geometry.findAimTarget,
    addTelegraph:(...args)=>warnings.push(args)});
  const enemy={id:1,type:'gunner',x:0,previousX:0,lineX:0,y:0,previousY:0,scale:1,hp:10,shield:0,bob:0,canShoot:true,shotTimer:0};
  c.run.enemies=[enemy];c.rebuildBuckets();
  assert.equal(enemy.damageEligible,false);assert.equal(enemy.visibility.bodyClear,false);
  assert.equal(c.findAimTarget(c.enemyBuckets,c.Y_BUCKETS,{x:0,y:.8},core.ENGAGEMENT_Y),null);
  c.updateEnemyAttacks(enemy,1/60);assert.equal(warnings.length,0);
  const aim=enemy.hitGeometry.aim;
  c.run.bullets=[{previousX:0,x:0,previousY:aim.y+.03,y:aim.y-.03,power:5,radius:.004,hitsLeft:1,lastHitId:-1}];
  c.collidePlayerBullets();assert.equal(enemy.hp,10);
  enemy.y=enemy.previousY=.15;c.simulationTime=2;c.rebuildBuckets();
  assert.equal(enemy.damageEligible,true);assert.equal(enemy.engagedAt,2);
  assert.equal(enemy.visibility.bodyClear,false);assert.equal(enemy.visibility.fireEligible,false);
  c.run.bullets=[{previousX:0,x:0,previousY:aim.y+.03,y:aim.y-.03,power:5,radius:.004,hitsLeft:1,lastHitId:-1}];
  c.collidePlayerBullets();assert.equal(enemy.hp,5);
  assert.equal(c.findAimTarget(c.enemyBuckets,c.Y_BUCKETS,{x:0,y:.8},core.ENGAGEMENT_Y),enemy);
  c.updateEnemyAttacks(enemy,1/60);assert.equal(warnings.length,0,'a visible enemy still cannot fire from cover');
  enemy.y=enemy.previousY=.4;c.simulationTime=3;c.rebuildBuckets();
  assert.equal(enemy.visibility.fireEligible,true);
  c.updateEnemyAttacks(enemy,1/60);assert.equal(warnings.length,1);
});

test('actual spawn resets every visibility and death field on pooled enemies',()=>{
  const reused={damageEligible:true,visibility:{bodyClear:true},visibleAt:8,visibleSeconds:9,lastVisibilityAt:8,lastBodyVisible:true,
    firstVisibleDrawAt:8,visibleDrawFrames:99,visibleDrawSeconds:9,lastVisibleDrawAt:8,lastVisibleRenderFrame:300,deathAudit:{},drawVisibility:{},drawVisibilityShape:{}};
  const c=runtime(['spawnEnemy'],{enemySerial:0,MAX_ACTIVE_ENEMIES:220,TYPE_STATS:{grunt:{speed:1,scale:1}},
    pools:{enemies:{take:values=>Object.assign(reused,values)}}});
  c.run.wave=1;c.run.enemiesSpawned=0;c.spawnEnemy('grunt',{x:0,lane:1,y:.3,speed:0});
  assert.equal(reused.damageEligible,false);assert.equal(reused.visibleDrawFrames,0);assert.equal(reused.visibleSeconds,0);
  for(const key of ['visibility','visibleAt','lastVisibilityAt','firstVisibleDrawAt','lastVisibleDrawAt','deathAudit','drawVisibility','drawVisibilityShape'])assert.equal(reused[key],null,key);
  assert.equal(reused.lastVisibleRenderFrame,-1);assert.equal(reused.lastBodyVisible,false);
});

test('actual grid rebuild omits ineligible bodies without delaying exposure or the first eligible hit',()=>{
  const c=runtime(['rebuildBuckets','collidePlayerBullets'],{
    W:1365,H:768,sceneProjection:projection.createProjection(1365,768),
    prepareProjectileSweep:hitGeometry.prepareProjectileSweep,findAimTarget:geometry.findAimTarget,
    visibilityOccluders:[{left:0,right:1365,top:0,bottom:66}],
  });
  const enemy={id:1,type:'warden',x:0,previousX:0,lineX:0,y:.025,previousY:.025,scale:1,hp:10,shield:0,bob:0};
  c.run.enemies=[enemy];c.rebuildBuckets();
  const cachedGeometry=enemy.hitGeometry,firstBodyY=cachedGeometry.current.y;
  assert.equal(enemy.damageEligible,false);
  assert.equal(c.enemyBuckets.usedRecords,0);
  assert.equal(c.enemyBuckets.reduce((sum,bucket)=>sum+bucket.length,0),0);
  assert.equal(c.activeWardens.length,0);
  assert.equal(enemy.lastVisibilityAt,0,'unindexed bodies still update exposure');

  enemy.previousY=enemy.y;enemy.y=.4;c.simulationTime=2;c.run.waveTime=2;c.rebuildBuckets();
  assert.equal(enemy.hitGeometry,cachedGeometry,'the geometry cache still updates in place');
  assert.ok(enemy.hitGeometry.current.y>firstBodyY);
  assert.equal(enemy.damageEligible,true);assert.equal(enemy.engagedAt,2);
  assert.equal(c.enemyBuckets.usedRecords,1);assert.equal(c.activeWardens[0],enemy);
  assert.equal(c.findAimTarget(c.enemyBuckets,c.Y_BUCKETS,{x:0,y:.8},.04),enemy);
  const aim=enemy.hitGeometry.aim;
  c.run.bullets=[{previousX:aim.x,x:aim.x,previousY:aim.y,y:aim.y-.01,power:3,radius:.004,hitsLeft:1,lastHitId:-1}];
  c.collidePlayerBullets();assert.equal(enemy.hp,7,'first eligible rebuild is immediately hittable');

  // An overlay or resize can make an unchanged body ineligible again. There
  // must be no stale entry, aura or target until the next eligible rebuild.
  c.visibilityOccluders=[{left:0,right:1365,top:0,bottom:768}];c.simulationTime=3;c.rebuildBuckets();
  assert.equal(enemy.damageEligible,false);assert.equal(enemy.lastVisibilityAt,3);
  assert.equal(c.enemyBuckets.usedRecords,0);assert.equal(c.activeWardens.length,0);
  assert.equal(c.findAimTarget(c.enemyBuckets,c.Y_BUCKETS,{x:0,y:.8},.04),null);
  c.visibilityOccluders=[];c.simulationTime+=1/60;c.rebuildBuckets();
  assert.equal(enemy.damageEligible,true);assert.equal(enemy.engagedAt,2);
  assert.equal(c.enemyBuckets.usedRecords,1);assert.equal(c.activeWardens[0],enemy);
});
