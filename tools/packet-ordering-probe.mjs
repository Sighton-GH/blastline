// Independent collision-order review. Executes the actual production collision
// function in the existing isolated world/FX harness; this is not browser play.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.env.BLASTLINE_TEST_ROOT || '.');
const output = process.argv[2];
const helperFile = path.join(root, 'tests/runtime-projectiles.test.mjs');
const helper = fs.readFileSync(helperFile, 'utf8').split('\ntest(')[0]
  .replaceAll("'../src/", `'${pathToFileURL(path.join(root, 'src')).href}/`);
const { runtime } = await import('data:text/javascript;base64,' + Buffer.from(helper + '\nexport { runtime };\n').toString('base64'));
const geometry = await import(pathToFileURL(path.join(root, 'src/combat-geometry.mjs')).href);
const packets = await import(pathToFileURL(path.join(root, 'src/fire-packets.mjs')).href);
const make = (multiplicity, power = 10, effects = {}) => packets.initializePacket({
  previousX: 0, previousY: .7, x: 0, y: .3, hitsLeft: 1, bouncesLeft: 0,
  lastHitId: -1, shock: 0, frost: 0, taming: 0, ...effects,
}, multiplicity, 1, power, 0, () => .9);

function crowdCase(grouped, kind) {
  const c = runtime(['collidePlayerBullets', 'spawnEnemyProjectile'], { rng: () => 0 });
  const front = { id: 1, type: kind === 'reflector' ? 'reflector' : 'grunt', lane: 1, x: 0, y: .55, scale: 1, hp: kind === 'shock' ? 100 : kind === 'taming' ? 6 : kind === 'reflector' ? 30 : 10, shield: 0 };
  const back = { id: 2, type: 'grunt', lane: 1, x: kind === 'shock' ? .1 : 0, y: kind === 'shock' ? .55 : .4, scale: 1, hp: ['kill', 'reflector'].includes(kind) ? 10 : 6, shield: 0 };
  c.run.enemies = [front, back];
  if (kind === 'shock') c.run.enemies.push({ ...back, id: 3, x: .2 });
  for (const enemy of c.run.enemies) geometry.indexEnemy(c.enemyBuckets, 32, enemy);
  const bullet = count => make(count, kind === 'taming' ? 4 : 10, { shock: kind === 'shock' ? 1 : 0, taming: kind === 'taming' ? 1 : 0, hitsLeft: kind === 'reflector' ? 2 : 1 });
  c.run.bullets = grouped ? [bullet(2)] : [bullet(1), bullet(1)];
  c.collidePlayerBullets();
  return { enemies: c.run.enemies.map(enemy => ({ id: enemy.id, hp: Math.max(0, enemy.hp), dead: Boolean(enemy.dead), charmed: Boolean(enemy.charmed) })), liveLogicalRounds: c.run.bullets.reduce((sum, bullet) => sum + (bullet.dead ? 0 : bullet.logicalMultiplicity || 1), 0), returnedShots: c.run.enemyBullets.length };
}

function bossCase(grouped) {
  let points = 0, finishes = 0;
  const c = runtime(['collidePlayerBullets'], { projectedBossHitTime: () => .5, awardPoints: value => points += value, finishBoss: () => finishes++ });
  c.run.boss = { type: 'boss', archetype: 'juggernaut', hp: 10, maxHp: 10, dmgGate: 1, x: 0, y: .75, audit: { damageApplied: 0, hits: 0 } };
  c.run.bullets = grouped ? [make(2)] : [make(1), make(1)];
  c.collidePlayerBullets();
  return { points, finishes, appliedDamage: c.run.boss.audit.damageApplied, logicalHits: c.run.logicalBossHits, recordedHits: c.run.boss.audit.hits };
}

const cases = Object.fromEntries(['kill', 'taming', 'shock', 'reflector'].map(kind => [kind, { separate: crowdCase(false, kind), packet: crowdCase(true, kind) }]));
cases.bossIncome = { separate: bossCase(false), packet: bossCase(true) };
for (const result of Object.values(cases)) result.equivalent = JSON.stringify(result.separate) === JSON.stringify(result.packet);
const files = ['src/game.js', 'src/fire-packets.mjs', 'src/projectiles.mjs', 'src/combat-geometry.mjs', 'tests/runtime-projectiles.test.mjs'];
const sourceHashes = Object.fromEntries(files.map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const probeHash = crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');
const report = { revision, sourceHashes, probeHash, kind: 'Actual collidePlayerBullets extracted by existing runtime harness; isolated deterministic world and FX, no browser/performance/natural-play claim', cases, pass: Object.values(cases).every(result => result.equivalent) };
if (output) { fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exitCode = 1;
