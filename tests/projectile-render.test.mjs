import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { clamp, lerp, mulberry32 } from '../src/core.mjs';
import { createProjection, projectGround, roadHalfWidth } from '../src/projection.mjs';
import { PLAYER_PROJECTILE_TINTS, PLAYER_TRACER_CORES, PLAYER_TRACER_GLOWS, playerProjectileTintIndex, projectileRenderGeometry, drawHostileShotCore } from '../src/projectile-render.mjs';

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

test('shared projectile geometry preserves every tracer and damage-core position while projecting once per round', () => {
  const baseline = fs.readFileSync(new URL('./fixtures/projectile-draw-before-geometry-reuse.js.txt', import.meta.url), 'utf8');
  const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const current = game.match(/function drawPlayerBullets\([^]*?\n}/)?.[0];
  assert.ok(current, 'test executes the running game renderer');

  const groupsPerBand = PLAYER_PROJECTILE_TINTS.length * 2;
  function record(renderer, viewport, most = 240) {
    const sceneProjection = createProjection(...viewport);
    const random = mulberry32(0x73a1);
    const bullets = Array.from({ length: 1000 }, (_, index) => {
      const x = (random() - .5) * 3.4, y = random() * 1.2 - .05;
      return { x, y, previousX: x - .015, previousY: y + .04, vx: .9, vy: -2.4, age: random() * .7,
        dead: index % 11 === 0, kind: ['rifle', 'ally', 'ordnance'][index % 3], radius: .003 + random() * .006,
        frost: index % 3 !== 2, shock: index % 3 !== 2 };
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
      plainDraw: false, projectileRenderGeometry: (...args) => { projections++; return projectileRenderGeometry(...args); },
      bulletRenderScratch: { head: {}, tail: {} }, playerBulletDrawGeometry: [], fxSprite: name => ({ name }), paintTracer() {}, DPR: 1,
      PLAYER_PROJECTILE_TINTS, PLAYER_TRACER_CORES, PLAYER_TRACER_GLOWS, playerProjectileTintIndex, playerBulletGroupsPerBand: groupsPerBand,
      playerBulletDrawGroups: Array.from({ length: renderer === baseline ? 16 : 8 * groupsPerBand }, () => []),
      run: { arcFlashes },
    });
    vm.runInContext(renderer, c);
    const counts = [];
    const scratchSizes = [];
    let firstRecord;
    for (const [frame, alpha, count] of [[0, 0, most], [1, .37, 85], [2, 1, most], [3, .5, 0]]) {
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
    // How the streak is painted is free to change. Where each round is drawn,
    // and the size and colour of its damage core, are not.
    const cores = commands => commands.filter(([name]) => ['frame', 'arc', 'fillStyle'].includes(name));
    assert.deepEqual(cores(after.commands), cores(before.commands), `${viewport}: exact core positions, sizes, colours and order`);
    const heads = new Set(before.commands.filter(([name]) => name === 'lineTo').map(([, x, y]) => `${x}:${y}`));
    const streaks = after.commands.filter(([name, , , , , x]) => name === 'setTransform' && x !== 0);
    assert.ok(streaks.length > 200 && streaks.every(([, , , , , x, y]) => heads.has(`${x}:${y}`)), 'every streak ends on its round');
    assert.deepEqual(after.commands.filter(([name]) => name === 'setTransform').at(-1), ['setTransform', 1, 0, 0, 1, 0, 0], 'the view transform is put back');
    assert.ok(after.commands.some(command => command[0] === 'arc'), 'actual rifle and Ordnance circles were painted');
    assert.ok(after.commands.some(command => command[0] === 'fillStyle' && command[1] === '#fff2b9'), 'Ordnance glint remained in the command stream');
    for (const [index, sample] of after.counts.entries()) {
      assert.equal(sample.measured, sample.onePerRound);
      assert.equal(before.counts[index].measured, sample.repeated);
      assert.ok(after.scratchSizes[index] <= 1000, 'geometry stays bounded at the physical round cap');
    }
    // A crowd of rounds is drawn in fewer calls, but every one is still drawn,
    // once, ending exactly where it is.
    const ends = commands => commands.filter(([name, , , , , x]) => name === 'lineTo' || (name === 'setTransform' && x !== 0))
      .map(command => command.slice(-2).join(':')).sort();
    const fullBefore = record(baseline, viewport, 1000), full = record(current, viewport, 1000);
    const known = new Set(fullBefore.commands.filter(([name]) => name === 'lineTo').map(command => command.slice(-2).join(':')));
    const drawn = ends(full.commands), strokes = commands => commands.filter(([name]) => name === 'stroke' || name === 'drawImage').length;
    const rounds = drawn.filter(end => known.has(end));
    assert.ok(rounds.length > 1200 && rounds.length >= full.commands.filter(([name]) => name === 'drawImage').length);
    assert.ok(strokes(full.commands) < rounds.length * .75, 'the far half shares its strokes');
    const admitted = full.counts.reduce((sum, sample) => sum + sample.onePerRound, 0);
    assert.ok(rounds.length > admitted * .8 && rounds.length <= admitted, 'none is dropped and none is drawn twice');
  }
});

test('the actual renderer keeps each coexisting ammunition color and damage core', () => {
  const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const sceneProjection = createProjection(390, 844);
  const bullets = [
    { x: -.4, kind: 'rifle', tint: '#ffd366' },
    { x: -.2, kind: 'rifle', frost: 1, tint: '#b5eaff' },
    { x: 0, kind: 'rifle', shock: 1, tint: '#ffe477' },
    { x: .2, kind: 'rifle', taming: 1, tint: '#9bffa9' },
    { x: .4, kind: 'ordnance', radius: .01, shock: 1, frost: 1, tint: '#e4ffc8' },
  ].map(bullet => ({ y: .65, previousX: bullet.x, previousY: .67, vx: 0, vy: -1.2, age: .4, radius: .004, ...bullet }));
  const painted = [];
  const ctx = new Proxy({ arc(x, y, radius) { painted.push({ x, y, radius, tint: this.fillStyle }); } }, {
    get: (target, key) => target[key] ?? (() => {}),
  });
  const groupsPerBand = PLAYER_PROJECTILE_TINTS.length * 2;
  const context = vm.createContext({
    ctx, clamp, lerp, sceneProjection, projectileRenderGeometry, renderAlpha: 1, plainDraw: false,
    roadHalfWidth: y => roadHalfWidth(sceneProjection, y),
    run: { bullets }, playerBulletDrawGeometry: [], fxSprite: name => ({ name }), paintTracer() {}, DPR: 1,
    PLAYER_PROJECTILE_TINTS, PLAYER_TRACER_CORES, PLAYER_TRACER_GLOWS, playerProjectileTintIndex, playerBulletGroupsPerBand: groupsPerBand,
    playerBulletDrawGroups: Array.from({ length: 8 * groupsPerBand }, () => []),
  });
  vm.runInContext(game.match(/function drawPlayerBullets\([^]*?\n}/)[0], context);
  context.drawPlayerBullets();
  for (const bullet of bullets) {
    const { head, radius } = projectileRenderGeometry(sceneProjection, bullet, 1);
    assert.ok(painted.some(paint => paint.x === head.x && paint.y === head.y && paint.radius === radius && paint.tint === bullet.tint), bullet.tint);
  }
  assert.equal(painted.length, bullets.length + 1, 'only the actual Ordnance round gets an extra glint');
});

test('hostile sprite follows travel without extending past the damage marker', () => {
  const sprite = { width: 38, height: 70 };
  for (const tail of [{ x: 2, y: 3 }, { x: 10, y: 20 }]) {
    const geometry = { head: { x: 10, y: 20 }, tail, radius: 12 };
    const commands = [];
    const target = {
      save: () => commands.push(['save']), restore: () => commands.push(['restore']),
      transform: (...args) => commands.push(['transform', ...args]),
      drawImage: (...args) => commands.push(['drawImage', ...args]),
    };
    assert.equal(drawHostileShotCore(target, geometry, sprite), true);
    assert.deepEqual(commands.map(([name]) => name), ['save', 'transform', 'drawImage', 'restore']);
    const [, a, b, c, d, x, y] = commands[1];
    const [, used, left, top, width, height] = commands[2];
    assert.equal(used, sprite);
    assert.deepEqual([x, y], [10, 20]);
    const dx = 10 - tail.x, dy = 20 - tail.y;
    const length = Math.hypot(dx, dy);
    assert.ok(Math.abs(-c - (length ? dx / length : 0)) < 1e-10);
    assert.ok(Math.abs(-d - (length ? dy / length : 1)) < 1e-10);
    for (const sx of [left, left + width]) for (const sy of [top, top + height]) {
      assert.ok(Math.hypot(a * sx + c * sy, b * sx + d * sy) <= geometry.radius);
    }
    commands.length = 0;
    assert.equal(drawHostileShotCore(target, { ...geometry, radius: 1 }, sprite), false);
    assert.equal(drawHostileShotCore(target, geometry, null), false);
    assert.deepEqual(commands, []);
  }
});
