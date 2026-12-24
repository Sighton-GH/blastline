// Run these same production-function assertions against the preserved control
// with BLASTLINE_ELITE_EVENT_REVISION=3ab0e4b to retain the failing-before witness.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import * as fronts from '../src/wave-fronts.mjs';
import * as core from '../src/core.mjs';
import { bulwarkHitCap, eliteForWave, eliteHitPoints, eliteRewardPoints, planWaveEvents } from '../src/encounters.mjs';
import { recordEnemyDeath } from '../src/enemy-visibility.mjs';
import * as momentum from '../src/momentum.mjs';
import { SKY_CHAPTERS, WAVES_PER_SKY, skyChapterForWave } from '../src/sky.mjs';
import { createLoopFixture } from '../tools/runtime-loop-fixture.mjs';

const source = process.env.BLASTLINE_ELITE_EVENT_REVISION
  ? execFileSync('git', ['show', `${process.env.BLASTLINE_ELITE_EVENT_REVISION}:src/game.js`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' })
  : fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const definition = name => {
  const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
  assert.ok(match, `production function ${name} exists`);
  return match[0];
};

function fixture() {
  const c = createLoopFixture(source);
  const feedback = [], awards = [];
  let draws = 0, opened = 0;
  Object.assign(c, {
    ...fronts, records: { bestWave: 0, bestScore: 0 },
    enemySerial: 500, hordeSerial: 0, bulwarkHitCap, eliteForWave, eliteHitPoints, eliteRewardPoints, planWaveEvents, recordEnemyDeath,
    waveAuditEnabled: false, compactHintShown: true,
    rng: () => { draws++; return .6; },
    addFloater: (...args) => feedback.push(args), addCombatFloater() {}, addTrauma() {},
    burst() {}, debrisBurst() {}, addScorch() {}, triggerHitStop() {},
    awardEcoInterest() {}, openArmory: () => { opened++; c.state = core.GAME_STATE.BOSS_REWARD; },
    audio: { bossPhase() {}, warning() {}, kill() {}, explosion() {}, streak() {}, frenzy() {}, waveClear() {} },
    setText() {}, reframeBoss() {}, bossArchetypeForWave: () => ({ id: 'engine', name: 'SCARLET ENGINE', gate: () => .5 }),
    dom: { bossHint: {} }, ...momentum, COMBO_SECONDS: 2.6, WAVES_PER_SKY, SKY_CHAPTERS, skyChapterForWave,
  });
  c.run.wave = 13;
  c.run.waveTime = 12;
  c.run.enemies = [];
  c.run.events = [{ kind: 'elite', at: 11 }];
  c.config = { ...core.getWaveConfig(13, 'veteran'), activeTarget: 0 };
  c.keys = {};
  c.pools.enemies.take = value => ({ ...value });
  c.pools.particles = { release() {} }; c.pools.floaters = { release() {} };
  vm.runInContext(source.match(/const TYPE_STATS = Object\.freeze\(\{[^]*?\n\}\);/)[0], c);
  for (const name of ['FORMATIONS', 'FORMATION_ENTRY_SECONDS']) vm.runInContext(source.match(new RegExp(`const ${name} = [^;]+;`))[0], c);
  for (const name of ['chooseEnemyType', 'formationLanes', 'spawnFormation', 'clampToLaneLocal', 'spawnEnemy', 'admitDescendant', 'deliverPendingDescendants', 'spawnElite', 'triggerWaveEvent', 'defeatEnemy', 'awardPoints', 'releaseAll', 'clearPlayerVolley', 'clearTransient', 'startWave', 'spawnBoss']) vm.runInContext(definition(name), c);
  const award = c.awardPoints;
  c.awardPoints = value => { awards.push(value); return award(value); };
  const fill = dead => {
    c.run.enemies = Array.from({ length: core.MAX_ACTIVE_ENEMIES }, (_, id) => ({
      id, type: 'grunt', x: 0, lineX: 0, y: .2, speed: 0, hp: 1e9, scale: 1,
      dead, deathLife: 0, shield: 0, hitFlash: 0, shotFlash: 0,
    }));
  };
  return { c, feedback, awards, fill, draws: () => draws, opened: () => opened };
}

test('repeated full-pool elite refusal retains the event without RNG or phantom announcement', () => {
  const f = fixture(); f.fill(false);
  for (let i = 0; i < 12; i++) f.c.update(1 / 60);
  assert.equal(f.c.run.events.length, 1, 'due elite must survive capacity refusal');
  assert.equal(f.c.run.events[0].kind, 'elite');
  assert.equal(f.draws(), 0, 'a refused spawn may not consume a lane draw');
  assert.equal(f.feedback.length, 0);
  assert.equal(f.c.run.enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.c.run.enemiesSpawned, 0);
});

test('a freed real slot delivers one named elite and one announcement, with one kill reward', () => {
  const f = fixture(); f.fill(false);
  f.c.update(1 / 60);
  f.c.run.enemies.pop();
  for (let i = 0; i < 12; i++) f.c.update(1 / 60);
  const elites = f.c.run.enemies.filter(enemy => enemy.elite);
  assert.equal(elites.length, 1);
  assert.equal(f.c.run.events.length, 0);
  assert.equal(f.c.run.enemiesSpawned, 1);
  assert.equal(f.c.run.enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.feedback.filter(args => String(args[2]).startsWith('ELITE - ')).length, 1);
  assert.equal(f.draws(), 4, 'one actual spawn consumes its original lane/speed/bob/cadence draws once');
  const enemy = elites[0];
  f.c.defeatEnemy(enemy);
  const first = { kills: f.c.run.kills, points: f.c.run.points, score: f.c.run.score, awards: [...f.awards] };
  f.c.defeatEnemy(enemy);
  assert.deepEqual({ kills: f.c.run.kills, points: f.c.run.points, score: f.c.run.score, awards: [...f.awards] }, first);
  assert.equal(first.kills, 1);
  assert.ok(first.points >= enemy.eliteReward);
  assert.equal(f.feedback.filter(args => String(args[2]).startsWith('ELITE DOWN')).length, 1);
});

test('an already-due elite receives the one free slot before a competing normal formation', () => {
  const f = fixture(); f.fill(false);
  f.c.config.activeTarget = f.c.config.activeCap = core.MAX_ACTIVE_ENEMIES;
  f.c.run.spawnTimer = 0;
  f.c.update(1 / 60);
  assert.equal(f.c.run.events.length, 1, 'the full pool retains its due elite');
  f.c.run.enemies.pop();
  f.c.update(1 / 60);
  assert.equal(f.c.run.enemies.filter(enemy => enemy.elite).length, 1, 'a normal formation must not steal the newly free slot');
  assert.equal(f.c.run.events.length, 0);
  assert.equal(f.c.run.enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.c.run.enemiesSpawned, 1);
  assert.equal(f.c.hordeSerial, 0, 'no competing normal formation was started');
  assert.equal(f.feedback.filter(args => String(args[2]).startsWith('ELITE - ')).length, 1);
  assert.equal(f.draws(), 4, 'only the successful elite consumes its existing spawn draws');
});

test('a future elite event does not reserve capacity ahead of the normal spawn schedule', () => {
  const f = fixture(); f.fill(false);
  f.c.run.enemies.pop();
  f.c.config.activeTarget = f.c.config.activeCap = core.MAX_ACTIVE_ENEMIES;
  f.c.run.spawnTimer = 0;
  f.c.run.events[0].at = f.c.run.waveTime + 5;
  f.c.update(1 / 60);
  assert.equal(f.c.run.enemies.filter(enemy => enemy.elite).length, 0);
  assert.equal(f.c.run.events.length, 1);
  assert.equal(f.c.run.enemies.length, core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.c.run.enemiesSpawned, 1);
  assert.equal(f.c.hordeSerial, 1);
  assert.equal(f.feedback.length, 0);
});

test('cleanup waits for a due elite while dead pool slots are reclaimed, then delivers it', () => {
  const f = fixture(); f.fill(true);
  f.c.run.waveTime = f.c.config.duration + 1;
  f.c.update(1 / 60);
  assert.equal(f.opened(), 0, 'no armory before a pending elite is emitted');
  assert.equal(f.c.state, core.GAME_STATE.PLAYING);
  assert.equal(f.c.run.events.length, 1);
  assert.equal(f.c.run.enemies.length, 0, 'normal dead-body compaction reclaims the real slots');
  f.c.update(1 / 60);
  assert.equal(f.c.run.events.length, 0);
  assert.equal(f.c.run.enemies.filter(enemy => enemy.elite).length, 1);
  assert.equal(f.opened(), 0);
});

test('a blocked elite does not suppress another due event', () => {
  const f = fixture(); f.fill(false);
  const formations = [];
  f.c.spawnFormation = (...args) => formations.push(args);
  f.c.run.events.push({ kind: 'surge', at: 11.5 });
  f.c.update(1 / 60);
  assert.equal(f.c.run.events.length, 1);
  assert.equal(f.c.run.events[0].kind, 'elite');
  assert.equal(formations.length, 1);
  assert.equal(formations[0][0], 'staggered');
});

test('optional event delivery telemetry does not change actors or consume RNG', () => {
  const plain = fixture(), observed = fixture();
  plain.fill(false); observed.fill(false);
  observed.c.run.waveAudit = { events: [] };
  for (let i = 0; i < 5; i++) { plain.c.update(1 / 60); observed.c.update(1 / 60); }
  plain.c.run.enemies.pop(); observed.c.run.enemies.pop();
  plain.c.update(1 / 60); observed.c.update(1 / 60);
  assert.equal(JSON.stringify(observed.c.run.enemies), JSON.stringify(plain.c.run.enemies));
  assert.equal(observed.draws(), plain.draws());
  assert.equal(observed.c.run.waveAudit.events.length, 1);
  const event = observed.c.run.waveAudit.events[0];
  assert.equal(event.attempts, 6);
  assert.equal(event.capacityDeferrals, 5);
  assert.equal(event.actorId, observed.c.run.enemies.find(enemy => enemy.elite).id);
  assert.equal(event.deliveredAt, observed.c.run.waveTime);
});

test('wave/reset and boss transitions discard the prior pending event exactly once', () => {
  const f = fixture(); f.fill(false);
  f.c.update(1 / 60);
  const pending = f.c.run.events[0];
  f.c.clearTransient();
  assert.equal(f.c.run.events.length, 0);
  assert.equal(f.c.run.enemies.length, 0);
  f.c.run.events = [pending];
  f.c.run.wave = 14;
  f.c.rng = core.mulberry32(123);
  f.c.startWave();
  assert.ok(!f.c.run.events.includes(pending));
  assert.deepEqual(JSON.parse(JSON.stringify(f.c.run.events)), planWaveEvents(core.mulberry32(123), 14, core.getWaveConfig(14, 'veteran').duration));
  f.c.run.events = [pending];
  f.c.spawnBoss();
  assert.equal(f.c.run.events.length, 0);
  assert.equal(f.c.state, core.GAME_STATE.BOSS);
  assert.equal(f.c.run.enemies.length, 0);
});

test('a full-pool surge remains due without a phantom announcement, sound or scheduling draw',()=>{
  const f=fixture(),sounds=[];f.fill(false);f.c.run.events=[{kind:'surge',at:11}];
  f.c.config.activeCap=core.MAX_ACTIVE_ENEMIES;f.c.audio.warning=(...args)=>sounds.push(args);
  for(let index=0;index<12;index++)f.c.update(1/60);
  assert.equal(f.c.run.events.length,1,'a refused surge must remain owed instead of disappearing');
  assert.equal(f.c.run.events[0].kind,'surge');assert.equal(f.feedback.length,0);assert.equal(sounds.length,0);
  assert.equal(f.draws(),0);assert.equal(f.c.run.enemiesSpawned,0);
});

test('an already-due surge wins the next free slot, then announces and consumes its event exactly once',()=>{
  const f=fixture(),sounds=[];f.fill(false);f.c.run.events=[{kind:'surge',at:11}];
  f.c.config.activeCap=f.c.config.activeTarget=core.MAX_ACTIVE_ENEMIES;f.c.run.spawnTimer=0;
  f.c.audio.warning=(...args)=>sounds.push(args);
  f.c.update(1/60);assert.equal(f.c.run.events.length,1);f.c.run.enemies.pop();f.c.update(1/60);
  assert.equal(f.c.run.events.length,0);assert.equal(f.c.run.enemiesSpawned,1);assert.equal(f.c.hordeSerial,1);
  assert.equal(f.c.run.enemies.length,core.MAX_ACTIVE_ENEMIES);
  assert.equal(f.feedback.filter(args=>args[2]==='ENEMY SURGE').length,1);assert.equal(sounds.length,1);
  const draws=f.draws();for(let index=0;index<8;index++)f.c.update(1/60);
  assert.equal(f.draws(),draws);assert.equal(sounds.length,1);assert.equal(f.c.run.enemiesSpawned,1);
});

test('cleanup retains a due surge until real slots open and actual actors enter',()=>{
  const f=fixture();f.fill(true);f.c.run.events=[{kind:'surge',at:11}];f.c.run.waveTime=f.c.config.duration+1;
  f.c.update(1/60);assert.equal(f.opened(),0);assert.equal(f.c.run.events.length,1);assert.equal(f.c.run.enemies.length,0);
  assert.equal(f.feedback.length,0);assert.equal(f.draws(),0);
  f.c.update(1/60);assert.equal(f.opened(),0);assert.equal(f.c.run.events.length,0);
  assert.ok(f.c.run.enemies.length>0&&f.c.run.enemies.length<=34);
  assert.equal(f.c.run.enemiesSpawned,f.c.run.enemies.length);assert.equal(f.feedback.filter(args=>args[2]==='ENEMY SURGE').length,1);
});

test('future surges do not reserve normal capacity and optional delivery observation preserves outcomes',()=>{
  const f=fixture();f.fill(false);f.c.run.enemies.pop();f.c.run.events=[{kind:'surge',at:f.c.run.waveTime+5}];
  f.c.config.activeCap=f.c.config.activeTarget=core.MAX_ACTIVE_ENEMIES;f.c.run.spawnTimer=0;f.c.update(1/60);
  assert.equal(f.c.run.enemiesSpawned,1);assert.equal(f.c.run.events.length,1);assert.equal(f.feedback.length,0);
  const plain=fixture(),observed=fixture();
  for(const current of [plain,observed]){current.fill(false);current.c.run.events=[{kind:'surge',at:11}];current.c.config.activeCap=core.MAX_ACTIVE_ENEMIES;}
  observed.c.run.waveAudit={events:[],pulses:[],truncatedPulses:0};
  for(let index=0;index<3;index++){plain.c.update(1/60);observed.c.update(1/60);}
  plain.c.run.enemies.pop();observed.c.run.enemies.pop();plain.c.update(1/60);observed.c.update(1/60);
  assert.equal(JSON.stringify(plain.c.run.enemies),JSON.stringify(observed.c.run.enemies));assert.equal(plain.draws(),observed.draws());
  const audit=observed.c.run.waveAudit.events[0];assert.equal(audit.kind,'surge');assert.equal(audit.attempts,4);
  assert.equal(audit.capacityDeferrals,3);assert.equal(audit.spawned,1);assert.equal(audit.deliveredAt,observed.c.run.waveTime);
});

test('a due normal refill keeps its timer while descendants occupy the next slot', () => {
  const f = fixture();
  f.fill(true);
  f.c.run.events = [];
  f.c.run.spawnTimer = 0;
  f.c.config.activeTarget = core.MAX_ACTIVE_ENEMIES;
  f.c.run.pendingDescendants.push({ lane:1, x:0, y:.45, marchPhase:13, splitParentId:30, splitSource:'swarmer', splitSide:1 });
  f.c.update(1 / 60);
  assert.equal(f.c.run.pendingDescendants.length, 0);
  assert.equal(f.c.run.enemies.length, 1);
  assert.equal(f.c.run.enemies[0].splitParentId, 30);
  assert.equal(f.c.hordeSerial, 0);
  assert.ok(f.c.run.spawnTimer <= 0, 'a blocked refill does not spend its cadence');
  f.c.update(1 / 60);
  assert.equal(f.c.hordeSerial, 1);
  assert.ok(f.c.run.enemies.length > 1);
});

test('a normal refill retries after dead actors release a full physical pool', () => {
  const f = fixture();
  f.fill(true);
  f.c.run.events = [];
  f.c.config.activeTarget = core.MAX_ACTIVE_ENEMIES;
  f.c.run.spawnTimer = 0;

  f.c.update(1 / 60);
  assert.equal(f.c.run.enemies.length, 0);
  assert.equal(f.c.hordeSerial, 0);
  assert.equal(f.draws(), 0, 'a refused refill must not draw cadence jitter');
  assert.ok(f.c.run.spawnTimer <= 0);

  f.c.update(1 / 60);
  assert.equal(f.c.hordeSerial, 1);
  assert.ok(f.c.run.enemies.length > 0);
  assert.ok(f.c.run.spawnTimer > 0);
});
