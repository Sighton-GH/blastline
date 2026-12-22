import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bossEntryBounds, visibleBossEntry } from '../src/boss-entry.mjs';
import { createProjection, projectGround, projectedPixels, horizonFade } from '../src/projection.mjs';
import { clamp, GAME_STATE } from '../src/core.mjs';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';
import { bossRigDefinition } from '../src/boss-rig.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => source.match(new RegExp(`function ${name}\\([^]*?\\n}`))[0];
const types = new Function(`return ${source.match(/const TYPE_STATS = Object\.freeze\((\{[^]*?\n\})\);/)[1]}`)();
function actualPose(viewport) {
  const projection = createProjection(viewport.width, viewport.height);
  const pose = new Function('TYPE_STATS', 'sceneProjection', 'W', 'H', 'clamp', 'projectToScreen', 'projectedPixels', 'bossRigDefinition', 'runtimeAssets', 'lerp', `${definition('bossPose')}; return bossPose;`)(
    types, projection, viewport.width, viewport.height, clamp,
    (x, y, result) => projectGround(projection, x, y, result), projectedPixels, bossRigDefinition, {}, (a, b, t) => a + (b - a) * t);
  return { projection, pose };
}
// Representative responsive rectangles; the native browser runner separately
// measures all required live layouts. These are regression inputs, not a claim
// that a synthetic test establishes the current CSS bounds.
const portrait = { width: 390, height: 844 };
const portraitHud = [{ left: 6, right: 384, top: 6, bottom: 54 }, { left: 10, right: 380, top: 105, bottom: 184.5 }];
const landscape = { width: 844, height: 390 };
const landscapeHud = [{ left: 42, right: 802, top: 10, bottom: 66 }, { left: 8, right: 218, top: 110, bottom: 196.28125 }];

test('whole-art envelope contains actual marching draw rectangles at extreme lean and stride', () => {
  const rectangles = [];
  const drawRig = new Function('ctx', `${definition('drawBossRig')}; return drawBossRig;`)({ drawImage: (...args) => rectangles.push(args.slice(5)) });
  for (const viewport of [portrait, landscape, { width: 1365, height: 768 }]) {
    const { pose } = actualPose(viewport);
    for (const y of [.16, .5, .75]) for (const vx of [-2, 0, 2]) for (let phase = 0; phase < 24; phase++) {
      const value = pose({ x: 0, y, vx, stridePhase: phase * Math.PI / 12 });
      const bounds = bossEntryBounds(value, 305 / 346);
      rectangles.length = 0;
      drawRig({ width: 305, height: 346 }, value.height, value.liftL, value.liftR, value.strideAmp);
      for (const [x, top, width, height] of rectangles) for (const [cx, cy] of [[x, top], [x + width, top], [x, top + height], [x + width, top + height]]) {
        const px = value.screen.x + value.sway + cx * Math.cos(value.lean) - cy * Math.sin(value.lean);
        const py = value.screen.y + value.bob + cx * Math.sin(value.lean) + cy * Math.cos(value.lean);
        assert.ok(px >= bounds.left && px <= bounds.right && py >= bounds.top && py <= bounds.bottom, 'actual rig corner fits its staging envelope');
      }
    }
  }
});

test('actual projected boss is opaque and clear of portrait and short-landscape HUDs at staged entry', () => {
  for (const [viewport, hud] of [[portrait, portraitHud], [landscape, landscapeHud]]) {
    const { projection, pose } = actualPose(viewport);
    const entry = visibleBossEntry(y => pose({ x: 0, y, vx: 0, stridePhase: 0 }), 305 / 346, viewport, hud);
    assert.equal(entry.clear, true);
    assert.equal(horizonFade(projection, entry.y), 1);
    assert.ok(entry.y >= .16 && entry.y <= .75);
  }
});

test('actual reframe moves forward on rotation and preserves encounter state', () => {
  const boss = { x: 0, previousX: 0, y: -.12, previousY: -.12, hp: 173, maxHp: 320, phase: 2,
    attackTimer: .437, attackSerial: 5, invulnTimer: 0, dmgGate: .63, stridePhase: 1.2, vx: 0, archetype: 'reaper' };
  const run = { boss };
  function reframe(viewport, occluders) {
    const { pose } = actualPose(viewport);
    return new Function('run', 'runtimeAssets', 'W', 'H', 'bossPose', 'visibleBossEntry', 'bossOccluders', 'bossRigDefinition', `${definition('reframeBoss')}; return reframeBoss;`)(
      run, { boss: { width: 305, height: 346 } }, viewport.width, viewport.height, pose, visibleBossEntry, () => occluders, bossRigDefinition)();
  }
  const preserved = Object.fromEntries(Object.entries(boss).filter(([key]) => !['y', 'previousY', 'entry'].includes(key)));
  reframe(portrait, portraitHud);
  const originalY = boss.y;
  const rotated = reframe(landscape, landscapeHud);
  assert.equal(rotated.bodyClear, true);
  assert.ok(boss.y > originalY);
  assert.equal(boss.previousY, boss.y, 'a layout correction cannot create swept movement');
  const forwardY = boss.y;
  reframe(portrait, portraitHud);
  assert.equal(boss.y, forwardY, 'rotating back does not rewind the approach');
  assert.deepEqual(Object.fromEntries(Object.entries(boss).filter(([key]) => !['y', 'previousY', 'entry'].includes(key))), preserved);
});

test('entry search finds an interior clear interval even when both endpoints are occluded', () => {
  const pose = y => ({ screen: { x: 50, y: y * 100 }, height: 10 });
  const viewport = { width: 100, height: 100 };
  const occluders = [{ left: 0, right: 100, top: 0, bottom: 22 }, { left: 0, right: 100, top: 65, bottom: 100 }];
  const entry = visibleBossEntry(pose, 1, viewport, occluders, { margin: 0 });
  assert.equal(entry.clear, true);
  assert.ok(entry.y > .32 && entry.y < .33);
});

test('impossible layouts remain explicit failures and never move an existing boss backward', () => {
  const pose = y => ({ screen: { x: 50, y: y * 100 }, height: 50 });
  const viewport = { width: 100, height: 100 };
  const occluders = [{ left: 0, right: 100, top: 0, bottom: 100 }];
  assert.deepEqual(visibleBossEntry(pose, 1, viewport, occluders).clear, false);
  assert.equal(visibleBossEntry(pose, 1, viewport, occluders).y, .75);
  assert.equal(visibleBossEntry(pose, 1, viewport, occluders, { minimum: .8 }).y, .8);
});

test('actual production update admits first boss warning at the same 1.05-second combat time for every entry depth', () => {
  for (const y of [.16, .18, .54, .63, .72, .75]) {
    const c = createLoopFixture(source);
    c.state = GAME_STATE.BOSS;
    c.run.boss = { x: 0, y, hp: 320, maxHp: 320, phase: 1, attackTimer: 1.05, attackSerial: 0,
      archetype: 'juggernaut', stridePhase: 0, lastPlant: 0, invulnTimer: 0, hitFlash: 0, shotFlash: 0 };
    c.config.bossCadence = 2;
    c.burst = () => {}; c.updateBossSpecial = () => {};
    const warnings = [];
    c.spawnBossAttack = () => { warnings.push(c.run.bossTime); c.run.boss.attackSerial++; };
    for (let step = 0; step < 62; step++) c.update(1 / 60);
    assert.equal(warnings.length, 0, `no early warning at entry ${y}`);
    c.update(1 / 60);
    assert.equal(warnings.length, 1, `warning admitted at entry ${y}`);
    assert.ok(Math.abs(warnings[0] - 1.05) < 1e-9);
    assert.equal(c.run.boss.hp, 320);
    assert.equal(c.run.boss.invulnTimer, 0);
  }
});
