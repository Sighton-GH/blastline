import test from 'node:test';
import assert from 'node:assert/strict';
import {assessObservedKillVisibility} from '../tools/visibility-evidence.mjs';

const kill=id=>({id,death:{hp:0,time:2.1,y:.0198,alpha:.49,impactExposure:{exposed:true,fullyClear:false},
  exact:{time:2,y:.02,alpha:.5,visible:true,bodyClear:false,damageEligible:true,visibleDrawFrames:20}}});
const observation=()=>({state:{kills:1},audit:{killViz:{kills:1}},deaths:[kill(1),
  {id:2,death:{hp:1,time:3,y:.895,alpha:1,visible:{fullyClear:true},exact:null}}]});

test('visibility evidence retains corpse drift and contact removals without mislabelling them as hidden kills',()=>{
  const input=observation(),result=assessObservedKillVisibility(input);
  assert.equal(input.deaths.every(record=>record.death.alpha===1&&record.death.exact?.alpha===1),false,'the old all-dead-rAF expression fails this valid sequence');
  assert.equal(result.complete,true);assert.equal(result.eventsExposed,true);assert.equal(result.observedBodiesExposed,true);
  assert.equal(result.kills.length,1);assert.equal(result.removals.length,1);assert.equal(result.unexplainedRemovals.length,0);
  assert.equal(result.corpseAlphaObservations[0].observed.alpha,.49);assert.equal(result.corpseAlphaObservations[0].event.alpha,.5);
});

test('visibility evidence cannot pass by filtering missing, duplicated or genuinely obscured kills',()=>{
  for(const mutate of [data=>data.state.kills++,data=>data.audit.killViz.kills++,data=>data.deaths.push(kill(1)),data=>data.deaths[0].death.exact=null]){
    const data=observation();mutate(data);assert.equal(assessObservedKillVisibility(data).complete,false);
  }
  const missing=observation();missing.deaths[0].death.exact=null;
  assert.equal(assessObservedKillVisibility(missing).unexplainedRemovals.length,1);
  for(const change of [{alpha:0},{visible:false},{damageEligible:false}]){
    const data=observation();Object.assign(data.deaths[0].death.exact,change);
    assert.equal(assessObservedKillVisibility(data).eventsExposed,false);
  }
  const occluded=observation();occluded.deaths[0].death.impactExposure.exposed=false;
  assert.equal(assessObservedKillVisibility(occluded).observedBodiesExposed,false);
  const undrawn=observation();undrawn.deaths[0].death.exact.visibleDrawFrames=0;
  assert.equal(assessObservedKillVisibility(undrawn).neverDrawnKills.length,1,'presentation gap remains explicit');
});
