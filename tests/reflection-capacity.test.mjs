// Production functions, with only the existing isolated world/FX dependencies.
// These are capacity/ordering regressions, not browser or natural-play claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const helper = fs.readFileSync(new URL('tests/runtime-projectiles.test.mjs', root), 'utf8')
  .split('\ntest(')[0].replaceAll("'../src/", `'${new URL('src/', root).href}`);
const { runtime } = await import('data:text/javascript;base64,' + Buffer.from(helper + '\nexport { runtime };').toString('base64'));

function world() {
  const effects = [];
  const c = runtime(['resolveProjectileContacts', 'spawnEnemyProjectile', 'addTelegraph', 'updateTelegraphs'], {
    config: { pressure: 1.25 }, MAX_WARNED_LANES: 2,
    burst: (...args) => effects.push(args),
  });
  c.run.wave = 9;
  c.run.boss = { id: 1, type: 'boss', archetype: 'marshal', x: 0, y: .5, hp: 1e9,
    maxHp: 1e9, dmgGate: 1, reflectCount: 0,
    audit: { warnings: 0, shots: 0, hits: 0, damageApplied: 0 } };
  return { c, effects };
}
function hit(c, count) {
  for (let i = 0; i < count; i++) c.resolveProjectileContacts({
    previousX: 0, previousY: .6, x: 0, y: .4, power: 1,
    logicalMultiplicity: 1, hitsLeft: 1, bouncesLeft: 0,
  }, [], .5);
}

for (const warningFirst of [true, false]) test(`accepted warning survives reflected saturation (${warningFirst ? 'warning first' : 'reflection first'})`, () => {
  const { c, effects } = world();
  const warn = () => {
    assert.ok(c.addTelegraph(0, .1, 'demolition', c.run.boss, { damage: 2, speed: .43 }));
    assert.ok(c.addTelegraph(2, .1, 'demolition', c.run.boss, { damage: 2, speed: .43 }));
    assert.equal(c.addTelegraph(1, .1, 'demolition', c.run.boss), null, 'escape lane remains open');
  };
  if (warningFirst) warn();
  hit(c, 1000);
  if (!warningFirst) warn();
  assert.equal(c.run.logicalReturnsDue, 200);
  assert.equal(c.run.logicalReturnsEmitted, 148);
  assert.equal(c.run.logicalReturnsRejectedCapacity, 52);
  assert.equal(c.run.hostileCapacityRejections.reflect, 52);
  assert.equal(effects.filter(effect => effect[2] === '#ffd56a').length, 148, 'no launch flash for a refused return');
  c.updateTelegraphs(.1);
  assert.equal(c.run.boss.audit.warnings, 2);
  assert.equal(c.run.boss.audit.shots, 2);
  assert.equal(c.run.enemyBullets.length, 150);
  assert.equal(c.run.warnedShotCapacityDeferrals || 0, 0);
  const shells = c.run.enemyBullets.filter(shot => shot.kind === 'hazard');
  assert.equal(shells.length, 2);
  assert.deepEqual(shells.map(shot => shot.targetX), [-.58, .58]);
  for (const shot of shells) {
    assert.equal(shot.damage, 2);
    assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - .43) < 1e-12);
  }
});

test('an unexpected full pool retains an already accepted warning until actual emission', () => {
  const { c } = world();
  const warning = c.addTelegraph(0, .1, 'demolition', c.run.boss);
  // Adversarial external occupancy: production admission must prevent this.
  c.run.enemyBullets = Array.from({ length: 150 }, () => ({ kind: 'reflect' }));
  c.updateTelegraphs(.15);
  c.updateTelegraphs(.05);
  assert.equal(warning.fired, false);
  assert.equal(c.run.boss.audit.shots, 0);
  assert.equal(c.run.warnedShotsCapacityDeferred, 1);
  assert.equal(c.run.warnedShotCapacityDeferrals, 2);
  c.run.enemyBullets.pop();
  c.updateTelegraphs(.01);
  assert.equal(warning.fired, true);
  assert.equal(c.run.boss.audit.shots, 1);
  assert.ok(c.run.maxWarnedShotCapacityDelay >= .1);
  c.updateTelegraphs(.01);
  assert.equal(c.run.boss.audit.shots, 1, 'no duplicate after retry');
});

test('warning admission reserves an actual slot before displaying a promise', () => {
  const { c } = world();
  for (let i = 0; i < 150; i++) {
    const shot = c.spawnEnemyProjectile(c.run.boss, { kind: 'lane', lane: 1 });
    assert.ok(shot);
    shot.collisionResolved = true;
  }
  assert.equal(c.addTelegraph(0, .95, 'demolition', c.run.boss), null);
  assert.equal(c.run.boss.audit.warnings, 0);
  assert.equal(c.run.telegraphs.length, 0);
});

test('unsaturated Marshal returns preserve every-fifth-hit cadence, path, and damage', () => {
  const { c } = world();
  hit(c, 4); assert.equal(c.run.enemyBullets.length, 0);
  hit(c, 1); assert.equal(c.run.enemyBullets.length, 1);
  const shot = c.run.enemyBullets[0];
  assert.equal(shot.kind, 'reflect'); assert.equal(shot.damage, 1);
  assert.equal(shot.vx, 0); assert.equal(shot.vy, .52 * 1.25);
  assert.equal(shot.originX, 0); assert.equal(shot.originY, .5);
  hit(c, 5); assert.equal(c.run.enemyBullets.length, 2);
  assert.equal(c.run.logicalReturnsDue, 2); assert.equal(c.run.logicalReturnsEmitted, 2);
  assert.equal(c.run.logicalReturnsRejectedCapacity || 0, 0);
});

test('a recycled warning source still cancels rather than firing another actor weapon', () => {
  const { c } = world();
  const warning = c.addTelegraph(0, .1, 'demolition', c.run.boss);
  c.run.boss.id += 1;
  c.updateTelegraphs(.1);
  assert.equal(warning.fired, true);
  assert.equal(c.run.enemyBullets.length, 0);
  assert.equal(c.run.boss.audit.shots, 0);
});

for (const occupied of [147, 148]) test(`ordinary reflector launch feedback follows actual admission at ${occupied} hostile slots`, () => {
  const { c, effects } = world();
  c.run.boss = null;
  c.run.enemyBullets = Array.from({ length: occupied }, (_, id) => ({ id, kind: 'reflect' }));
  const enemy = { id: 2, type: 'reflector', x: 0, y: .5, hp: 10, shield: 0,
    reflectedOnce: false, shotFlash: 0, damageEligible: true };
  const bullet = { previousX: 0, previousY: .6, x: 0, y: .4, power: 3,
    logicalMultiplicity: 1, hitsLeft: 1, bouncesLeft: 0, shock: 0, frost: 0, taming: 0 };
  c.resolveProjectileContacts(bullet, [{ enemy, t: .5 }], Infinity);
  const admitted = occupied === 147;
  assert.equal(c.run.enemyBullets.length, occupied + Number(admitted));
  assert.equal(enemy.hp, 7, 'the incoming hit still applies its actual damage');
  assert.equal(enemy.reflectedOnce, true, 'the one-use reflector still consumes the incoming round');
  assert.equal(bullet.dead, true);
  assert.equal(enemy.shotFlash, admitted ? .12 : 0);
  assert.equal(effects.filter(effect => effect[2] === '#ffd56a').length, Number(admitted),
    'a capacity refusal must not display a launched reflected projectile');
  assert.equal(c.run.hostileCapacityRejections?.reflect || 0, Number(!admitted));
  if(admitted){
    const shot=c.run.enemyBullets.at(-1);
    assert.equal(shot.damage,1);assert.equal(shot.originX,0);assert.equal(shot.originY,.5);
    assert.equal(shot.vy,.5*1.25);
  }
});
