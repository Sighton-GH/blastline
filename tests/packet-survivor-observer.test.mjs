import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { COMPONENT_NAMES, createPacketSurvivorObserver, packetObserver, sampleStart, sampleEnd } from '../tools/experiments/packet-survivor-observer.mjs';
import { instrumentPacketSurvivorComponents } from '../tools/experiments/packet-survivor-instrumentation.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/packet-components-candidate3.json', import.meta.url), 'utf8'));
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
assert.equal(digest(fixture.game), fixture.gameSha256);
assert.equal(digest(fixture.packets), fixture.packetsSha256);
const instrumented = instrumentPacketSurvivorComponents(fixture.game, fixture.packets);
async function packetModule(source) {
  source = source.replace("'/__diagnostic/packet-survivor-observer.mjs'", JSON.stringify(new URL('../tools/experiments/packet-survivor-observer.mjs', import.meta.url).href));
  for (const name of ['projectiles', 'encounters']) {
    source = source.replace(`'./${name}.mjs'`, JSON.stringify(new URL(`../src/${name}.mjs`, import.meta.url).href));
  }
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}
const referencePackets = await packetModule(fixture.packets);
const observedPackets = await packetModule(instrumented.packets);

test('candidate-three instrumentation refuses changed contact/loop bodies and preserves original source bytes', () => {
  assert.throws(() => instrumentPacketSurvivorComponents(fixture.game.replace('enemy.hp -= damage;', 'enemy.hp -= damage * 2;'), fixture.packets), /refuses changed resolveProjectileContacts/);
  assert.throws(() => instrumentPacketSurvivorComponents(fixture.game.replace('if(logical.dead)continue;', 'if(logical.dead)break;'), fixture.packets), /refuses changed collidePlayerBullets/);
  assert.equal(digest(fixture.game), fixture.gameSha256);
  assert.equal(digest(fixture.packets), fixture.packetsSha256);
});

test('counter-only survivor observation performs no per-call timing clocks', () => {
  let clocks = 0;
  const observer = createPacketSurvivorObserver(() => ++clocks);
  for (const name of COMPONENT_NAMES) assert.equal(observer.begin(name), null);
  assert.equal(clocks, 0);
  observer.reset(0);
  for (const name of COMPONENT_NAMES) for (let i = 0; i < 128; i++) observer.end(name, observer.begin(name));
  assert.equal(clocks, 1);
  const result = observer.stop(); assert.equal(clocks, 2);
  for (const stat of Object.values(result.stats)) {
    assert.equal(stat.calls, 128); assert.equal(stat.sampledCalls, 0); assert.deepEqual(stat.rawSampleMs, []);
  }
});

test('sampled survivor timers retain quantized zero durations and exact selection counts', () => {
  const times = [-1, 0, 0, 5, 12, 15];
  const observer = createPacketSurvivorObserver(() => times.shift());
  observer.reset(64);
  for (let i = 0; i < 128; i++) observer.end('reset', observer.begin('reset'));
  const result = observer.stop();
  assert.equal(result.stats.reset.calls, 128); assert.equal(result.stats.reset.sampledCalls, 2);
  assert.deepEqual(result.stats.reset.rawSampleMs, [0, 7]);
  assert.equal(result.stats.reset.zeroSamples, 1); assert.equal(result.stats.reset.totalMs, 7);
  assert.throws(() => observer.reset(-1)); assert.throws(() => observer.reset(1.5));
});

test('empty-contact scan matches live eligibility and the exact boss-time break without mutating inputs', () => {
  const observer = createPacketSurvivorObserver(() => 0);
  const live = { id: 1, hp: -5 }, dead = { id: 2, dead: true }, charmed = { id: 3, charmed: true };
  const hidden = { id: 4, damageEligible: false }, unspecified = { id: 5 };
  const bullet = {}, hits = [{ enemy: dead, t: .1 }, { enemy: charmed, t: .2 }, { enemy: hidden, t: .3 }, { enemy: live, t: .8 }];
  const original = JSON.stringify({ bullet, hits });
  observer.reset(0);
  observer.inspectContacts(bullet, hits, .5, bullet, null);
  observer.inspectContacts(bullet, hits, Infinity, bullet, null);
  observer.inspectContacts(bullet, [], .5, bullet, { hp: 10 });
  observer.inspectContacts(bullet, [], NaN, bullet, { hp: 10 });
  observer.inspectContacts(bullet, [{ enemy: unspecified, t: .1 }], Infinity, bullet, null);
  observer.inspectContacts({ dead: true }, [], Infinity, bullet, null);
  const { contactOpportunities: c } = observer.stop();
  assert.equal(c.resolverCalls, 6); assert.equal(c.emptyCalls, 1);
  assert.equal(c.liveEnemyBeforeBossCalls, 2, 'negative HP without dead=true and unspecified eligibility remain real contacts');
  assert.equal(c.possibleBossCalls, 2, 'NaN is not silently classified as Infinity');
  assert.equal(c.inputAlreadyDead, 1);
  assert.equal(JSON.stringify({ bullet, hits }), original);
});

test('empty tails count their first index and remaining rounds once per carrier sweep', () => {
  const observer = createPacketSurvivorObserver(() => 0), carrier = {}, bullet = {}, enemy = { id: 1 };
  const hits = [{ enemy, t: .4 }]; observer.reset(0);
  observer.inspectContacts(bullet, hits, Infinity, carrier, null, 0, 4);
  enemy.dead = true;
  for (let index = 1; index < 4; index++) observer.inspectContacts(bullet, hits, Infinity, carrier, null, index, 4);
  // Reusing the same physical carrier in another sweep resets the tail state.
  for (let index = 0; index < 2; index++) observer.inspectContacts(bullet, hits, Infinity, carrier, null, index, 2);
  const c = observer.stop().contactOpportunities;
  assert.equal(c.packetSweeps, 2); assert.equal(c.packetLogicalCalls, 6);
  assert.equal(c.packetSweepsWithEmptyTail, 2); assert.deepEqual(c.firstEmptyAtIndex, { 0: 1, 1: 1 });
  assert.equal(c.emptyPacketLogicalCalls, 5); assert.equal(c.remainingRoundsAtFirstEmpty, 5);
  assert.equal(c.emptyTailStartingAfterFirstRound, 1); assert.equal(c.remainingRoundsAfterNonemptyPrefix, 3);
  assert.equal(c.tailBecameNonempty, 0); assert.equal(c.packetRoundSequenceErrors, 0);
});

function exact(value) {
  if (value === undefined) return { undefined: true };
  if (typeof value === 'number' && !Number.isFinite(value)) return { number: String(value) };
  if (Object.is(value, -0)) return { number: '-0' };
  if (ArrayBuffer.isView(value)) return { type: value.constructor.name, values: Array.from(value, exact) };
  if (Array.isArray(value)) return Array.from(value, exact);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, exact(value[key])]));
  return value;
}

function play(scenario, seed, observed, sampleEvery) {
  const packets = observed ? observedPackets : referencePackets, events = [];
  let random = seed >>> 0;
  const rng = () => { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; const value = random / 2 ** 32; events.push(['rng', value]); return value; };
  const enemies = [
    { id: 1, type: 'grunt', x: 0, y: .5, hp: scenario === 'emptyTail' || scenario === 'ricochet' ? 3 : 1000, shield: 0, hitGeometry: { aim: { x: 0, y: .45 } } },
    { id: 2, type: 'grunt', x: .06, y: .4, hp: 1000, shield: 2, hitGeometry: { aim: { x: .06, y: .35 } } },
  ];
  if (scenario === 'emptyTail') enemies.splice(1);
  const run = { player: { x: 0 }, enemies, bullets: [], enemyBullets: [], telegraphs: [], pendingTrajectories: [] };
  if (scenario === 'marshal') run.boss = { x: 0, y: .2, hp: 10000, dmgGate: .8, archetype: 'marshal', reflectCount: 4, audit: { damageApplied: 0, hits: 0 } };
  const c = { ...packets, console, Math, Map, Set, SIM_STEP: 1 / 60, MAX_PLAYER_BULLETS: 1000,
    run, simulationTime: 1, config: { pressure: 1 }, engageWorldY: .04, Y_BUCKETS: 32,
    collisionPadding: 0, collisionHits: [], collisionSweep: {}, collisionDamage: {}, enemyBuckets: [], activeWardens: [],
    TAME_DURATION_SECONDS: 9, sceneProjection: null, packetObserver, sampleStart, sampleEnd,
    rng, lerp: (a, b, t) => a + (b - a) * t, bossHitShape: () => null,
    prepareProjectileSweep: () => null, projectedBossHitTime: () => scenario === 'marshal' ? .7 : Infinity,
    collectProjectileHits: () => enemies.map((enemy, index) => ({ enemy, t: .2 + index * .25 })),
    wardenAuraFactor: () => 1, nearestLane: () => 1,
    burst: (...args) => events.push(['burst', ...args]),
    audio: { hit: () => events.push(['hit']), bossHit: () => events.push(['bossHit']) },
    defeatEnemy: enemy => { enemy.dead = true; events.push(['defeat', enemy.id]); },
    awardPoints: points => events.push(['points', points]),
    updateBossPhase: () => events.push(['bossPhase', run.boss.hp]),
    finishBoss: () => events.push(['finishBoss']),
    spawnEnemyProjectile: (source, options) => { const shot = { sourceId: source.id, ...options }; run.enemyBullets.push(shot); events.push(['hostile', shot]); return shot; },
    pools: { bullets: { take: values => ({ ...values }) } },
  };
  for (const name of ['canReuseLogicalRound', 'resetLogicalRound', 'unpackLogicalRound', 'sameSurvivorRoute', 'survivorRouteKey', 'packLogicalSurvivors']) c[`diagnosticOriginal_${name}`] = packets[name];
  vm.createContext(c);
  vm.runInContext((observed ? instrumented.game : fixture.game).replace(/^import .*\n/gm, ''), c);
  const bullet = packets.initializePacket({ x: 0, y: .25, previousX: 0, previousY: .7,
    originX: 0, originY: .8, vx: 0, vy: -1, age: .4, previousAge: .38,
    kind: 'rifle', radius: .004, hitsLeft: ['ricochet', 'allDead'].includes(scenario) ? 1 : 5,
    bouncesLeft: scenario === 'ricochet' ? 2 : 0, hitIds: null, lastHitId: -1,
    shooter: 4, barrel: -1, shock: scenario === 'status' ? 3 : 0,
    frost: scenario === 'status' ? 2 : 0, taming: scenario === 'status' ? 3 : 0,
    deliveryDelay: .01, opaqueMetadata: { retained: true } }, scenario === 'single' ? 1 : 8, 1, 2, .5, rng);
  if (scenario === 'sparse') delete bullet.criticalChance;
  run.bullets.push(bullet);
  if (observed) packetObserver.reset(sampleEvery);
  const result = c.collidePlayerBullets(), beforeDrain = exact(run);
  c.drainProjectileTrajectories();
  const counters = observed ? packetObserver.stop() : null;
  return { result, beforeDrain, afterDrain: exact(run), events: exact(events), rngState: random, counters };
}

test('served-only candidate-three observation preserves actual collision state, RNG, effects and trajectory order', () => {
  for (const scenario of ['survive', 'emptyTail', 'ricochet', 'status', 'marshal', 'allDead', 'sparse', 'single']) {
    for (const seed of [1, 7, 91]) {
      const reference = play(scenario, seed, false, 0);
      for (const sampleEvery of [0, 1, 64]) {
        const result = play(scenario, seed, true, sampleEvery), counters = result.counters;
        assert.deepEqual({ ...result, counters: null }, reference, `${scenario}/${seed}/${sampleEvery}`);
        assert.equal(counters.stats.contacts.calls, counters.contactOpportunities.resolverCalls);
        assert.equal(counters.stats.normalize.calls, counters.stats.reset.calls + counters.stats.unpack.calls);
        assert.equal(counters.stats.assign.calls, counters.stats.unpack.calls);
        assert.equal(counters.contactOpportunities.packetSweeps, counters.stats.canReuse.calls);
        assert.equal(counters.contactOpportunities.packetLogicalCalls, counters.stats.reset.calls + counters.stats.unpack.calls);
        assert.equal(counters.stats.sameRoute.calls, counters.stats.group.calls - counters.stats.firstSurvivorCopy.calls);
        assert.equal(counters.stats.key.calls, counters.stats.mapGet.calls + counters.stats.mapCreate.calls);
        assert.equal(counters.stats.mapSet.calls, counters.stats.divergentSurvivorCopy.calls);
        assert.equal(counters.contactOpportunities.tailBecameNonempty, 0);
        assert.equal(counters.contactOpportunities.remainingRoundsAtFirstEmpty, counters.contactOpportunities.emptyPacketLogicalCalls);
        if (scenario === 'emptyTail') assert.ok(counters.contactOpportunities.remainingRoundsAfterNonemptyPrefix > 0);
        if (scenario === 'survive') { assert.equal(counters.stats.mapCreate.calls, 0); assert.equal(counters.stats.firstSurvivorCopy.calls, 1); }
        if (scenario === 'sparse') { assert.equal(counters.stats.reset.calls, 0); assert.equal(counters.stats.assign.calls, 8); }
      }
    }
  }
});
