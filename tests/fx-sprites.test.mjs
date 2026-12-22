import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createSpriteBank, killPopPose } from '../src/fx-sprites.mjs';

test('effect sprites are painted once and reused for every later stamp', () => {
  let painted = 0;
  const bank = createSpriteBank(() => ({ getContext: () => ({}) }));
  const first = bank('star', 64, () => { painted += 1; });
  assert.equal(bank('star', 64, () => { painted += 1; }), first);
  assert.equal(painted, 1);
  assert.equal(first.width, 64);
});

test('a kill flash swells, then clears completely', () => {
  const start = killPopPose(.26, .26), late = killPopPose(.05, .26), end = killPopPose(0, .26);
  assert.equal(start.alpha, 1);
  assert.ok(late.scale > start.scale && late.alpha < start.alpha && Math.abs(end.alpha) < 1e-12);
});

test('every defeat leaves a flash, and a wipe-out cannot pile up unbounded flashes', () => {
  const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const context = vm.createContext({ run: {}, rng: () => .5, Math });
  vm.runInContext(source.match(/const DECAL_CAP = [^]*?\n}/)[0], context);
  for (let index = 0; index < 500; index += 1) context.addScorch(0, .1, index % 9 === 0, .2);
  assert.equal(context.run.killPops.length, 40);
  assert.ok(context.run.killPops.every(pop => pop.life > 0 && pop.y === .1));
});
