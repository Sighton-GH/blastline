import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjection, projectGround, roadHalfWidth } from '../src/projection.mjs';
import { createEnemyBuckets, indexEnemy, collectProjectileHits } from '../src/combat-geometry.mjs';
import {
  SQUAD_INTERCEPT_Y, RIFLE_RADIUS, ORDNANCE_RADIUS, spriteMuzzle, unprojectGround,
  launchVelocity, aimedHostileVelocity, moveProjectile, playerProjectileAlive,
  hostileLineCrossing, projectedBossHitTime,
} from '../src/projectiles.mjs';

test('projectile muzzle projects back to the rendered weapon tip at every reference viewport', () => {
  for (const [width, height] of [[320,568],[390,844],[1365,768],[1920,1080],[844,390]]) {
    const projection = createProjection(width, height);
    for (const x of [-.86,0,.86]) for (const y of [.45,.75,.955]) {
      const muzzle = spriteMuzzle(projection,x,y,80,-.25,-.55,{ bob:2,sway:1,lean:.04 });
      const screen = projectGround(projection,muzzle.x,muzzle.y);
      assert.ok(Math.abs(screen.x - muzzle.screenX) < 1e-9);
      assert.ok(Math.abs(screen.y - muzzle.screenY) < 1e-9);
    }
  }
});

test('ordinary aim is a bounded straight launch with constant speed, including spread', () => {
  const origin={x:0,y:.8};
  const velocity=launchVelocity(origin,{x:.1,y:.4},1.2,.04);
  assert.ok(Math.abs(Math.hypot(velocity.vx,velocity.vy)-1.2)<1e-12);
  const bullet={...origin,...velocity,age:0};
  for(let i=0;i<30;i++) moveProjectile(bullet,1/60);
  assert.equal(bullet.vx,velocity.vx);
  assert.equal(bullet.vy,velocity.vy);
  assert.ok(Math.abs(bullet.x-origin.x-velocity.vx*.5)<1e-12);
  const extreme=launchVelocity(origin,{x:2,y:.799},1,0,Math.PI/5);
  assert.ok(Math.atan2(extreme.vx,-extreme.vy)<=Math.PI/5+1e-12);
});

test('reverse ricochets whose target dies leave the field and release their budget', () => {
  const bullet={x:0,y:.55,vx:0,vy:1,age:0};
  for(let i=0;i<90;i++) moveProjectile(bullet,1/60);
  assert.equal(playerProjectileAlive(bullet),false);
  assert.equal(playerProjectileAlive({x:0,y:.5,age:6}),false);
  assert.equal(playerProjectileAlive({x:NaN,y:.5,age:0}),false);
  assert.equal(playerProjectileAlive({x:0,y:.5,age:1}),true);
});

test('all hostile lane shots land exactly on the warned lane at all source positions and speeds', () => {
  for(const x of [-.75,0,.75]) for(const y of [.14,.4,.7]) for(const targetX of [-.58,0,.58]) for(const speed of [.24,.43,.6,.9]) {
    const velocity=aimedHostileVelocity({x,y},targetX,speed);
    assert.ok(Math.abs(x+velocity.vx*velocity.flightTime-targetX)<1e-12);
    assert.ok(Math.abs(y+velocity.vy*velocity.flightTime-SQUAD_INTERCEPT_Y)<1e-12);
    assert.ok(Math.abs(Math.hypot(velocity.vx,velocity.vy)-speed)<1e-12);
  }
});

test('fast hostile shells hit a moving squad at crossing once, with real near misses', () => {
  const shot={previousX:-.3,previousY:.7,x:.3,y:1.07,radius:.13,damage:2};
  const hit=hostileLineCrossing(shot,-.2,.2);
  assert.ok(hit.hit);
  assert.equal(hit.y,SQUAD_INTERCEPT_Y);
  assert.equal(hostileLineCrossing({...shot,collisionResolved:true},-.2,.2),null);
  assert.equal(hostileLineCrossing({...shot,damage:0},-.2,.2),null);
  assert.equal(hostileLineCrossing(shot,.5,.5).hit,false);
  const edge={previousX:.13001,previousY:.8,x:.13001,y:.95,radius:.13,damage:1};
  assert.equal(hostileLineCrossing(edge,0,0).hit,false);
  assert.equal(hostileLineCrossing({...edge,previousX:.12999,x:.12999},0,0).hit,true);
});

test('Ordnance has an explicit wider kinetic core and grazes only inside that core', () => {
  const count=32, buckets=createEnemyBuckets(count);
  const enemy={id:1,x:0,y:.5,scale:1};
  indexEnemy(buckets,count,enemy);
  const shot={previousX:.045,previousY:.6,x:.045,y:.4,lastHitId:-1,radius:RIFLE_RADIUS};
  assert.equal(collectProjectileHits(buckets,count,shot,.04,.1,[]).length,0);
  assert.equal(collectProjectileHits(buckets,count,{...shot,radius:ORDNANCE_RADIUS},.04,.1,[]).length,1);
  assert.equal(collectProjectileHits(buckets,count,{...shot,previousX:.05,x:.05,radius:ORDNANCE_RADIUS},.04,.1,[]).length,0);
});

test('the visible boss hull is hittable above its feet, in either projectile direction', () => {
  const projection=createProjection(1365,768);
  const foot=projectGround(projection,0,.75);
  const shape={x:foot.x,y:foot.y-90,radiusX:55,radiusY:75};
  const a=unprojectGround(projection,shape.x,shape.y+85);
  const b=unprojectGround(projection,shape.x,shape.y-100);
  assert.ok(a.y<.75,'the shot starts above the old feet-only hit plane');
  const shot={previousX:a.x,previousY:a.y,x:b.x,y:b.y,radius:RIFLE_RADIUS};
  assert.ok(projectedBossHitTime(shot,projection,shape)<1);
  assert.ok(projectedBossHitTime({...shot,previousX:b.x,previousY:b.y,x:a.x,y:a.y},projection,shape)<1);
  const x=shape.x+shape.radiusX+roadHalfWidth(projection,b.y)*RIFLE_RADIUS+2;
  const missA=unprojectGround(projection,x,shape.y+100),missB=unprojectGround(projection,x,shape.y-100);
  assert.equal(projectedBossHitTime({previousX:missA.x,previousY:missA.y,x:missB.x,y:missB.y,radius:RIFLE_RADIUS},projection,shape),Infinity);
});

test('projected boss impact returns simulation time for cross-system hit ordering', () => {
  const projection=createProjection(1365,768);
  const centre=projectGround(projection,0,.55);
  const shape={x:centre.x,y:centre.y,radiusX:30,radiusY:25};
  const entry=unprojectGround(projection,centre.x,centre.y+shape.radiusY);
  const shot={previousX:0,previousY:.8,x:0,y:.2,radius:0};
  const expected=(.8-entry.y)/(.8-.2);
  assert.ok(Math.abs(projectedBossHitTime(shot,projection,shape)-expected)<1e-12);
});
