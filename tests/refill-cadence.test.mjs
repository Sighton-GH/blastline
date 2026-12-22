import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_ACTIVE_ENEMIES } from '../src/core.mjs';

const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const schedule = source.match(/    run\.gateTimer -= dt;\n    run\.spawnTimer -= dt;[\s\S]*?(?=    const decisionZoneClear)/)?.[0];
const formation = source.match(/^function spawnFormation\([^]*?^}/m)?.[0];
assert.ok(schedule && formation, 'expected the production refill code');

test('a normal refill spends its cadence only when the actor pool admits a formation', () => {
  const run = {
    wave: 7, waveTime: 10, gateTimer: 1, spawnTimer: 0, gates: [], pendingDescendants: [],
    enemies: Array.from({ length: MAX_ACTIVE_ENEMIES }, () => ({ dead: true })),
  };
  const config = {
    activeTarget: 10, activeCap: MAX_ACTIVE_ENEMIES, duration: 30, spawnInterval: 1,
    hordeSize: 1, enemySpeed: .25, composition: { grunt: 1 },
  };
  let randomDraws = 0;
  const step = new Function(
    'run', 'config', 'MAX_ACTIVE_ENEMIES', 'rng', 'spawnEnemy',
    `let hordeSerial = 0, enemySerial = 0;
    const FORMATION_ENTRY_SECONDS = 4;
    const HAZE_ENTRY_Y = -.06;
    const TYPE_STATS = { grunt: { speed: 1 } };
    const FORMATIONS = ['column'];
    const formationLanes = () => [0];
    const laneBounds = () => ({ min: -.5, max: .5 });
    const laneCenter = () => 0;
    const clampToLaneLocal = x => x;
    const chooseEnemyType = () => 'grunt';
    ${formation}
    return dt => { ${schedule} };`,
  )(run, config, MAX_ACTIVE_ENEMIES, () => { randomDraws += 1; return .5; }, () => run.enemies.push({ dead: false }));

  step(1 / 60);
  assert.ok(run.spawnTimer <= 0, 'the refused refill remains due');
  assert.equal(randomDraws, 0, 'refusal does not spend cadence jitter');
  assert.equal(run.enemies.length, MAX_ACTIVE_ENEMIES);

  run.enemies.pop();
  step(1 / 60);
  assert.equal(run.enemies.length, MAX_ACTIVE_ENEMIES);
  assert.equal(run.enemies.at(-1).dead, false);
  assert.ok(run.spawnTimer > 0, 'the admitted formation starts the cooldown');
});
