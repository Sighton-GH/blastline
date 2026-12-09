import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGAGEMENT_Y } from '../src/core.mjs';
import { createProjection } from '../src/projection.mjs';
import { prepareEnemyHitGeometry, prepareProjectileSweep } from '../src/enemy-hit-geometry.mjs';
import { enemyOpacity, measureEnemyVisibility } from '../src/enemy-visibility.mjs';
import { createEnemyBuckets, indexEnemy, findAimTarget, collectProjectileHits } from '../src/combat-geometry.mjs';

const scales={grunt:1,gunner:1.04,shield:1.18,heavy:1.34,demolition:1.2,sprinter:.9,reflector:1.12,swarmer:1.02,warden:1.16,bulwark:1.45,sapper:.95,transport:1.9,technical:1.35};

test('omitting only explicitly ineligible entries preserves exact indexed contacts and aim across layouts',()=>{
  let seed=0xdec8;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const types=Object.keys(scales),depthCount=32;
  for(const [width,height] of [[320,568],[390,844],[1365,768],[844,390]]){
    const projection=createProjection(width,height),all=createEnemyBuckets(depthCount),eligible=createEnemyBuckets(depthCount);
    const occluders=[{left:0,right:width,top:0,bottom:66},{left:8,right:Math.min(250,width-8),top:72,bottom:110}];
    const enemies=Array.from({length:220},(_,id)=>{
      const x=random()*1.8-.9,y=random()*.98;
      const enemy={id,type:types[id%types.length],x,y,previousX:x+(random()-.5)*.018,previousY:y-random()*.006,
        bob:random()*6,dead:id%19===0,charmed:id%23===0};
      enemy.hitGeometry=prepareEnemyHitGeometry(projection,enemy,Math.min(122,height*.17,width*.28)*scales[enemy.type],3,3-1/60);
      enemy.damageEligible=measureEnemyVisibility(projection,enemy.hitGeometry.current,enemyOpacity(y),occluders).damageEligible;
      if(id%29===0)delete enemy.damageEligible;
      return enemy;
    });
    for(const enemy of enemies){indexEnemy(all,depthCount,enemy);if(enemy.damageEligible!==false)indexEnemy(eligible,depthCount,enemy);}
    assert.ok(eligible.usedRecords>0&&eligible.usedRecords<all.usedRecords);
    const oldScratch=[],newScratch=[];
    for(let i=0;i<1200;i++){
      const bullet={previousX:random()*2.2-1.1,previousY:random()*1.1,x:random()*2.2-1.1,y:random()*1.1,
        radius:i%2?.004:.01,lastHitId:i%7===0?i%220:-1,hitIds:i%11===0?[i%220,(i+1)%220]:null};
      const sweep=prepareProjectileSweep(projection,bullet);
      const original=collectProjectileHits(all,depthCount,bullet,ENGAGEMENT_Y,0,oldScratch,sweep).map(h=>[h.enemy.id,h.t]);
      const filtered=collectProjectileHits(eligible,depthCount,bullet,ENGAGEMENT_Y,0,newScratch,sweep).map(h=>[h.enemy.id,h.t]);
      assert.deepEqual(filtered,original,`${width}×${height} swept query ${i}`);
      assert.equal(findAimTarget(eligible,depthCount,bullet,ENGAGEMENT_Y)?.id??null,
        findAimTarget(all,depthCount,bullet,ENGAGEMENT_Y)?.id??null,`${width}×${height} aim query ${i}`);
    }
  }
});
