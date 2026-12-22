import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import * as projectiles from '../src/projectiles.mjs';
import * as packets from '../src/fire-packets.mjs';
import * as projection from '../src/projection.mjs';
import * as flashes from '../src/muzzle-flashes.mjs';
import * as squadFx from '../src/squad-fx.mjs';
import { drawBlueSoldier } from '../src/production-render.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const before = fs.readFileSync(new URL('./fixtures/muzzle-before.js.txt', import.meta.url), 'utf8');
const functions = ['squadLogicalSlots', 'soldierHeightAt', 'squadFormationGeometry', 'squadSlotWorldX',
  'veteranSlotSet', 'squadAnimationFrame', 'squadMuzzle', 'syncQueuedRoster', 'fireBurst', 'drainPlayerVolley',
  'drawPlayer', 'updateEffects', 'compactEntities', 'compactPlain'];

// Execute the actual firing, squad projection, effect-expiry and player drawing
// functions. Only Canvas rasterization, image loading and unrelated enemy/audio
// services are replaced; the browser witness covers the real loaded artwork.
function runtime({ reference = false, width = 390, height = 844, player = {}, seed = 1 } = {}) {
  const run = core.createCleanRun(seed);
  Object.assign(run.player, { troops: 1, veterans: 0, protectedFor: 0, formationDensity: 0, projectiles: 1 }, player);
  const commands = { cores: [], halos: [], bodies: [], fallback: [] }, events = [], rolls = [], stack = [];
  const noop = () => {};
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000',
    save() { stack.push({ globalAlpha: this.globalAlpha, globalCompositeOperation: this.globalCompositeOperation, fillStyle: this.fillStyle }); },
    restore() { Object.assign(this, stack.pop()); },
    // The frozen original painted a dot; the current renderer stamps a star.
    arc(x, y, radius) { if (this.fillStyle === '#fff3a8') commands.cores.push({ x, y, radius, alpha: this.globalAlpha }); },
    drawImage(image, x, y, width, height) {
      if (image.mark) return;
      if (image.star) { commands.cores.push({ x: x + width / 2, y: y + height / 2, radius: width / 2, alpha: this.globalAlpha }); return; }
      if (image.width === 64 && image.height === 64 && this.globalCompositeOperation === 'lighter' && width === height)
        commands.halos.push({ x: x + width / 2, y: y + height / 2, alpha: this.globalAlpha });
    },
    beginPath: noop, fill: noop, ellipse: noop, translate: noop, rotate: noop, strokeText: noop, fillText: noop,
  };
  const image = { width: 100, height: 180 }, sceneProjection = projection.createProjection(width, height);
  let randomState = seed >>> 0;
  const c = {
    ...core, ...projectiles, ...packets, ...flashes, ...projection, ...squadFx,
    Math, VETERAN_SCALE: 1.14, REDUCED_MOTION: false, squadTrack: {}, countScratch: {}, Set, Map, run, ctx, sceneProjection, W: width, H: height, simulationTime: 0,
    projectedPixels: projection.projectedPixels,
    squadLayoutCache: new Map(), squadRosterCacheKey: null, squadRosterCache: null, squadFormationCache: null,
    playerMuzzleSlots: [], playerMuzzlePoints: [], projectionScratchA: {},
    projectToScreen: (x, y, out) => projection.projectGround(sceneProjection, x, y, out),
    worldToScreen: (x, y) => projection.projectGround(sceneProjection, x, y),
    laneHalfWidth: y => projection.roadHalfWidth(sceneProjection, y),
    roadHalfWidth: y => projection.roadHalfWidth(sceneProjection, y),
    runtimeAssets: Object.fromEntries([1, 2, 3, 4].map(frame => [`playerRun${frame}`, image])),
    litMicroLodAssets: {}, microLodAssets: {}, litLodAssets: {}, lodAssets: {}, litAssets: {},
    getMuzzleGlow: () => ({ width: 64, height: 64 }), fxSprite: name => ({ width: 64, height: 64, star: name.startsWith('muzzle-star'), mark: name.startsWith('veteran-kit') }), squadLook: 'blue', LOOK_BY_ID: {}, plainDraw: false, paintLook: image => image, paintVeteranKit() {}, drawActorShadow: () => true,
    drawSprite: (...args) => commands.bodies.push(args), drawBlueSoldier: (...args) => commands.fallback.push(args.slice(1)),
    MAX_PLAYER_BULLETS: 1000, Y_BUCKETS: 32, enemyBuckets: [], engageWorldY: .04,
    pools: { bullets: { take: value => ({ ...value }) }, particles: { release: noop }, floaters: { release: noop } },
    rng: () => { randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0; const n = randomState / 4294967296; rolls.push(n); return n; },
    rebuildBuckets: noop, findAimTarget: () => null, audio: { shot: () => events.push('shot') },
  };
  vm.createContext(c);
  for (const name of functions) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match, `production ${name} exists`);
    vm.runInContext(match[0], c);
  }
  if (reference) vm.runInContext(before, c);
  return { c, run, commands, events, rolls, draw() { commands.cores.length = commands.halos.length = 0; c.drawPlayer(); return commands; } };
}

function exact(value) {
  if (value === undefined) return { $undefined: true };
  if (typeof value === 'number' && !Number.isFinite(value)) return { $number: String(value) };
  if (value === null || typeof value !== 'object') return value;
  if (ArrayBuffer.isView(value)) return { $typed: value.constructor.name, values: Array.from(value) };
  if (Array.isArray(value)) return Array.from(value, exact);
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, exact(value[key])]));
}

test('frozen original functions reproduce one centered veteran flash and the missing moving core', () => {
  for (const lean of [0, -.06, .06]) {
    const r = runtime({ reference: true, player: { veterans: 1, _visualLean: lean } });
    assert.equal(r.c.fireBurst(), 2);
    r.draw();
    assert.equal(r.commands.halos.length, 1);
    assert.equal(r.commands.cores.length, lean ? 0 : 1);
    assert.ok(r.run.bullets.every(b => {
      const origin = projection.projectGround(r.c.sceneProjection, b.originX, b.originY);
      return Math.hypot(origin.x - r.commands.halos[0].x, origin.y - r.commands.halos[0].y) > 1;
    }));
  }
});

test('actual drawPlayer core and halo share each emitted barrel through lean, animation and viewport changes', () => {
  for (const [width, height] of [[390, 844], [1365, 768]]) for (const veterans of [0, 1])
    for (const lean of [0, -.06, .06]) for (const clock of [0, .1, .2, .3]) {
      const r = runtime({ width, height, player: { veterans, _visualLean: lean } });
      r.run.waveTime = clock;
      assert.equal(r.c.fireBurst(), veterans ? 2 : 1);
      r.draw();
      for (const kind of ['cores', 'halos']) {
        assert.equal(r.commands[kind].length, r.run.bullets.length);
        for (const bullet of r.run.bullets) {
          const origin = projection.projectGround(r.c.sceneProjection, bullet.originX, bullet.originY);
          assert.ok(r.commands[kind].some(point => Math.hypot(origin.x - point.x, origin.y - point.y) < 1e-8), `${kind}, veteran=${veterans}, lean=${lean}, clock=${clock}`);
        }
      }
    }
});

test('old ordinary rounds on a current veteran refresh only the barrel that actually emitted', () => {
  const r = runtime({ player: { troops: 2, veterans: 2 } });
  const oldOrdinary = { ...r.run.player, troops: 4, veterans: 0 };
  assert.equal(r.c.fireBurst(), 4);
  r.c.updateEffects(.06);
  const previousBullets = r.run.bullets.length;
  assert.equal(r.c.fireBurst(1, { player: oldOrdinary }), 4);
  assert.ok(r.run.bullets.slice(previousBullets).every(bullet => bullet.barrel === -1));
  assert.equal(r.run.muzzleFlashes.length, 2);
  for (const flash of r.run.muzzleFlashes) {
    assert.equal(flash.left, flashes.MUZZLE_FLASH_LIFETIME);
    assert.ok(Math.abs(flash.right - .015) < 1e-10);
    assert.equal(flash.center, 0);
  }
  r.c.updateEffects(.02);
  r.draw();
  assert.equal(r.commands.cores.length, 2);
  for (const flash of r.run.muzzleFlashes) assert.equal(flash.right, 0);
  for (const slot of r.c.squadLogicalSlots()) {
    const left = r.c.squadMuzzle(slot, true, -1);
    assert.ok(r.commands.cores.some(p => Math.hypot(p.x - left.screenX, p.y - left.screenY) < 1e-8));
  }
  r.c.updateEffects(.056);
  r.draw();
  assert.equal(r.run.muzzleFlashes.length, 0);
  assert.equal(r.commands.cores.length, 0);
  assert.equal(r.commands.halos.length, 0);
});

test('barrel expiry stays independent, rejects impossible barrels and clears a changed visible role', () => {
  const list = [];
  assert.equal(flashes.markMuzzleFlash(list, 0, false, 5), null);
  flashes.markMuzzleFlash(list, 0, true, 5);
  flashes.advanceMuzzleFlashes(list, .06);
  for (let shot = 0; shot < 10; shot++) {
    flashes.markMuzzleFlash(list, 0, true, 1);
    flashes.advanceMuzzleFlashes(list, .02);
    assert.equal(list.length, 1);
    assert.equal(list[0].right, 0);
  }
  flashes.markMuzzleFlash(list, 0, false, 2);
  assert.equal(list[0].left, 0);
  assert.equal(list[0].right, 0);
  assert.equal(list[0].center, flashes.MUZZLE_FLASH_LIFETIME);
  flashes.advanceMuzzleFlashes(list, flashes.MUZZLE_FLASH_LIFETIME);
  assert.equal(list.length, 0);
});

test('saturated volleys create no phantom flash and rendering caches remain bounded at sixty actors', () => {
  const r = runtime({ player: { troops: 90, veterans: 90, formationDensity: 4 } });
  r.c.MAX_PLAYER_BULLETS = 0;
  assert.equal(r.c.fireBurst(), 0);
  assert.equal(r.run.muzzleFlashes.length, 0);
  r.c.MAX_PLAYER_BULLETS = 1000;
  assert.equal(r.c.drainPlayerVolley(), 120);
  r.draw();
  const records = Array.from(r.run.muzzleFlashes), points = Array.from(r.c.playerMuzzlePoints);
  for (let frame = 0; frame < 120; frame++) r.draw();
  assert.equal(r.run.muzzleFlashes.length, 60);
  assert.equal(r.c.playerMuzzleSlots.length, 60);
  assert.equal(r.c.playerMuzzlePoints.length, 180);
  assert.equal(r.commands.cores.length, 120);
  assert.ok(records.every((record, i) => r.run.muzzleFlashes[i] === record));
  assert.ok(points.every((point, i) => r.c.playerMuzzlePoints[i] === point));
  r.run.player.veterans = 0;
  r.draw();
  assert.equal(r.commands.cores.length, 0, 'old veteran effect is not moved onto a new ordinary gun');
});

test('fallback soldier keeps shooting recoil and delegates flashes to the same projected barrels', () => {
  const r = runtime({ player: { veterans: 1, _visualLean: .06 } });
  r.c.runtimeAssets = {};
  r.c.fireBurst(); r.draw();
  assert.equal(r.commands.fallback.length, 1);
  assert.equal(r.commands.fallback[0][4], true, 'shooting recoil remains active');
  assert.equal(r.commands.fallback[0][6], false, 'no second procedural muzzle effect');
  assert.equal(r.commands.cores.length, 2);
});

test('missing squad artwork still draws a bore at each real round origin', () => {
  for (const [width, height] of [[390, 844], [1365, 768]]) for (const veterans of [0, 1]) {
    for (const [lean, clock] of [[0, 0], [-.06, .2], [.06, .31]]) {
      const r = runtime({ width, height, player: { veterans, _visualLean: lean } });
      r.c.runtimeAssets = {};
      r.run.waveTime = clock;
      assert.equal(r.c.fireBurst(), veterans ? 2 : 1);
      r.draw();
      const [fallback] = r.commands.fallback;
      const bores = [];
      let left = 0, top = 0, tilt = 0;
      const noop = () => {};
      drawBlueSoldier({
        globalAlpha: 1,
        save: noop, restore: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
        stroke: noop, fill: noop, arc: noop, fillRect: noop, roundRect: noop,
        createLinearGradient: () => ({ addColorStop: noop }),
        translate(x, y) { left += x; top += y; },
        rotate(angle) { tilt += angle; },
        ellipse(x, y) {
          if (this.fillStyle !== '#07141d') return;
          bores.push({ x: left + x * Math.cos(tilt) - y * Math.sin(tilt),
            y: top + x * Math.sin(tilt) + y * Math.cos(tilt) });
        },
      }, ...fallback);
      assert.equal(bores.length, r.run.bullets.length);
      for (const bullet of r.run.bullets) {
        const origin = projection.projectGround(r.c.sceneProjection, bullet.originX, bullet.originY);
        assert.ok(bores.some(bore => Math.hypot(bore.x - origin.x, bore.y - origin.y) < 1e-8));
      }
    }
  }
});

test('actual original and repaired firing preserve complete gameplay state, RNG and audio order', () => {
  const scenarios = ['ordinary', 'veterans', 'mixed', 'multishot', 'frenzy', 'saturated', 'trained-debt', 'casualties'];
  function play(scenario, reference, seed) {
    const r = runtime({ reference, seed, player: { troops: 8, veterans: scenario === 'ordinary' ? 0 : 3, criticalChance: .43 } });
    if (scenario === 'veterans') r.run.player.veterans = 8;
    if (scenario === 'multishot') r.run.player.projectiles = 6;
    if (scenario === 'frenzy') r.run.frenzyTimer = 2;
    const old = { ...r.run.player };
    if (['saturated', 'trained-debt', 'casualties'].includes(scenario)) r.c.MAX_PLAYER_BULLETS = 0;
    const counts = [r.c.fireBurst(3)];
    if (scenario === 'trained-debt') { r.run.player.troops = 6; r.run.player.veterans = 5; }
    if (scenario === 'casualties') { r.run.player.troops = 2; r.run.player.veterans = 2; }
    r.c.MAX_PLAYER_BULLETS = 1000;
    counts.push(r.c.drainPlayerVolley());
    counts.push(r.c.fireBurst(2, { player: old }));
    const { muzzleFlashes, ...gameplay } = r.run;
    // The path is meant to differ: rounds now fly chest high down the soldier's own lane.
    gameplay.bullets = gameplay.bullets.map(({ x, y, previousX, previousY, vx, vy, weakAim, ...round }) => round);
    return exact({ gameplay, counts, rolls: r.rolls, events: r.events });
  }
  for (const scenario of scenarios) for (const seed of [1, 19, 341])
    assert.deepEqual(play(scenario, false, seed), play(scenario, true, seed), `${scenario}, seed ${seed}`);
});
