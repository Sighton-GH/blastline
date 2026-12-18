import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_LIBRARY } from '../src/core.mjs';
import { gateChoiceView, gateSignLines, GATE_LANE_NAMES } from '../src/gate-labels.mjs';

test('every production gate retains complete effects and all neutral-lane choices',()=>{
  for(const neutralLane of [0,1,2])for(let i=0;i<GATE_LIBRARY.length;i++) {
    const lanes=[0,1,2].filter(lane=>lane!==neutralLane),gates=[GATE_LIBRARY[i],GATE_LIBRARY[(i+1)%GATE_LIBRARY.length]].map((g,j)=>({...g,lane:lanes[j]}));
    const view=gateChoiceView({neutralLane,gates:[...gates].reverse()});
    assert.equal(view.neutralLabel,`${GATE_LANE_NAMES[neutralLane]} · NO CHANGE`);
    assert.deepEqual(view.choices.map(c=>c.lane),lanes);
    for(let j=0;j<gates.length;j++)assert.deepEqual(view.choices[j].effects,gates[j].title.split(' / '));
  }
});

test('physical shorthand preserves numeric values and leaves full labels to the panel',()=>{
  assert.deepEqual(gateSignLines('+16 SQUAD / −12% FIRE RATE'),['+16','−12%']);
  assert.deepEqual(gateSignLines('+1 POWER / WIDE FORM'),['+1','WIDE']);
  for(const gate of GATE_LIBRARY)assert.equal(gateSignLines(gate.title).length,gate.title.split(' / ').length);
});
