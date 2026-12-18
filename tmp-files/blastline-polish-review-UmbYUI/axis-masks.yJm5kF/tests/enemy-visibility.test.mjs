import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGAGEMENT_Y } from '../src/core.mjs';
import { createProjection } from '../src/projection.mjs';
import { prepareEnemyHitGeometry } from '../src/enemy-hit-geometry.mjs';
import { enemyOpacity, measureEnemyVisibility, recordEnemyExposure, recordEnemyDraw, recordEnemyDeath } from '../src/enemy-visibility.mjs';

test('ordinary entry is fully opaque at the existing gameplay floor',()=>{
  assert.equal(enemyOpacity(-.1),0);assert.equal(enemyOpacity(0),0);
  assert.equal(enemyOpacity(ENGAGEMENT_Y/2),.5);
  assert.equal(enemyOpacity(ENGAGEMENT_Y),1);assert.equal(enemyOpacity(.8),1);
});

test('a visible foot point cannot stand in for a HUD-covered body',()=>{
  const p={width:1365,height:768}, hud=[{left:302.5,right:1062.5,top:10,bottom:66}];
  const shape={x:680,y:71.6,radiusX:12,radiusY:12.24};
  const result=measureEnemyVisibility(p,shape,1,hud);
  assert.ok(Math.abs(result.top-59.36)<1e-12);assert.equal(result.bodyClear,false);assert.equal(result.damageEligible,false);
  shape.y=95;
  assert.equal(measureEnemyVisibility(p,shape,1,hud,result),result);
  assert.equal(result.bodyClear,true);assert.equal(result.damageEligible,false,'18px safety margin applies to the body');
  shape.y=97;measureEnemyVisibility(p,shape,1,hud,result);assert.equal(result.damageEligible,true);
  measureEnemyVisibility(p,shape,.5,hud,result);assert.equal(result.visible,true);assert.equal(result.damageEligible,false);
});

test('side HUD only excludes intersecting bodies and reused results reset',()=>{
  const p={width:1365,height:768}, side=[{left:18,right:298,top:76,bottom:259}],out={};
  const shape={x:680,y:160,radiusX:20,radiusY:45};
  measureEnemyVisibility(p,shape,1,side,out);assert.equal(out.damageEligible,true);
  shape.x=280;measureEnemyVisibility(p,shape,1,side,out);assert.equal(out.bodyClear,false);
  measureEnemyVisibility(p,shape,1,[],out);assert.equal(out.damageEligible,true);
  measureEnemyVisibility(p,null,1,[],out);assert.equal(out.damageEligible,false);assert.equal(out.visible,false);
});

test('8748 projected placements keep eligible bodies opaque, on-screen and clear of HUD',()=>{
  let checked=0;
  for(const [width,height] of [[390,844],[1365,768],[844,390],[320,568]]) {
    const p=createProjection(width,height),hud=[{left:width*.25,right:width*.75,top:0,bottom:66}];
    for(const [type,scale] of Object.entries({grunt:1,gunner:1.04,shield:1.18,heavy:1.34,bulwark:1.45,warden:1.16,technical:1.35,transport:1.9,sapper:.95})) {
      let reachable=false;
      for(const x of [-.65,0,.65])for(let step=0;step<=80;step++) {
        const y=step/100,enemy={type,x,y,bob:0};
        const geometry=prepareEnemyHitGeometry(p,enemy,Math.min(122,height*.17,width*.28)*scale,0);
        const v=measureEnemyVisibility(p,geometry.current,enemyOpacity(y),hud);checked++;
        if(v.damageEligible){reachable=true;assert.equal(v.alpha,1);assert.equal(v.bodyClear,true);assert.ok(v.top>=0&&v.bottom<=height);for(const r of hud)assert.ok(v.right<=r.left-18||v.left>=r.right+18||v.bottom<=r.top-18||v.top>=r.bottom+18);}
      }
      assert.ok(reachable,`${width}x${height} ${type} can enter combat`);
    }
  }
  assert.equal(checked,8748);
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
  const hidden={y:.15,visibility:{...v,bodyClear:false},visibleDrawFrames:0};recordEnemyDeath(run,hidden,4);
  assert.equal(run.killViz.onScreen,1);assert.equal(run.killViz.neverDrawn,1);assert.equal(run.killViz.hudObscured,1);
});
