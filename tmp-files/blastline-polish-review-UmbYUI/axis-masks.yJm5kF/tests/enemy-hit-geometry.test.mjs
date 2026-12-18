import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ACTIVE_ENEMIES } from '../src/core.mjs';
import { createProjection } from '../src/projection.mjs';
import { unprojectGround } from '../src/projectiles.mjs';
import { enemyHull, prepareEnemyHitGeometry, prepareProjectileSweep } from '../src/enemy-hit-geometry.mjs';
import { createEnemyBuckets, clearEnemyBuckets, indexEnemy, collectProjectileHits, projectedEnemyHitTime, findAimTarget } from '../src/combat-geometry.mjs';

const scales={grunt:1,gunner:1.04,shield:1.18,heavy:1.34,demolition:1.2,sprinter:.9,reflector:1.12,swarmer:1.02,warden:1.16,bulwark:1.45,sapper:.95,transport:1.9,technical:1.35};
const dimensions=[[390,844],[1365,768],[320,568],[844,390]];
function prepare(projection,e,clock=1){
  e.hitGeometry=prepareEnemyHitGeometry(projection,e,Math.min(122,projection.height*.17,projection.width*.28)*scales[e.type],clock,clock-1/60,e.hitGeometry);
  return e;
}
function screenShot(projection,x0,y0,x1,y1){
  const a=unprojectGround(projection,x0,y0),b=unprojectGround(projection,x1,y1);
  return {previousX:a.x,previousY:a.y,x:b.x,y:b.y,radius:.004,lastHitId:-1};
}
function placeBodyCenter(projection,type,targetX,targetY,nearHeight,clock){
  const hull=enemyHull(type),bobble=Math.sin(clock*8)*.006;
  const scale=(targetY-projection.horizon)/((projection.deckBottom-projection.horizon)+(hull.y+bobble)*nearHeight);
  const ratio=projection.profile.depthRatio;
  const groundX=targetX-hull.x*nearHeight*scale;
  return {
    x:(groundX-projection.centerX)/(projection.width*projection.profile.nearRoadHalf*scale),
    y:(ratio-1/scale)/(ratio-1),
  };
}

test('visible torso, head, side and vehicle hull crossings hit above the feet; clear side misses stay misses',()=>{
  for(const [width,height] of dimensions){
    const projection=createProjection(width,height);
    for(const type of Object.keys(scales)){
      const e=prepare(projection,{id:1,type,x:0,y:.75,previousX:0,previousY:.75,bob:0});
      const shape=e.hitGeometry.current;
      const grid=createEnemyBuckets(16);indexEnemy(grid,16,e);
      // The first shot is born in the torso, as a close front-row weapon can be.
      const paths=[
        [shape.x,shape.y+shape.radiusY*.2,shape.x,shape.y-shape.radiusY*.5],
        [shape.x-shape.radiusX*2,shape.y,shape.x+shape.radiusX*2,shape.y],
        [shape.x-shape.radiusX*1.5,shape.y+shape.radiusY,shape.x+shape.radiusX*.5,shape.y-shape.radiusY],
      ];
      for(const [index,path] of paths.entries()){
        const bullet=screenShot(projection,...path),sweep=prepareProjectileSweep(projection,bullet);
        if(index===0)assert.ok(bullet.previousY<e.y,`${width} ${type}: round starts above feet`);
        assert.deepEqual(collectProjectileHits(grid,16,bullet,.04,0,[],sweep).map(hit=>hit.enemy.id),[1],`${width} ${type}: body route`);
      }
      const miss=screenShot(projection,shape.x+shape.radiusX+6,shape.y+shape.radiusY,
        shape.x+shape.radiusX+6,shape.y-shape.radiusY);
      assert.equal(collectProjectileHits(grid,16,miss,.04,0,[],prepareProjectileSweep(projection,miss)).length,0,`${width} ${type}: outside visible core`);
      if(e.hitGeometry.kind==='vehicle'){
        const corner=screenShot(projection,shape.x+shape.radiusX*.95,shape.y-shape.radiusY*.95,
          shape.x+shape.radiusX*.95,shape.y-shape.radiusY*.8);
        assert.equal(collectProjectileHits(grid,16,corner,.04,0,[],prepareProjectileSweep(projection,corner)).length,0,'empty vehicle roof corners do not take damage');
      }
    }
  }
});

test('moving body grids exactly match exhaustive projected hull contacts and aim selection',()=>{
  let seed=923;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const types=Object.keys(scales);
  for(const [width,height] of dimensions){
    const projection=createProjection(width,height),grid=createEnemyBuckets(16);
    const entries=Array.from({length:220},(_,id)=>{
      const x=random()*1.8-.9,y=random()*.95;
      return prepare(projection,{id,type:types[id%types.length],x,y,previousX:x+(random()-.5)*.035,previousY:y-random()*.008,bob:random()*6,dead:id%19===0,charmed:id%23===0});
    });
    for(const e of entries)indexEnemy(grid,16,e);
    const scratch=[];
    for(let i=0;i<1200;i++){
      const bullet={previousX:random()*2.1-1.05,previousY:random()*1.1,x:random()*2.1-1.05,y:random()*1.1,radius:i%2?.004:.01,lastHitId:i%7===0?i%220:-1,hitIds:i%11===0?[i%220,(i+1)%220]:null};
      const sweep=prepareProjectileSweep(projection,bullet);
      const expected=entries.filter(e=>!e.dead&&!e.charmed&&e.y>=.04&&e.id!==bullet.lastHitId&&!bullet.hitIds?.includes(e.id))
        .map(enemy=>({enemy,t:projectedEnemyHitTime(sweep,enemy.hitGeometry)})).filter(h=>h.t!==Infinity).sort((a,b)=>a.t-b.t||a.enemy.id-b.enemy.id);
      const actual=collectProjectileHits(grid,16,bullet,.04,0,scratch,sweep);
      assert.deepEqual(actual.map(h=>[h.enemy.id,h.t]),expected.map(h=>[h.enemy.id,h.t]));
      if(i<250){
        const aimExpected=entries.filter(e=>!e.dead&&!e.charmed&&e.y>=.04&&e.hitGeometry.aim.y<bullet.y&&Math.abs(e.hitGeometry.aim.x-bullet.x)<=.10)
          .sort((a,b)=>b.hitGeometry.aim.y-a.hitGeometry.aim.y||a.id-b.id)[0]||null;
        assert.equal(findAimTarget(grid,16,bullet,.04)?.id??null,aimExpected?.id??null);
      }
    }
    const allocated=grid.records.length,{columnBits,rowBits}=grid.screen;
    clearEnemyBuckets(grid);for(const e of entries.slice(0,10))indexEnemy(grid,16,e);
    assert.equal(grid.usedRecords,10);assert.equal(grid.records.length,allocated,'indexed records stay bounded and reuse storage');
    assert.equal(grid.screen.columnBits,columnBits,'projected columns reuse their storage');
    assert.equal(grid.screen.rowBits,rowBits,'projected rows reuse their storage');
  }
});

test('projected cell-edge mixed hulls match the oracle through coarse world overlaps',()=>{
  const projection=createProjection(1365,768),grid=createEnemyBuckets(16),clock=1;
  const probe=prepare(projection,{id:-1,type:'grunt',x:0,y:.65,previousX:0,previousY:.65,bob:0},clock);
  indexEnemy(grid,16,probe);
  assert.ok(grid.screen.columns>15&&grid.screen.rows>5,'test corner is inside the projected cell grid');
  const cellW=grid.screen.cellWidth,cellH=grid.screen.cellHeight;
  clearEnemyBuckets(grid);
  const boundaryX=15*cellW,boundaryY=5*cellH,baseHeight=Math.min(122,projection.height*.17,projection.width*.28);
  const specs=[
    ['grunt',.11,-2.4,.012,-.004],
    ['shield',-.13,2.2,-.010,.003],
    ['transport',cellW*.52,1.4,.006,-.002],
    ['technical',-cellW*.48,-1.2,-.007,.002],
  ];
  const entries=specs.map(([type,xOffset,yOffset,moveX,moveY],index)=>{
    const nearHeight=baseHeight*scales[type],at=placeBodyCenter(projection,type,boundaryX+xOffset,boundaryY+yOffset,nearHeight,clock);
    return prepare(projection,{id:index+1,type,x:at.x,y:at.y,previousX:at.x+moveX,previousY:at.y+moveY,bob:0},clock);
  });
  for(const e of entries)indexEnemy(grid,16,e);
  assert.equal(grid.screen.complete,true);
  assert.equal(grid.screen.indexed,grid.usedRecords);
  const paths=[
    [boundaryX+.03,boundaryY-34,boundaryX+.03,boundaryY+34],
    [boundaryX-38,boundaryY+.02,boundaryX+38,boundaryY+.02],
    [boundaryX-30,boundaryY-24,boundaryX+30,boundaryY+24],
    [boundaryX+62,boundaryY-55,boundaryX+62,boundaryY+55],
    [boundaryX-64,boundaryY+31,boundaryX+64,boundaryY+31],
  ];
  const scratch=[];
  let contacts=0,coarseMisses=0;
  for(const path of paths)for(const reverse of [false,true]){
    const [x0,y0,x1,y1]=reverse?[path[2],path[3],path[0],path[1]]:path;
    const bullet=screenShot(projection,x0,y0,x1,y1),sweep=prepareProjectileSweep(projection,bullet);
    assert.equal(sweep.screenBounds.projection,grid.screen.projection);
    const expected=entries.map(enemy=>({enemy,t:projectedEnemyHitTime(sweep,enemy.hitGeometry)}))
      .filter(hit=>hit.t!==Infinity).sort((a,b)=>a.t-b.t||a.enemy.id-b.enemy.id);
    const actual=collectProjectileHits(grid,16,bullet,.04,0,scratch,sweep);
    assert.deepEqual(actual.map(hit=>[hit.enemy.id,hit.t]),expected.map(hit=>[hit.enemy.id,hit.t]));
    contacts+=expected.length;
    for(const enemy of entries){
      const bounds=enemy.hitGeometry.bounds;
      const coarseOverlap=!(sweep.bounds.maxX<bounds.minX||sweep.bounds.minX>bounds.maxX||
        sweep.bounds.maxY<bounds.minY||sweep.bounds.minY>bounds.maxY);
      if(coarseOverlap&&projectedEnemyHitTime(sweep,enemy.hitGeometry)===Infinity)coarseMisses++;
    }
  }
  assert.ok(contacts>0,'corner paths include real projected contacts');
  assert.ok(coarseMisses>0,'corner paths include coarse world overlaps that are not contacts');
});

test('projected queries preserve ordinals across mask words, rebuilds and capacity fallback',()=>{
  const projection=createProjection(1365,768),grid=createEnemyBuckets(16);
  const targets=[31,32,63,64,95,96,191,192,MAX_ACTIVE_ENEMIES-1,MAX_ACTIVE_ENEMIES];
  const entries=Array.from({length:MAX_ACTIVE_ENEMIES+1},(_,id)=>{
    const x=targets.includes(id)?0:.72;
    return prepare(projection,{id,type:'grunt',x,y:.65,previousX:x,previousY:.65,bob:0});
  });
  const body=entries[31].hitGeometry.current;
  const bullet=screenShot(projection,body.x,body.y,body.x,body.y-9);
  const scratch=[];
  const contacts=(p=projection)=>collectProjectileHits(grid,16,bullet,.04,0,scratch,prepareProjectileSweep(p,bullet)).map(hit=>hit.enemy.id);
  for(const enemy of entries.slice(0,MAX_ACTIVE_ENEMIES))indexEnemy(grid,16,enemy);
  assert.deepEqual(contacts(),targets.slice(0,-1));
  entries[32].dead=true;entries[64].charmed=true;
  const liveTargets=targets.filter(id=>id!==32&&id!==64);
  assert.deepEqual(contacts(),liveTargets.slice(0,-1),'eligibility changes apply even after indexing');
  assert.deepEqual(contacts(createProjection(1365,768)),liveTargets.slice(0,-1),'a different projection still uses the world query');
  indexEnemy(grid,16,entries.at(-1));
  assert.deepEqual(contacts(),liveTargets,'oversized inputs fall back without dropping later contacts');
  clearEnemyBuckets(grid);
  indexEnemy(grid,16,entries[96]);
  assert.deepEqual(contacts(),[96],'no candidates survive a cleared grid');
});
