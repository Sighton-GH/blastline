import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BOSS_IMPACT_MASK, BOSS_IMPACT_MAX_ALPHA, BOSS_IMPACT_SECONDS, bossImpactAlpha } from '../src/boss-impact.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => source.match(new RegExp(`function ${name}\\([^]*?\\n}`))[0];
const observation = source.match(/bossVisualAudit\(\) \{([^]*?)\n    },/)[1];

test('read-only boss observation matches actual selected phase/mask rig draws through every image tier and lean', () => {
  for (const height of [80, 160, 240]) for (const lean of [0, .0005, -.05, .05]) for (const hitFlash of [0, .04, .085]) {
    const images = { full: { width: 305, height: 346 }, lod: { width: 121, height: 137 }, micro: { width: 47, height: 53 } };
    const expectedImage = height < 100 ? images.micro : height < 210 ? images.lod : images.full;
    // Deliberately different phase-source dimensions catch base-image assumptions.
    const phase = { width: expectedImage.width + 11, height: expectedImage.height + 3 };
    const mask = { width: expectedImage.width, height: expectedImage.height };
    const phases = new WeakMap([[expectedImage, [null, phase]]]);
    const pose = { screen: { x: 180, y: 400, visible: true }, height, bob: -1.7, sway: .9,
      lean, liftL: .6, liftR: .1, strideAmp: .32 };
    const run = { boss: { x: .2, previousX: -.1, y: .6, previousY: .4, phase: 2, hitFlash, shotFlash: 0 }, telegraphs: [] };
    const actual = [], calls = [];
    let tx = 0, ty = 0, rotation = 0;
    const ctx = { globalAlpha: 1, save() {}, restore() {}, translate(x, y) { tx += x; ty += y; }, rotate(r) { rotation += r; },
      drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh) {
        actual.push({ image, alpha: this.globalAlpha, crop: { sx, sy, sw, sh }, points: [[dx, dy], [dx + dw, dy], [dx + dw, dy + dh], [dx, dy + dh]].map(([x, y]) => ({
          x: tx + x * Math.cos(rotation) - y * Math.sin(rotation), y: ty + x * Math.sin(rotation) + y * Math.cos(rotation) })) });
      } };
    const dependencies = { ctx, run, renderAlpha: .25, lerp: (a, b, t) => a + (b - a) * t,
      bossPose: (boss, y, x) => { calls.push({ y, x }); return pose; }, sceneProjection: {},
      horizonFade: () => 1, litMicroLodAssets: { boss: images.micro }, microLodAssets: {},
      litLodAssets: { boss: images.lod }, lodAssets: {}, litAssets: { boss: images.full }, runtimeAssets: { boss: images.full },
      drawActorShadow: () => true, roadHalfWidth: () => 100, bossPhaseSprites: phases,
      actorMask: (image, name) => { assert.equal(image, expectedImage); assert.equal(name, BOSS_IMPACT_MASK); return mask; },
      BOSS_IMPACT_MASK, bossImpactAlpha, clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)) };
    const api = new Function(...Object.keys(dependencies), `${definition('drawBossRig')}\n${definition('bossRenderImage')}\n${definition('drawBoss')}\nreturn {drawBoss, observe(){${observation}}};`)(...Object.values(dependencies));
    api.drawBoss();
    const result = api.observe();
    assert.equal(result.drawn, true);
    assert.deepEqual(calls, [{ y: .45, x: -.024999999999999994 }, { y: .45, x: -.024999999999999994 }]);
    assert.equal(actual.length, hitFlash ? 6 : 3);
    assert.deepEqual(actual.slice(0, 3).map(call => call.alpha), [1, 1, 1], 'armor remains fully opaque');
    if (hitFlash) assert.deepEqual(actual.slice(3).map(call => call.alpha),
      [bossImpactAlpha(hitFlash), bossImpactAlpha(hitFlash), bossImpactAlpha(hitFlash)]);
    assert.equal(run.boss.hitFlash, hitFlash, 'rendering cannot alter impact timing');
    assert.deepEqual(result.asset, { width: phase.width, height: phase.height });
    result.quads.forEach((quad, index) => {
      assert.deepEqual(quad.points, actual[index].points);
      assert.deepEqual(quad.crop, actual[index].crop);
      assert.deepEqual(quad.source, { width: actual[index].image.width, height: actual[index].image.height });
    });
    const points = actual.flatMap(item => item.points);
    assert.deepEqual(result.bounds, { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
      top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) });
  }
});

test('warm boss feedback retains the original timer and fixed-step fade without washing out armor', () => {
  assert.equal(BOSS_IMPACT_MASK, 'halt', 'existing amber alpha mask adds no new texture allocation');
  assert.equal(BOSS_IMPACT_MAX_ALPHA, .12);
  assert.equal(BOSS_IMPACT_SECONDS, .085);
  let timer = .085, previous = Infinity, positiveStates = 0;
  while (timer > 0) {
    const alpha = bossImpactAlpha(timer);
    assert.ok(alpha > 0 && alpha < previous);
    assert.ok(Math.abs(alpha / BOSS_IMPACT_MAX_ALPHA - timer / .085) < 1e-15);
    previous = alpha; positiveStates++; timer = Math.max(0, timer - 1 / 60);
  }
  assert.equal(positiveStates, 6);
  assert.equal(bossImpactAlpha(0), 0);
  assert.equal(bossImpactAlpha(-1), 0);
  assert.equal(bossImpactAlpha(2), .12);
});
