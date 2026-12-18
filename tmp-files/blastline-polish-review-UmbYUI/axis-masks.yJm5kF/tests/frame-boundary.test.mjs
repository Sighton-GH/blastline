import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { installFrameProbe } from '../tools/browser-metrics.mjs';

test('draw probe counts complete background images independently of clear policy', async () => {
  class Context { constructor(id) { this.canvas = { id }; } drawImage() { return 'drawn'; } clearRect() {} }
  const sandbox = { CanvasRenderingContext2D:Context, innerWidth:390, innerHeight:844,
    document:{timeline:{currentTime:100}}, performance:{now:()=>101} };
  vm.createContext(sandbox);
  await installFrameProbe({addInitScript:fn=>vm.runInContext(`(${fn.toString()})();`, sandbox)});
  const probe = sandbox.__blastlineFrameProbe; probe.active=true;
  const game = new Context('game'), cache = new Context('cache');
  game.clearRect(0,0,390,844);
  assert.equal(probe.draws.length,0);
  assert.equal(game.drawImage({},0,0,390,844),'drawn');
  game.drawImage({},12,20,30,40); cache.drawImage({},0,0,390,844);
  game.drawImage({},0,0,390,800); game.drawImage({},0,0,100,100,0,0,390,844);
  assert.equal(probe.draws.length,1);
  game.drawImage({},0,0,390,844);
  assert.equal(probe.draws.length,2, 'real repeated scene draws are not hidden by rAF deduplication');
});
