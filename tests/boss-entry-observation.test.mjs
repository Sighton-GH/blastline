import test from 'node:test';
import assert from 'node:assert/strict';
import { assessBossEntrance } from '../tools/boss-entry-observation.mjs';

const boss = { y: .54, phase: 1, hp: 6000, maxHp: 6000 };
const visual = { drawn: true, bounds: { left: 100, right: 220, top: 202, bottom: 400 }, opacity: 1, asset: { width: 305, height: 346 } };
const viewport = { width: 390, height: 844 };
const hud = [{ left: 10, right: 380, top: 105, bottom: 184 }];

test('native entrance observer accepts visible staged depth and requires the full 18px HUD margin', () => {
  assert.equal(boss.y < 0, false, 'the obsolete offscreen-depth assertion rejects this intended visible entrance');
  assert.equal(assessBossEntrance(boss, visual, viewport, hud).pass, true);
  const result = assessBossEntrance(boss, { ...visual, bounds: { ...visual.bounds, top: 201.999 } }, viewport, hud);
  assert.equal(result.clearOfHud, false);
  assert.equal(result.pass, false);
});

test('entrance observer rejects body clipping, bad geometry, translucent art and altered encounter state', () => {
  for (const bounds of [{ ...visual.bounds, left: -.01 }, { ...visual.bounds, right: 390.01 },
    { ...visual.bounds, top: -.01 }, { ...visual.bounds, bottom: 844.01 },
    { ...visual.bounds, right: NaN }, { ...visual.bounds, right: visual.bounds.left }]) {
    assert.equal(assessBossEntrance(boss, { ...visual, bounds }, viewport, []).pass, false);
  }
  for (const changed of [{ ...visual, opacity: .999 }, { ...visual, asset: null }, { ...visual, drawn: false }]) {
    assert.equal(assessBossEntrance(boss, changed, viewport, hud).pass, false);
  }
  for (const changed of [{ ...boss, phase: 2 }, { ...boss, hp: 5999 }, { ...boss, hp: 0, maxHp: 0 }]) {
    assert.equal(assessBossEntrance(changed, visual, viewport, hud).pass, false);
  }
});
