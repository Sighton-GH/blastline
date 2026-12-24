// Execute production spawning, including its actual RNG draws and enemy speeds.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import * as core from '../src/core.mjs';
import { bulwarkHitCap } from '../src/encounters.mjs';

const revision = process.env.BLASTLINE_FORMATION_REVISION;
const source = revision
  ? execFileSync('git', ['show', `${revision}:src/game.js`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' })
  : fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const audited = source.includes('auditWaves(value');

function runtime({ wave = 5, difficulty = 'elite', seed = 1029, audit = false } = {}) {
  const context = {
    ...core, bulwarkHitCap, Math, console, rng: core.mulberry32(seed),
    simulationTime: 123, enemySerial: 0, hordeSerial: 0,
    config: core.getWaveConfig(wave, difficulty),
    pools: { enemies: { take: value => ({ ...value }) } },
    run: { ...core.createCleanRun(seed, difficulty), wave, waveTime: 18,
      enemies: [], enemiesSpawned: 0,
      waveAudit: audit ? { pulses: [], truncatedPulses: 0 } : null },
  };
  vm.createContext(context);
  for (const pattern of [
    /const FORMATIONS = [^;]+;/,
    /const TYPE_STATS = Object\.freeze\(\{[^]*?\n\}\);/,
    /const FORMATION_ENTRY_SECONDS = [^;]+;/,
  ]) {
    const match = source.match(pattern);
    if (match) vm.runInContext(match[0], context);
  }
  for (const name of ['chooseEnemyType', 'spawnEnemy', 'formationLanes', 'spawnFormation', 'clampToLaneLocal']) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    assert.ok(match, `actual ${name} source exists`);
    vm.runInContext(match[0], context);
  }
  return context;
}

// A lower bound on ordinary movement includes demolition's slower lurch phase.
// Temporary Frost/Shock effects and pause time are deliberately not erased.
const fadedLead = enemy => (core.HAZE_ENTRY_Y - enemy.y) / (enemy.speed * (enemy.type === 'demolition' ? .85 : 1));

test('actual two-file column starts to show within six unimpeded combat seconds', () => {
  const c = runtime();
  const existing = { id: -1, type: 'grunt', x: 0, y: .4, dead: false, hp: 3 };
  c.run.enemies.push(existing);
  const before = JSON.stringify(existing);
  const count = c.spawnFormation('column', 69);
  const actors = c.run.enemies.slice(1);
  assert.ok(count > 0, 'column emits a real pulse');
  assert.equal(actors.length, count);
  assert.equal(c.run.enemiesSpawned, count);
  assert.equal(c.run.enemies[0], existing);
  assert.equal(JSON.stringify(existing), before, 'existing actor is neither moved nor removed');
  assert.equal(new Set(actors.map(e => e.lane)).size, 1);
  const longestLead = Math.max(...actors.map(fadedLead));
  assert.ok(longestLead <= 6 + 1e-12, `actual slowest column actor starts ${longestLead}s fully faded`);
  for (const actor of actors) {
    assert.equal(actor.formation, 'column');
    assert.ok(fadedLead(actor) <= 6 + 1e-12, `${actor.type} waits ${fadedLead(actor)} seconds fully faded`);
    assert.ok(Math.abs(actor.y - (core.HAZE_ENTRY_Y - .008 - actor.hordeRow * .029)) < 1e-12, 'original row spacing is retained');
  }
  for (const row of new Set(actors.map(e => e.hordeRow))) {
    const group = actors.filter(e => e.hordeRow === row);
    assert.ok(group.length <= 2, 'column retains two files');
    assert.equal(new Set(group.map(e => e.x)).size, group.length);
  }
});

test('opening swarms introduce sprinters on wave two and keep swarmers out of the opening chapter', () => {
  for (let wave = 1; wave <= 6; wave += 1) {
    const c = runtime({ wave, seed: 209 });
    const next = c.rng;
    let first = true;
    c.rng = () => {
      if (!first) return next();
      first = false;
      return .2; // Force the opening swarm branch; the rest is real seeded RNG.
    };
    assert.ok(c.spawnFormation(undefined, 84) > 0);
    const types = new Set(c.run.enemies.map(e => e.type));
    assert.deepEqual([...types].sort(), wave === 1 ? ['grunt'] : ['grunt', 'sprinter']);
  }
});

test('actual formation positions and speed variants respect the faded-entry budget', () => {
  for (const difficulty of ['recruit', 'veteran', 'elite']) {
    for (const wave of [1, 5, 8, 14]) {
      for (const formation of ['wall', 'wedge', 'column', 'staggered', 'protected-core', 'split-lane', undefined]) {
        const c = runtime({ wave, difficulty, seed: 400 + wave });
        const count = c.spawnFormation(formation, 84);
        assert.ok(count > 0, `${difficulty}/${wave}/${formation} emits a real pulse`);
        assert.equal(count, c.run.enemies.length);
        assert.equal(count, c.run.enemiesSpawned);
        for (const enemy of c.run.enemies) {
          assert.ok(fadedLead(enemy) <= 6 + 1e-12,
            `${difficulty}/wave${wave}/${formation}/${enemy.type}/row${enemy.hordeRow}: ${fadedLead(enemy)}s`);
          const bounds = core.laneBounds(enemy.lane, .018);
          assert.ok(enemy.x >= bounds.min && enemy.x <= bounds.max, 'actual lane containment is retained');
        }
      }
    }
  }
});

test('optional actual pulse telemetry leaves actor output and RNG state unchanged', { skip: !audited }, () => {
  const plain = runtime({ seed: 201 }), observed = runtime({ seed: 201, audit: true });
  for (const formation of ['column', 'wedge', 'split-lane']) {
    assert.equal(observed.spawnFormation(formation, 69), plain.spawnFormation(formation, 69));
    assert.equal(JSON.stringify(observed.run.enemies), JSON.stringify(plain.run.enemies));
  }
  assert.equal(observed.rng(), plain.rng());
  const pulses = observed.run.waveAudit.pulses;
  assert.ok(pulses.length > 0);
  assert.equal(pulses.reduce((sum, p) => sum + p.spawned, 0), observed.run.enemiesSpawned);
  for (const pulse of pulses) {
    assert.equal(pulse.simulationTime, 123);
    assert.equal(pulse.time, 18);
    assert.equal(pulse.lastEnemyId - pulse.firstEnemyId + 1, pulse.spawned);
  }
  assert.equal(pulses[0].columnsPerLane, 2);
  assert.equal(pulses[0].rowGap, .029);
});

test('full runtime actor pool rejects a pulse without deleting or moving actors', () => {
  const c = runtime();
  c.run.enemies = Array.from({ length: core.MAX_ACTIVE_ENEMIES }, (_, id) => ({ id, dead: true, x: .1, y: .5 }));
  const before = JSON.stringify(c.run.enemies);
  assert.equal(c.spawnFormation('column', 84), 0);
  assert.equal(JSON.stringify(c.run.enemies), before);
  assert.equal(c.run.enemiesSpawned, 0);
});
