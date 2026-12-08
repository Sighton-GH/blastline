import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { clamp, lerp, mulberry32 } from '../src/core.mjs';
import { createProjection, projectGround, roadHalfWidth } from '../src/projection.mjs';
import { projectileRenderGeometry } from '../src/projectile-render.mjs';

test('ordinary and Ordnance tracers retain travel length at exact fixed-step alpha zero', () => {
  for (const viewport of [[320,568],[390,844],[1365,768],[1920,1080]]) {
    const projection = createProjection(...viewport);
    for (const kind of ['rifle','ordnance']) {
      const shot = { previousX: .1, previousY: .8, x:.1, y:.78, vx:0, vy:-1.2, age:.3, kind, radius:kind==='ordnance'?.01:.004 };
      for (const alpha of [0,.01,.5,1]) {
        const geometry = projectileRenderGeometry(projection,shot,alpha);
        assert.ok(geometry.tail.y > geometry.head.y, `${viewport} ${kind} alpha=${alpha}`);
        assert.ok(Math.abs(geometry.radius - Math.max(.45, shot.radius*roadHalfWidth(projection,geometry.y))) < 1e-9);
      }
    }
  }
});

test('fresh projectile starts at muzzle without a trail extending behind the weapon', () => {
  const shot={previousX:0,previousY:.8,x:0,y:.8,vx:0,vy:-1,age:0,radius:.01};
  const geometry=projectileRenderGeometry(createProjection(390,844),shot,1);
  assert.deepEqual(geometry.head,geometry.tail);
});

test('shared projectile geometry preserves the complete Canvas command stream while projecting once per round', () => {
  const baseline = fs.readFileSync(new URL('./fixtures/projectile-draw-before-geometry-reuse.js.txt', import.meta.url), 'utf8');
  const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const current = game.match(/function drawPlayerBullets\([^]*?\n}/)?.[0];
  assert.ok(current, 'test executes the running game renderer');

  function record(renderer, viewport) {
    const sceneProjection = createProjection(...viewport);
    const random = mulberry32(0x73a1);
    const bullets = Array.from({ length: 1000 }, (_, index) => {
      const x = (random() - .5) * 3.4, y = random() * 1.2 - .05;
      return { x, y, previousX: x - .015, previousY: y + .04, vx: .9, vy: -2.4, age: random() * .7,
        dead: index % 11 === 0, kind: ['rifle', 'ally', 'ordnance'][index % 3], radius: .003 + random() * .006,
        frost: index % 5 === 0, shock: index % 7 === 0, taming: index % 13 === 0 };
    });
    const commands = [];
    const ctx = new Proxy({}, {
      get: (_target, key) => (...args) => commands.push([key, ...args]),
      set: (_target, key, value) => { commands.push([key, value]); return true; },
    });
    let projections = 0;
    const activeShock = { x1: 0, y1: .65, x2: .27, y2: .43, until: 9.08 };
    // The production simulation now clears expired connections before drawing.
    const arcFlashes = renderer === baseline ? [activeShock, { until: 8 }] : new Map([['1:2', activeShock]]);
    const c = vm.createContext({
      ctx, clamp, lerp, sceneProjection, simulationTime: 9, projectionScratchA: {}, projectionScratchB: {},
      roadHalfWidth: y => roadHalfWidth(sceneProjection, y),
      projectToScreen: (x, y, out) => projectGround(sceneProjection, x, y, out),
      projectileRenderGeometry: (...args) => { projections++; return projectileRenderGeometry(...args); },
      bulletRenderScratch: { head: {}, tail: {} }, playerBulletDrawGeometry: [],
      playerBulletDrawGroups: Array.from({ length: 16 }, () => []),
      run: { arcFlashes },
    });
    vm.runInContext(renderer, c);
    const counts = [];
    const scratchSizes = [];
    let firstRecord;
    for (const [frame, alpha, count] of [[0, 0, 1000], [1, .37, 85], [2, 1, 1000], [3, .5, 0]]) {
      c.renderAlpha = alpha;
      c.run.bullets = bullets.slice(0, count);
      for (const bullet of c.run.bullets) bullet.x += .01;
      const before = projections;
      commands.push(['frame', frame]);
      c.drawPlayerBullets();
      const admitted = c.run.bullets.filter(bullet => {
        const y = lerp(bullet.previousY, bullet.y, alpha);
        return !bullet.dead && y > -.1 && y < 1.08;
      });
      counts.push({ measured: projections - before, onePerRound: admitted.length,
        repeated: admitted.reduce((n, bullet) => n + (bullet.kind === 'ordnance' ? 3 : 2), 0) });
      scratchSizes.push(c.playerBulletDrawGeometry.length);
      if (frame === 0) firstRecord = c.playerBulletDrawGeometry[0];
      else assert.equal(c.playerBulletDrawGeometry[0], firstRecord, 'retains scratch rather than replacing each frame');
    }
    return { commands, counts, scratchSizes };
  }

  for (const viewport of [[390, 844], [1365, 768]]) {
    const before = record(baseline, viewport), after = record(current, viewport);
    assert.deepEqual(after.commands, before.commands, `${viewport}: exact position, color, alpha and command order`);
    assert.ok(after.commands.some(command => command[0] === 'arc'), 'actual rifle and Ordnance circles were painted');
    assert.ok(after.commands.some(command => command[0] === 'fillStyle' && command[1] === '#fff2b9'), 'Ordnance glint remained in the command stream');
    for (const [index, sample] of after.counts.entries()) {
      assert.equal(sample.measured, sample.onePerRound);
      assert.equal(before.counts[index].measured, sample.repeated);
      assert.ok(after.scratchSizes[index] <= 1000, 'geometry stays bounded at the physical round cap');
    }
  }
});
