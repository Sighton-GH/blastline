import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { applyTroopDamage, stateAfterTroopDamage, clamp } from '../src/core.mjs';
import { SQUAD_INTERCEPT_Y, hostileLineCrossing } from '../src/projectiles.mjs';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

test('real hostile crossing stops the shot and queues the matching visual consequence', () => {
  for (const [expected, x, plates, protectedFor] of [['loss', 0, 0, 0], ['plates', 0, 1, 0], ['protected', 0, 1, 10], [null, .28, 0, 0]]) {
    const c = createLoopFixture(source);
    const noop = () => {};
    const blocks = [];
    Object.assign(c, { applyTroopDamage, stateAfterTroopDamage, clamp, SQUAD_INTERCEPT_Y, hostileLineCrossing,
      addCombatFloater: noop, addTrauma: noop, burst: noop, audio: { damage: noop, squadBlock: protectedHit => blocks.push(protectedHit) },
      squadFormationGeometry: () => ({ slots: [{ index: 0, y: .955 }], offsets: [0] }),
      projectToScreen: (sx, sy) => ({ x: sx * 100, y: sy * 100, scale: 1 }),
      projectionScratchA: {}, projectionScratchB: {}, soldierHeightAt: () => 20, dropSoldiers: noop, buzz: noop,
    });
    for (const name of ['addSquadImpact', 'damageSquad']) {
      const definition = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
      assert.ok(definition, `real ${name}`);
      vm.runInContext(definition[0], c);
    }
    c.keys.ArrowRight = false;
    Object.assign(c.run.player, { x: 0, targetX: 0, troops: 8, plates, platesMax: plates, protectedFor });
    c.run.enemyBullets.push({ x, y: SQUAD_INTERCEPT_Y - .002, vx: 0, vy: .24, radius: .06, damage: 1, kind: 'enemy', age: 0 });
    c.update(1 / 60);
    const impact = c.run.squadImpacts?.[0];
    assert.equal(impact?.kind ?? null, expected);
    assert.equal(c.run.player.troops, expected === 'loss' ? 7 : 8);
    assert.equal(c.run.player.plates, expected === 'plates' ? 0 : plates);
    assert.equal(c.run.enemyBullets.length, expected ? 0 : 1, 'only a real intercept consumes the projectile');
    if (impact) {
      assert.equal(impact.x, x); assert.equal(impact.y, SQUAD_INTERCEPT_Y);
      if (expected === 'loss') assert.equal(impact.bodyY, .955);
    }
    c.update(1 / 60);
    assert.equal(c.run.squadImpacts?.length || 0, Number(!!expected), 'no duplicate hit after the crossing');
    assert.deepEqual(blocks, expected === 'plates' ? [false] : expected === 'protected' ? [true] : []);
    if (!expected) assert.equal(c.run.enemyBullets[0].collisionResolved, true);
  }
});
