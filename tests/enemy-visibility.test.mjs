import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGAGEMENT_Y, HAZE_ENTRY_Y } from '../src/core.mjs';
import { createProjection } from '../src/projection.mjs';
import { prepareEnemyHitGeometry } from '../src/enemy-hit-geometry.mjs';
import { enemyOpacity, measureEnemyVisibility, recordEnemyExposure, recordEnemyDraw, recordEnemyDeath } from '../src/enemy-visibility.mjs';

test('ordinary enemies are concealed on spawn, then fade into view before full opacity',()=>{
  assert.equal(enemyOpacity(-.1),0);assert.equal(enemyOpacity(HAZE_ENTRY_Y),0);
  assert.equal(enemyOpacity(HAZE_ENTRY_Y+.005),0,'do not render an almost invisible silhouette');
  assert.ok(Math.abs(enemyOpacity((HAZE_ENTRY_Y+ENGAGEMENT_Y)/2)-.5)<1e-12);
  assert.equal(enemyOpacity(ENGAGEMENT_Y),1);assert.equal(enemyOpacity(.8),1);
});

test('an exposed part of the body can be hit before the enemy can fire',()=>{
  const p={width:1365,height:768}, hud=[{left:302.5,right:1062.5,top:10,bottom:66}];
  const shape={x:680,y:71.6,radiusX:12,radiusY:12.24};
  const result=measureEnemyVisibility(p,shape,1,hud);
  assert.ok(Math.abs(result.top-59.36)<1e-12);
  assert.equal(result.bodyClear,false);assert.equal(result.damageEligible,true);assert.equal(result.fireEligible,false);
  shape.y=95;
  assert.equal(measureEnemyVisibility(p,shape,1,hud,result),result);
  assert.equal(result.bodyClear,true);assert.equal(result.damageEligible,true);
  assert.equal(result.fireEligible,false,'only outgoing fire requires the 18px margin');
  shape.y=97;measureEnemyVisibility(p,shape,1,hud,result);assert.equal(result.fireEligible,true);
  measureEnemyVisibility(p,shape,.5,hud,result);
  assert.equal(result.visible,true);assert.equal(result.damageEligible,false,'a body still in the haze cannot be hit');assert.equal(result.fireEligible,false);
});

test('side HUD only excludes intersecting bodies and reused results reset',()=>{
  const p={width:1365,height:768}, side=[{left:18,right:298,top:76,bottom:259}],out={};
  const shape={x:680,y:160,radiusX:20,radiusY:45};
  measureEnemyVisibility(p,shape,1,side,out);assert.equal(out.damageEligible,true);
  shape.x=280;measureEnemyVisibility(p,shape,1,side,out);assert.equal(out.bodyClear,false);
  measureEnemyVisibility(p,shape,1,[],out);assert.equal(out.damageEligible,true);
  measureEnemyVisibility(p,null,1,[],out);
  assert.equal(out.damageEligible,false);assert.equal(out.visible,false);assert.equal(out.fireEligible,false);
});

test('adjacent HUD rectangles can conceal a body together; exposed screen edges still count',()=>{
  const p={width:300,height:600},shape={x:8,y:62,radiusX:12,radiusY:10};
  const hud=[{left:0,right:20,top:10,bottom:62},{left:0,right:20,top:62,bottom:80}];
  assert.equal(measureEnemyVisibility(p,shape,1,hud).visible,false);
  hud[1].left=10;
  const exposed=measureEnemyVisibility(p,shape,1,hud);
  assert.equal(exposed.bodyClear,false);assert.equal(exposed.damageEligible,true);assert.equal(exposed.fireEligible,false);
  shape.x=-12;
  assert.equal(measureEnemyVisibility(p,shape,1,[]).damageEligible,false,'touching the screen edge does not expose a body');
});

test('projected placements let visible enemies take damage while reserving attacks for a clear body',()=>{
  for(const [width,height] of [[390,844],[1365,768],[844,390],[320,568]]) {
    const p=createProjection(width,height),hud=[{left:width*.25,right:width*.75,top:0,bottom:66}];
    for(const [type,scale] of Object.entries({grunt:1,gunner:1.04,shield:1.18,heavy:1.34,bulwark:1.45,warden:1.16,technical:1.35,transport:1.9,sapper:.95})) {
      let reachable=false, canFire=false;
      for(const x of [-.65,0,.65])for(let step=0;step<=80;step++) {
        const y=step/100,enemy={type,x,y,bob:0};
        const geometry=prepareEnemyHitGeometry(p,enemy,Math.min(122,height*.17,width*.28)*scale,0);
        const v=measureEnemyVisibility(p,geometry.current,enemyOpacity(y),hud);
        assert.equal(v.damageEligible,v.visible&&v.alpha===1);
        if(v.damageEligible){reachable=true;assert.ok(v.alpha>0&&v.right>0&&v.left<width&&v.bottom>0&&v.top<height);}
        if(v.fireEligible){
          canFire=true;assert.equal(v.alpha,1);assert.equal(v.bodyClear,true);
          for(const r of hud)assert.ok(v.right<=r.left-18||v.left>=r.right+18||v.bottom<=r.top-18||v.top>=r.bottom+18);
        }
      }
      assert.ok(reachable,`${width}x${height} ${type} can enter combat`);
      assert.ok(canFire,`${width}x${height} ${type} can clear the firing margin`);
    }
  }
});

test('exposure, live draw and exact death records distinguish hidden gaps and undrawn kills',()=>{
  const e={y:.2},v={visible:true,damageEligible:true,bodyClear:true,left:1,right:9,top:20,bottom:40};
  recordEnemyExposure(e,v,1);recordEnemyExposure(e,v,1.2);
  recordEnemyExposure(e,{...v,visible:false,damageEligible:false},2);
  recordEnemyExposure(e,v,3);recordEnemyExposure(e,v,3.1);
  assert.ok(Math.abs(e.visibleSeconds-.3)<1e-12);
  recordEnemyDraw(e,v,1,5);recordEnemyDraw(e,v,1,5);recordEnemyDraw(e,v,1.1,6);recordEnemyDraw(e,v,3,9);
  assert.equal(e.visibleDrawFrames,3);assert.ok(Math.abs(e.visibleDrawSeconds-.1)<1e-12);
  e.visibility=v;const run={};recordEnemyDeath(run,e,3.2);v.top=-999;e.y=-1;
  assert.equal(e.deathAudit.bounds.top,20);assert.equal(e.deathAudit.y,.2);assert.equal(run.killViz.drawnKills,1);
  const emerging={y:(HAZE_ENTRY_Y+ENGAGEMENT_Y)/2,visibility:{...v,bodyClear:false},visibleDrawFrames:0};recordEnemyDeath(run,emerging,4);
  const hidden={y:.15,visibility:{...v,visible:false,bodyClear:false,damageEligible:false}};recordEnemyDeath(run,hidden,5);
  assert.equal(emerging.deathAudit.visible,true);assert.ok(Math.abs(emerging.deathAudit.alpha-.5)<1e-12);
  assert.equal(run.killViz.onScreen,2);assert.equal(run.killViz.hidden,1);
  assert.equal(run.killViz.neverDrawn,2);assert.equal(run.killViz.hudObscured,2);
});
