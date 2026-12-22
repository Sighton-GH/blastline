import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { nearestLane, clamp } from '../src/core.mjs';
import { mergeCombatFeedback, feedbackText } from '../src/combat-feedback.mjs';

test('production feedback formats each displayed aggregate once and retains every credited point', () => {
  const source=fs.readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
  let formatCalls=0;
  const displayed=[];
  const recycled={feedbackKind:'loss',feedbackDirty:true,feedbackValue:99};
  const c={nearestLane,clamp,mergeCombatFeedback,feedbackText,Math,
    formatCompact:value=>{formatCalls++;return String(value);},
    run:{floaters:[],particles:[],player:{x:0},frenzyTimer:0},
    pools:{floaters:{take:values=>Object.assign(recycled,values)}},simulationTime:0,
    projectToScreen:(x,y)=>({x:200+x,y:300+y,visible:true}),projectionScratchA:{},
    projectedPixels:(_projection,_y,size)=>size,sceneProjection:{},horizonFade:()=>1,enemyOpacity:()=>1,
    W:390,H:844,ctx:{},floaterRectangles:[],
    combatText:{bounds:()=>({left:40,right:40,top:10,bottom:5}),draw:(_ctx,text)=>displayed.push(text)}};
  vm.createContext(c);
  for(const name of ['addFloater','addCombatFloater','drawEffects']) {
    const match=source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match,`actual production ${name} exists`);vm.runInContext(match[0],c);
  }
  for(let frame=0;frame<100;frame++) {
    c.simulationTime=frame/60;
    for(let event=0;event<100;event++)c.addCombatFloater('points',0,.5,1);
    c.drawEffects();
    assert.equal(displayed.at(-1),`+${(frame+1)*100} POINTS`);
    assert.equal(c.run.floaters.length,1);
  }
  assert.equal(c.run.floaters[0].feedbackValue,10000);
  console.log(`formatCalls=${formatCalls}; frames=100; creditedPoints=10000; records=${c.run.floaters.length}`);
  assert.equal(formatCalls,100,'format only the latest visible total, not every intermediate increment');
  c.drawEffects();assert.equal(formatCalls,100,'unchanged redraw reuses its formatted text');
  c.run.floaters.length=0;c.addFloater(0,.5,'READY');
  assert.equal(recycled.feedbackKind,null);assert.equal(recycled.feedbackDirty,false);
  c.drawEffects();assert.equal(displayed.at(-1),'READY');assert.equal(formatCalls,100);
});
