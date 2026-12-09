import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import { eliteForWave, eliteRewardPoints, planWaveEvents } from '../src/encounters.mjs';
import { createProjection } from '../src/projection.mjs';
import { prepareEnemyHitGeometry } from '../src/enemy-hit-geometry.mjs';
import { enemyOpacity, measureEnemyVisibility } from '../src/enemy-visibility.mjs';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => {
  const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
  assert.ok(match, `production function ${name} exists`);
  return match[0];
};

// Complete scheduling reference from preserved control 3ab0e4b, before the
// isolated first-third change. It is not a simulation of combat or a gate.
function originalPlanWaveEvents(rng, wave, duration = 30) {
  const w = Math.floor(Number.isFinite(wave) ? wave : 1);
  if (w < 4) return [];
  const bossWave = w % 3 === 0;
  const pool = bossWave ? ['surge', 'strafe'] : ['elite', 'surge', 'strafe'];
  let count = 1;
  if (w >= 9 && !bossWave) count = 2;
  else if (w >= 7 && rng() < .5) count = 2;
  count = Math.min(count, pool.length);
  const events = [];
  const picks = [...pool];
  if (w === 4) events.push({ kind: 'elite', at: 0 });
  else for (let i = 0; i < count; i++) {
    const index = Math.floor(rng() * picks.length);
    events.push({ kind: picks.splice(index, 1)[0], at: 0 });
  }
  const late = Math.max(7, duration * .62);
  for (let i = 0; i < events.length; i++) {
    const slot = (i + .5 + rng() * .45) / events.length;
    events[i].at = core.clamp(+(5 + (late - 5) * slot).toFixed(2), 5, Math.max(6, duration - 6));
  }
  return events.sort((a, b) => a.at - b.at);
}

test('time enrage unlocks support without advancing the health phase', () => {
  for (const phase of [1, 2, 3]) {
    assert.equal(core.bossAttackPatternCount(phase, 0), phase === 1 ? 2 : phase === 2 ? 4 : 5);
    assert.equal(core.bossAttackPatternCount(phase, core.BOSS_ENRAGE_AT - 1 / 60), phase === 1 ? 2 : phase === 2 ? 4 : 5);
    assert.equal(core.bossAttackPatternCount(phase, core.BOSS_ENRAGE_AT), phase === 3 ? 5 : 4);
    assert.equal(core.bossAttackPatternCount(phase, 10_000), phase === 3 ? 5 : 4);
  }
});

test('actual enraged phase-one attacks use existing warnings and escorts, leaving HP and safe gaps intact', () => {
  for (const difficulty of ['recruit', 'veteran', 'elite']) {
    const warnings = [], formations = [];
    const c = { ...core, Math, config: core.getWaveConfig(12, difficulty),
      run: { wave: 12, bossTime: core.BOSS_ENRAGE_AT, player: { x: .31 },
        boss: { hp: 82_944, maxHp: 82_944, phase: 1, dmgGate: .5, invulnTimer: 0, attackSerial: 0 } },
      addTelegraph: (lane, time, kind, boss, options) => warnings.push({ lane, time, kind, ...options }),
      spawnFormation: (formation, count) => formations.push({ formation, count }),
    };
    vm.createContext(c); vm.runInContext(definition('spawnBossAttack'), c);
    const intact = { hp: c.run.boss.hp, maxHp: c.run.boss.maxHp, phase: c.run.boss.phase, gate: c.run.boss.dmgGate, invulnTimer: c.run.boss.invulnTimer };
    for (let i = 0; i < 4; i++) c.spawnBossAttack();
    assert.deepEqual(warnings.map(x => x.kind), ['boss-aimed', 'lane-gap', 'lane-gap', 'suppression', 'suppression']);
    assert.equal(warnings[0].time, .95, 'phase-one aimed warning retains its full reaction window');
    assert.equal(warnings[0].targetX, .31);
    assert.equal(warnings[0].speed, .47 * c.config.pressure);
    assert.deepEqual(warnings.slice(1, 3).map(x => x.time), [.9, .9]);
    assert.deepEqual(warnings.slice(3).map(x => x.time), [.78, .78]);
    assert.ok(warnings.every(x => x.damage === 1), 'time enrage does not silently increase shot damage');
    assert.equal(new Set(warnings.slice(1, 3).map(x => x.lane)).size, 2);
    assert.equal(new Set(warnings.slice(3).map(x => x.lane)).size, 2);
    assert.deepEqual(formations, [{ formation: 'split-lane', count: 22 }]);
    assert.deepEqual({ hp: c.run.boss.hp, maxHp: c.run.boss.maxHp, phase: c.run.boss.phase, gate: c.run.boss.dmgGate, invulnTimer: c.run.boss.invulnTimer }, intact);
    c.run.bossTime = core.BOSS_ENRAGE_AT - 1 / 60;
    c.run.boss.attackSerial = 3;
    formations.length = 0;
    c.spawnBossAttack();
    assert.equal(formations.length, 0, 'the same phase-one serial does not summon escorts before enrage');
  }
});

test('earlier elite scheduling retains event choices, other event times and RNG consumption on every difficulty', () => {
  let moved = 0;
  for (const difficulty of ['recruit', 'veteran', 'elite']) for (const wave of [4, 5, 6, 7, 10, 13, 16, 25]) for (let seed = 1; seed <= 24; seed++) {
    const duration = core.getWaveConfig(wave, difficulty).duration;
    const originalRandom = core.mulberry32(seed), currentRandom = core.mulberry32(seed);
    let beforeCalls = 0, afterCalls = 0;
    const before = originalPlanWaveEvents(() => { beforeCalls++; return originalRandom(); }, wave, duration);
    const after = planWaveEvents(() => { afterCalls++; return currentRandom(); }, wave, duration);
    assert.equal(afterCalls, beforeCalls);
    assert.equal(currentRandom(), originalRandom(), 'the next seeded draw remains identical');
    assert.deepEqual(after.map(e => e.kind).sort(), before.map(e => e.kind).sort(), 'no event is added or discarded');
    for (const event of after) {
      const original = before.find(e => e.kind === event.kind);
      if (event.kind === 'elite') {
        assert.ok(event.at <= duration / 3 && event.at >= 5);
        assert.ok(event.at <= original.at);
        if (event.at < original.at) moved++;
      } else assert.equal(event.at, original.at);
    }
  }
  assert.ok(moved > 100, 'the test exercises genuinely rescheduled elites');
});

test('actual slow elite clears the firing margin before the wave ends after earlier scheduling', () => {
  const wave = 13, config = core.getWaveConfig(wave, 'veteran');
  let times;
  for (let seed = 1; seed <= 200; seed++) {
    const before = originalPlanWaveEvents(core.mulberry32(seed), wave, config.duration).find(e => e.kind === 'elite');
    const after = planWaveEvents(core.mulberry32(seed), wave, config.duration).find(e => e.kind === 'elite');
    if (before && after && before.at > config.duration * .55) { times = { before: before.at, after: after.at }; break; }
  }
  assert.ok(times, 'a seeded late-elite scheduling witness exists');
  const actualElite = spawnAt => {
    const c = { ...core, Math, config, rng: () => .99, simulationTime: spawnAt, enemySerial: 0,
      run: { ...core.createCleanRun(1, 'veteran'), wave, enemies: [], enemiesSpawned: 0 },
      pools: { enemies: { take: value => ({ ...value }) } }, eliteRewardPoints,
      addFloater() {}, addTrauma() {}, triggerHitStop() {}, audio: { bossPhase() {} },
    };
    vm.createContext(c);
    vm.runInContext(source.match(/const TYPE_STATS = Object\.freeze\(\{[^]*?\n\}\);/)[0], c);
    for (const name of ['spawnEnemy', 'spawnElite']) vm.runInContext(definition(name), c);
    const enemy = c.spawnElite(eliteForWave(wave));
    return { enemy, renderScale: vm.runInContext('TYPE_STATS[run.enemies[0].type].scale', c) };
  };
  const before = actualElite(times.before), after = actualElite(times.after);
  const preserved = enemy => Object.fromEntries(Object.entries(enemy).filter(([key]) => key !== 'spawnedAt'));
  assert.deepEqual(preserved(after.enemy), preserved(before.enemy), 'all actor stats, speed, lane and initial position stay identical');
  // Representative desktop DOM HUD rectangle from the retained layout audit.
  // This is an unimpeded production-spawn/geometry regression, not browser proof.
  const projection = createProjection(1365, 768);
  const hud = [{ left: 302.5, right: 1062.5, top: 10, bottom: 66 }];
  const eligibilityTime = (spawnAt, specimen) => {
    const enemy = { ...specimen.enemy };
    const nearHeight = Math.min(122, 768 * .17, 1365 * .28) * specimen.renderScale;
    for (let step = 0; step < 3600; step++) {
      const elapsed = step / 60;
      enemy.y = enemy.previousY = -.05 + enemy.speed * elapsed;
      const geometry = prepareEnemyHitGeometry(projection, enemy, nearHeight, spawnAt + elapsed);
      const visible = measureEnemyVisibility(projection, geometry.current, enemyOpacity(enemy.y), hud);
      if (visible.fireEligible) return spawnAt + elapsed;
    }
    throw Error('elite never becomes eligible');
  };
  const oldTime = eligibilityTime(times.before, before), newTime = eligibilityTime(times.after, after);
  assert.ok(oldTime > config.duration, `old named elite only clears the firing margin at ${oldTime}s`);
  assert.ok(newTime < config.duration, `new named elite clears the firing margin by ${newTime}s`);
  assert.ok(oldTime - newTime > 6, 'earlier real exposure is substantial, not a one-frame threshold tweak');
});

test('all four existing boss counters remain unchanged across all difficulty starting profiles', () => {
  const c = { Math };
  vm.createContext(c);
  vm.runInContext(source.match(/const BOSS_ARCHETYPES = \[[^]*?\n\];/)[0], c);
  const archetypes = vm.runInContext('BOSS_ARCHETYPES', c);
  for (const difficulty of ['recruit', 'veteran', 'elite']) {
    const base = core.createCleanRun(1, difficulty).player;
    const plain = { ...base, pierce: 0, criticalChance: 0, fireRate: 5.2, bulletSpeed: 1, projectiles: 1, plates: 0 };
    const prepared = { ...base, pierce: 2, criticalChance: .12, fireRate: 12, bulletSpeed: 1.45, projectiles: 3, plates: 6 };
    const maximum = { ...base, pierce: 5, criticalChance: .6, fireRate: 40, bulletSpeed: 2.4, projectiles: 6, plates: 40 };
    const expected = [[.35, .3 + 5.2 / 45 + 1 / 14, .59, .5], [.798, .3 + 12 / 45 + 1.45 / 14, .77, .74], [1, 1, 1, 1]];
    [plain, prepared, maximum].forEach((player, scenario) => archetypes.forEach((archetype, index) => {
      assert.ok(Math.abs(archetype.gate(player) - expected[scenario][index]) < 1e-12, `${difficulty}/${archetype.id}/${scenario}`);
    }));
  }
});
