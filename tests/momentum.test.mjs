import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import * as momentum from '../src/momentum.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import { streakPitch } from '../src/audio.mjs';

const { MAX_STREAK_MULTIPLIER, frenzyChargeTarget, runOverHooks, streakMilestone, streakMultiplier } = momentum;
const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => source.match(new RegExp(`function ${name}\\([^]*?\\n}`))[0];

test('a streak never pays less than before and keeps climbing past twenty kills', () => {
  let previous = 0;
  for (let kills = 0; kills <= 400; kills += 1) {
    const now = streakMultiplier(kills);
    assert.ok(now >= Math.min(5, 1 + Math.floor(kills / 5)), `${kills} kills`);
    assert.ok(now >= previous && now <= MAX_STREAK_MULTIPLIER); previous = now;
  }
  assert.equal(streakMultiplier(300), 10);
  for (const bad of [NaN, -5, undefined, Infinity]) assert.equal(streakMultiplier(bad), 1);
});

test('each named step is announced once, then every hundred kills', () => {
  const seen = [];
  for (let kills = 1; kills <= 520; kills += 1) { const step = streakMilestone(kills); if (step) seen.push([kills, step.name]); }
  assert.deepEqual(seen.map(([kills]) => kills), [10, 20, 40, 75, 120, 200, 300, 400, 500]);
  assert.equal(seen[1][1], 'RAMPAGE');
});

test('Frenzy costs more as waves grow and stays reachable', () => {
  for (let wave = 1; wave < 60; wave += 1) assert.ok(frenzyChargeTarget(wave + 1) >= frenzyChargeTarget(wave));
  assert.ok(frenzyChargeTarget(1) <= 50 && frenzyChargeTarget(1_000_000) <= 900);
});

test('kills during Frenzy extend the streak but do not charge the next Frenzy', () => {
  const noop = () => {}, calls = [];
  const c = vm.createContext({ ...core, ...momentum, Math, COMBO_SECONDS: 2.6, recordEnemyDeath, simulationTime: 1, config: { density: 1 }, engageWorldY: 0,
    run: { ...core.createCleanRun(), enemies: [], frenzyTimer: 3, frenzy: 0 }, burst: noop, debrisBurst: noop, addScorch: noop, addTrauma: noop,
    awardPoints: noop, addCombatFloater: noop, addFloater: noop, triggerHitStop: noop, buzz: noop, countFeat: noop,
    audio: { kill: streak => calls.push(streak), explosion: noop, streak: noop, bossPhase: noop, frenzy: () => calls.push('frenzy') } });
  vm.runInContext(definition('defeatEnemy'), c);
  const kill = id => c.defeatEnemy({ id, type: 'grunt', x: 0, y: .2, visibility: {}, visibleSeconds: 1 });
  for (let id = 0; id < 30; id += 1) kill(id);
  assert.equal(c.run.frenzy, 0);
  assert.equal(c.run.combo, 30);
  c.run.frenzyTimer = 0;
  for (let id = 30; id < 30 + frenzyChargeTarget(1); id += 1) kill(id);
  assert.ok(c.run.frenzyTimer > 0);
  assert.equal(calls.filter(value => value === 'frenzy').length, 1);
  assert.equal(calls[1], 1, 'the kill sound knows the running streak');
});

test('the run-over screen names the closest true goals', () => {
  const tracks = [{ title: 'Standing Reserve', cost: 35 }, { title: 'Scavengers', cost: 30 }];
  assert.deepEqual(runOverHooks({ wave: 12, score: 1, bestWave: 14, bestScore: 9e5, salvage: 18, tracks }),
    ['2 waves short of your best, Wave 14', '12 more salvage unlocks Scavengers']);
  assert.deepEqual(runOverHooks({ wave: 1, score: 900, bestWave: 1, bestScore: 800, salvage: 40, tracks }),
    ['You can afford Scavengers before the next run', 'The next boss was 2 waves away']);
  assert.deepEqual(runOverHooks({ wave: 3, score: 5, bestWave: 3, bestScore: 5, tracks: [] }), []);
});

test('streak notes rise and stay inside a comfortable range', () => {
  let previous = 0;
  for (let streak = 0; streak < 90; streak += 4) { const pitch = streakPitch(streak); assert.ok(pitch >= previous && pitch < 1500); previous = pitch; }
});

test('Armory cards mark only what is new this visit', () => {
  const session = { wave: 3, state: core.GAME_STATE.ARMORY };
  assert.equal(core.isNewThisVisit(session, 'multishot'), true);
  assert.equal(core.isNewThisVisit(session, 'damage'), false);
  assert.equal(core.isNewThisVisit({ ...session, wave: 4 }, 'multishot'), false);
});

test('every boss names real Armory cards as its counters', () => {
  const c = vm.createContext({ Math });
  vm.runInContext(source.match(/const BOSS_ARCHETYPES = \[[^]*?\n\];/)[0], c);
  for (const boss of vm.runInContext('BOSS_ARCHETYPES', c)) {
    assert.ok(boss.counters.length);
    for (const id of boss.counters) assert.ok(core.SHOP_CATALOG.some(item => item.id === id), `${boss.id}: ${id}`);
  }
});
