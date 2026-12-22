// Production update, phase transitions, attack selection, warning admission and
// shot delivery; geometry, damage intake and presentation are isolated here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import * as core from '../src/core.mjs';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';

const source = process.env.BLASTLINE_BOSS_PHASE_REVISION
  ? execFileSync('git', ['show', `${process.env.BLASTLINE_BOSS_PHASE_REVISION}:src/game.js`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' })
  : fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => {
  const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
  assert.ok(match, `production function ${name} exists`);
  return match[0];
};
const near = (actual, expected, message) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10, `${message}: ${actual} versus ${expected}`);

function fixture(difficulty = 'veteran', damageSteps = new Map()) {
  const c = createLoopFixture(source);
  const warnings = [], shots = [];
  Object.assign(c, {
    keys: {}, config: core.getWaveConfig(3, difficulty),
    addFloater() {}, burst() {}, explosionBurst() {}, addTrauma() {}, reframeBoss() {}, audio: { bossPhase() {} },
    spawnFormation() {}, damageSquad: () => false,
    // This timing fixture does not claim to validate rendered muzzle geometry.
    bossMuzzle: (boss, side) => ({ x: boss.x + side * .1, y: .2 }),
  });
  c.state = core.GAME_STATE.BOSS;
  c.run.wave = 3;
  c.run.enemies = []; c.run.bullets = []; c.run.enemyBullets = []; c.run.telegraphs = [];
  c.run.player.x = c.run.player.targetX = .52;
  c.run.boss = {
    id: 123, type: 'boss', archetype: 'juggernaut', x: 0, previousX: 0, y: .75, previousY: .75,
    hp: 3000, maxHp: 3000, phase: 1, dmgGate: .35, invulnTimer: 0,
    attackTimer: 1.05, attackSerial: 0, hitFlash: 0, shotFlash: 0, stridePhase: 0, lastPlant: 0,
    rewarded: false,
    audit: { phases: [{ phase: 1, time: 0 }], warnings: 0, shots: 0, firstWarningAt: null, firstShotAt: null },
  };
  c.pools.enemyBullets.take = value => ({ ...value });
  c.pools.telegraphs.take = value => ({ ...value });
  for (const name of ['MAX_ENEMY_BULLETS', 'MAX_WARNED_LANES']) vm.runInContext(source.match(new RegExp(`const ${name} = [^;]+;`))[0], c);
  const warningInset = source.match(/const WARNING_LANE_INSET = [^;]+;/);
  if (warningInset) vm.runInContext(warningInset[0], c);
  if (source.includes('function warnedShotRadius(')) vm.runInContext(definition('warnedShotRadius'), c);
  for (const name of ['updateBossPhase', 'spawnBossAttack', 'addTelegraph', 'spawnEnemyProjectile', 'updateTelegraphs']) vm.runInContext(definition(name), c);
  c.updateBossSpecial = () => {}; c.startBossSpecial = () => false; // covered in boss-moves.test.mjs
  const add = c.addTelegraph, spawn = c.spawnEnemyProjectile;
  c.addTelegraph = (...args) => {
    const warning = add(...args);
    if (warning) warnings.push({ time: c.run.bossTime, lane: warning.lane, kind: warning.kind,
      targetX: warning.targetX, maxTime: warning.maxTime, damage: warning.damage, speed: warning.speed });
    return warning;
  };
  c.spawnEnemyProjectile = (...args) => {
    const shot = spawn(...args);
    if (shot) shots.push({ time: c.run.bossTime, lane: shot.lane, damage: shot.damage, kind: shot.kind });
    return shot;
  };
  let step = 0;
  c.collidePlayerBullets = () => {
    step++;
    if (damageSteps.has(step)) {
      c.run.boss.hp = c.run.boss.maxHp * damageSteps.get(step);
      c.updateBossPhase();
    }
    return false;
  };
  const advance = steps => { for (let i = 0; i < steps; i++) c.update(1 / 60); };
  return { c, warnings, shots, advance };
}

test('rapid real health-phase transitions do not postpone the first warning or its shot', () => {
  // Phase crossings match the timing of the retained Recruit Ordnance witness.
  for (const difficulty of ['recruit', 'veteran', 'elite']) {
    const f = fixture(difficulty, new Map([[47, .63], [84, .27]]));
    f.advance(180);
    near(f.c.run.boss.audit.firstWarningAt, 63 / 60, `${difficulty} original readiness`);
    near(f.c.run.boss.audit.firstShotAt, 106 / 60, `${difficulty} full .72-second phase-two warning`);
    assert.deepEqual(f.warnings[0], { time: f.c.run.boss.audit.firstWarningAt, lane: 2,
      kind: 'boss-aimed', targetX: .52, maxTime: .72, damage: 1, speed: .47 * f.c.config.pressure });
    assert.equal(f.shots[0].damage, 1, 'a later phase does not increase an already-warned shot');
    assert.equal(f.c.run.boss.phase, 3);
    assert.equal(f.c.run.boss.hp, 810, 'no health or lifetime clamp is introduced');
    assert.equal(f.c.run.boss.invulnTimer, 0);
  }
});

test('a phase crossing cannot cancel an already-due attack', () => {
  const f = fixture();
  f.c.run.boss.attackTimer = 0;
  f.c.run.boss.hp = 1800;
  f.c.updateBossPhase();
  f.advance(1);
  assert.equal(f.warnings.length, 1, 'the ready attack must warn on this update');
  near(f.c.run.boss.audit.firstWarningAt, 1 / 60, 'ready attack timestamp');
});

test('phase acceleration still shortens a more distant attack without changing HP phase semantics', () => {
  const f = fixture();
  f.c.run.boss.attackTimer = 2.4;
  f.c.run.boss.hp = 1800;
  f.c.updateBossPhase();
  near(f.c.run.boss.attackTimer, .85, 'existing phase acceleration');
  assert.equal(f.c.run.boss.phase, 2);
  assert.equal(f.c.run.boss.hp, 1800);
  assert.equal(f.c.run.boss.dmgGate, .35);
  assert.equal(f.c.run.boss.invulnTimer, 0);
  f.advance(51);
  assert.equal(f.warnings.length, 1);
  near(f.warnings[0].time, .85, 'accelerated warning timestamp');
});

test('a previously displayed warning keeps its reaction time, target and damage across later phases', () => {
  const f = fixture('veteran', new Map([[80, .27]]));
  f.advance(119);
  near(f.c.run.boss.audit.firstWarningAt, 63 / 60, 'phase-one warning');
  near(f.c.run.boss.audit.firstShotAt, 119 / 60, 'existing .95-second reaction window');
  assert.equal(f.warnings[0].maxTime, .95);
  assert.equal(f.warnings[0].damage, 1);
  assert.equal(f.warnings[0].targetX, .52);
  assert.equal(f.shots[0].damage, 1);
  const covered = new Set(f.c.run.telegraphs.filter(x => !x.fired && !x.dead).map(x => x.lane));
  for (const shot of f.c.run.enemyBullets) if (!shot.dead && !shot.collisionResolved) covered.add(shot.lane);
  assert.ok(covered.size <= 2, 'existing warning admission leaves an escape lane');
});

test('pause freezes the preserved countdown and an accepted warning', () => {
  const f = fixture('veteran', new Map([[47, .63], [84, .27]]));
  f.advance(48);
  const before = { time: f.c.run.bossTime, timer: f.c.run.boss.attackTimer };
  f.c.pauseGame(); f.advance(120);
  assert.equal(f.c.run.bossTime, before.time);
  assert.equal(f.c.run.boss.attackTimer, before.timer);
  f.c.resumeGame(); f.advance(15);
  assert.equal(f.warnings.length, 1);
  const warningTime = f.c.run.telegraphs[0].time;
  f.c.pauseGame(); f.advance(120);
  assert.equal(f.c.run.telegraphs[0].time, warningTime);
  f.c.resumeGame(); f.advance(45);
  near(f.c.run.boss.audit.firstShotAt, 106 / 60, 'pause does not alter combat-time delivery');
});
