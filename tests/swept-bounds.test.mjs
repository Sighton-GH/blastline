import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import * as geometry from '../src/combat-geometry.mjs';
import * as shots from '../src/projectiles.mjs';
import * as packets from '../src/fire-packets.mjs';
import * as hitGeometry from '../src/enemy-hit-geometry.mjs';
import * as visibility from '../src/enemy-visibility.mjs';
import { createProjection } from '../src/projection.mjs';
import { wardenAuraFactor } from '../src/encounters.mjs';

const fixtures=JSON.parse(fs.readFileSync(new URL('./fixtures/swept-boundary-cases.json',import.meta.url),'utf8')).cases;
const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');

for(const fixture of fixtures)test(`production collision retains a growing hull contact across the depth-cell edge at ${fixture.width}×${fixture.height}`,()=>{
  const {width:W,height:H}=fixture,noop=()=>{};
  const context={...core,...geometry,...shots,...packets,...hitGeometry,...visibility,Math,console,
    W,H,sceneProjection:createProjection(W,H),SIM_STEP:1/60,Y_BUCKETS:32,engageWorldY:.04,
    state:core.GAME_STATE.PLAYING,simulationTime:fixture.clock,TYPE_STATS:{grunt:{scale:1}},
    enemyBuckets:geometry.createEnemyBuckets(32),collisionPadding:0,collisionSweep:{},collisionHits:[],collisionDamage:{},
    activeWardens:[],visibilityOccluders:[{left:0,right:W,top:0,bottom:140}],
    bossHitShape:()=>null,projectedBossHitTime:()=>Infinity,wardenAuraFactor,
    audio:{hit:noop},burst:noop,rng:()=>.99,defeatEnemy:enemy=>{enemy.dead=true;},
    run:{...core.createCleanRun(),waveTime:fixture.clock,bossTime:0,
      enemies:[{...fixture.enemy,hp:10,shield:0,scale:1}],
      bullets:[{...fixture.bullet,power:3,hitsLeft:1,bouncesLeft:0,logicalMultiplicity:1}]},
  };
  vm.createContext(context);
  for(const name of ['rebuildBuckets','resolveProjectileContacts','collidePlayerBullets']){
    const definition=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(definition,`actual ${name} exists`);vm.runInContext(definition[0],context);
  }
  context.rebuildBuckets();
  const enemy=context.run.enemies[0],bullet=context.run.bullets[0];
  assert.equal(enemy.damageEligible,true,'the entire body clears a conservative140px HUD plus18px margin');
  const sweep=hitGeometry.prepareProjectileSweep(context.sceneProjection,bullet);
  assert.equal(geometry.projectedEnemyHitTime(sweep,enemy.hitGeometry),0,'unchanged narrow phase includes this contact');
  context.collidePlayerBullets();
  assert.equal(enemy.hp,7,'the production broad phase must deliver the detected contact to damage');
  assert.equal(bullet.dead,true);assert.deepEqual(Array.from(bullet.hitIds),[enemy.id]);
});

test('indexed world bounds enclose both endpoint centres with the maximum narrow-phase radii',()=>{
  for(const [W,H]of [[320,568],[390,844],[1365,768],[844,390]])for(const type of ['grunt','heavy','shield','transport','technical']){
    const projection=createProjection(W,H);
    for(const direction of [-1,1]){
      const enemy={type,x:.17,y:.65,previousX:.16,previousY:.65-direction*.006,bob:2};
      const body=hitGeometry.prepareEnemyHitGeometry(projection,enemy,Math.min(122,H*.17,W*.28),1,1-1/60);
      const rx=Math.max(body.current.radiusX,body.previous.radiusX),ry=Math.max(body.current.radiusY,body.previous.radiusY);
      for(const end of [body.previous,body.current])for(const dx of [-rx,rx])for(const dy of [-ry,ry]){
        const point=shots.unprojectGround(projection,end.x+dx,end.y+dy);
        assert.ok(point.x>=body.bounds.minX-1e-10&&point.x<=body.bounds.maxX+1e-10,`${W}px ${type} horizontal envelope`);
        assert.ok(point.y>=body.bounds.minY-1e-10&&point.y<=body.bounds.maxY+1e-10,`${W}px ${type} depth envelope`);
      }
    }
  }
});
