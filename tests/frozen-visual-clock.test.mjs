import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installFrozenVisualClock } from '../tools/frozen-visual-clock.mjs';

const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const section = (start, end) => {
  const first = game.indexOf(start), last = game.indexOf(end, first);
  assert.ok(first >= 0 && last > first, 'actual runtime functions must remain available');
  return game.slice(first, last);
};
const resume = section('function resumeGame()', '\nfunction returnHome()');
const loop = section('function loop(timestamp)', '\nasync function boot()');

function execute(resumeAt, install) {
  const callbacks = [], sandbox = {
    performance: { now: () => resumeAt },
    requestAnimationFrame: callback => callbacks.push(callback),
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`
    let state='paused',resumeState='playing',lastTimestamp=1000,ambientTime=0;
    let frameCounter=0,renderAlpha=1,qaFrozen=true,accumulator=0,updates=0;
    const ACTIVE_STATES=['playing','boss','recovery'],GAME_STATE={PAUSED:'paused'};
    const run={boss:null},SIM_STEP=1/60,MAX_CATCHUP_STEPS=6,frameSamples=[];
    const setState=next=>{state=next;},consumeHitStopTime=x=>x;
    const applyScreenShake=()=>{},draw=()=>{},adaptRenderQuality=()=>{};
    const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),update=()=>{updates++;};
    ${resume}\n${loop}
    (${install.toString()})();
    resumeGame();
    requestAnimationFrame(loop);
    globalThis.observe=()=>({ambientTime,updates,state,frameCounter});
  `, context);
  callbacks.shift()(12345);
  callbacks.shift()(12361.7);
  return sandbox.observe();
}

test('old mixed frozen and Resume clocks advance ambience without advancing gameplay', () => {
  const oldClock = function () {
    const raf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = callback => raf(() => callback(1000));
  };
  const early = execute(900, oldClock), late = execute(1100, oldClock);
  assert.equal(early.ambientTime, .1);
  assert.equal(late.ambientTime, 0);
  assert.equal(early.updates, 0);
  assert.equal(late.updates, 0);
});

test('the actual frozen visual clock keeps both callbacks stationary across native Resume times', () => {
  for (const resumeAt of [100,900,950,999,1000,1100,1500]) {
    const result = execute(resumeAt, installFrozenVisualClock);
    assert.equal(result.ambientTime, 0, 'decorative time must not change');
    assert.equal(result.updates, 0, 'frozen gameplay must not advance');
    assert.equal(result.state, 'playing', 'native Resume still restores the state');
    assert.equal(result.frameCounter, 2, 'both actual draw callbacks execute');
  }
});
