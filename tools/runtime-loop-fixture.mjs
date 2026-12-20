// Execute production loop/update/fire-clock code with a tiny non-interacting
// world. Rendering, audio, collision responses and spawning are isolated; the
// scheduler, clocks, enemy/projectile movement and due-volley ledger are real.
import vm from 'node:vm';
import * as core from '../src/core.mjs';
import * as packets from '../src/fire-packets.mjs';
import * as projectiles from '../src/projectiles.mjs';

export function createLoopFixture(source) {
  const noop = () => {};
  const run = core.createCleanRun(909, 'veteran');
  run.gateTimer = run.spawnTimer = 1_000_000;
  run.events = []; run.delayedStrikes = [];
  run.player.fireRate = 10; run.player._shot = .1;
  // A slow steering stat keeps this held-input probe away from the rail, so
  // early clamping cannot conceal a scheduler-dependent travel difference.
  run.player.speed = .1;
  run.enemies = [{ id: 1, type: 'grunt', x: 0, lineX: 0, y: .1, speed: .01, hp: 1e9, shield: 0, scale: 1, engagedAt: null }];
  run.bullets = [{ id: 1, x: 0, y: .8, previousX: 0, previousY: .8, vx: .04, vy: -.04, age: 0, dead: false }];
  const context = {
    ...core, ...packets, ...projectiles, Math, Number, console, run,
    state: core.GAME_STATE.PLAYING, resumeState: null,
    lastTimestamp: 0, accumulator: 0, ambientTime: 0, simulationTime: 0,
    hitStopHold: 0, hitStopEase: 0, REDUCED_MOTION: false, qaFrozen: false, frameSamples: [], frameCounter: 0,
    renderAlpha: 1, shakeTrauma: 0, roadScroll: 0, boatFleet: {},
    config: { duration: 1_000_000, activeTarget: 0, pressure: 1 },
    // Historical source snapshots also exercise this fixture with the old pointer flag.
    keys: { ArrowRight: true }, pointerActive: false, steeringPointerId: null, pointerTypeName: 'mouse', pointerMovedFar: false,
    pointerDownAt: 0, hudUpdateTimer: 1_000_000, engageWorldY: .04, stressMode: false,
    pools: { bullets: { release: noop }, enemyBullets: { release: noop }, enemies: { release: noop }, telegraphs: { release: noop } },
    updateBoatFleet: noop, deliverBoatReinforcements: noop, constrainSquadPosition: noop,
    updateEnemyAttacks: noop, updateTelegraphs: noop, rebuildBuckets: noop,
    collidePlayerBullets: () => false, drainProjectileTrajectories: noop, drainPlayerVolley: noop,
    updateEffects: noop, updateHud: noop, updateGateChoices: () => false, refreshEngagementY: noop, adaptRenderQuality: noop, applyScreenShake: noop,
    draw: noop, requestAnimationFrame: noop, renderPauseDashboard: noop, markProfileSeen: noop, saveRunCheckpoint: noop,
    performance: { now: () => context.now }, now: 1000,
    setState: next => { context.state = next; },
    fireBurst: count => { run.logicalVolleysStarted = (run.logicalVolleysStarted || 0) + count; },
    document: { hidden: false, addEventListener: (_event, callback) => { context.visibilityChanged = callback; } },
  };
  vm.createContext(context);
  for (const name of ['SIM_STEP', 'MAX_CATCHUP_STEPS', 'HIT_STOP_SCALE', 'HIT_STOP_EASE_SECONDS']) {
    const declaration = source.match(new RegExp(`const ${name} = [^;]+;`));
    if (declaration) vm.runInContext(declaration[0], context);
  }
  for (const name of ['loop', 'update', 'advancePlayerFire', 'syncQueuedRoster', 'compactEntities', 'compactPlain', 'pauseGame', 'resumeGame', 'resetInput', 'triggerHitStop', ...(source.includes('function consumeHitStopTime(') ? ['consumeHitStopTime'] : [])]) {
    const definition = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    if (!definition) throw new Error(`Production function ${name} is missing`);
    vm.runInContext(definition[0], context);
  }
  const visibility = source.match(/document\.addEventListener\('visibilitychange', \(\) => \{\n  if \(document\.hidden\)[^]*?\n\}\);/);
  if (!visibility) throw new Error('Production hidden-page pause handler is missing');
  vm.runInContext(visibility[0], context);
  context.tick = timestamp => { context.now = timestamp; context.loop(timestamp); };
  context.snapshot = () => ({
    simulationTime: context.simulationTime, waveTime: run.waveTime,
    enemyY: run.enemies[0]?.y, projectileX: run.bullets[0]?.x, projectileY: run.bullets[0]?.y,
    playerX: run.player.x, playerTargetX: run.player.targetX,
    logicalVolleysDue: run.logicalVolleysDue || 0, logicalVolleysStarted: run.logicalVolleysStarted || 0,
    accumulator: context.accumulator, renderAlpha: context.renderAlpha,
    integratedGameSeconds: context.simulationTime + context.accumulator,
    hitStopHold: context.hitStopHold, hitStopEase: context.hitStopEase,
    draws: context.frameCounter, state: context.state,
  });
  return context;
}

export function runLoopSchedule(source, hz, seconds = 3) {
  const fixture = createLoopFixture(source);
  fixture.tick(1000);
  for (let frame = 1; frame <= hz * seconds; frame += 1) fixture.tick(1000 + frame * 1000 / hz);
  return { hz, wallSeconds: seconds, ...fixture.snapshot() };
}

export function runHitStopSchedule(source, hz, seconds = 1, holdSeconds = .08) {
  const fixture = createLoopFixture(source);
  fixture.tick(1000);
  fixture.triggerHitStop(holdSeconds);
  for (let frame = 1; frame <= hz * seconds; frame += 1) fixture.tick(1000 + frame * 1000 / hz);
  return { hz, wallSeconds: seconds, holdSeconds, ...fixture.snapshot() };
}
