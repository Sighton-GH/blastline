// Actual production contacts/admission/telegraph functions; isolated world and
// FX. This is not natural gameplay, a browser test, or a performance measurement.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(process.env.BLASTLINE_TEST_ROOT || '.');
const helper = fs.readFileSync(path.join(root, 'tests/runtime-projectiles.test.mjs'), 'utf8')
  .split('\ntest(')[0].replaceAll("'../src/", `'${pathToFileURL(path.join(root, 'src')).href}/`);
const { runtime } = await import('data:text/javascript;base64,' + Buffer.from(helper + '\nexport { runtime };').toString('base64'));
const cases = [];
for (const warningFirst of [true, false]) {
  const c = runtime(['resolveProjectileContacts', 'spawnEnemyProjectile', 'addTelegraph', 'updateTelegraphs'], {
    config: { pressure: 1.25 }, MAX_WARNED_LANES: 2,
  });
  c.run.wave = 9;
  c.run.boss = { id: 1, type: 'boss', archetype: 'marshal', x: 0, y: .5, hp: 1e9,
    maxHp: 1e9, dmgGate: 1, reflectCount: 0,
    audit: { warnings: 0, shots: 0, hits: 0, damageApplied: 0 } };
  const warn = () => [0, 2].map(lane => Boolean(c.addTelegraph(lane, .1, 'demolition', c.run.boss, { damage: 2, speed: .43 })));
  let accepted;
  if (warningFirst) accepted = warn();
  for (let i = 0; i < 1000; i++) c.resolveProjectileContacts({ previousX: 0, previousY: .6,
    x: 0, y: .4, power: 1, logicalMultiplicity: 1, hitsLeft: 1, bouncesLeft: 0 }, [], .5);
  if (!warningFirst) accepted = warn();
  const before = c.run.enemyBullets.length;
  c.updateTelegraphs(.1);
  cases.push({ warningFirst, accepted, returnsDue: c.run.logicalReturnsDue,
    returnsEmitted: c.run.logicalReturnsEmitted, notEmitted: c.run.logicalReturnsDue - c.run.logicalReturnsEmitted,
    capacityRejectionsRecorded: c.run.logicalReturnsRejectedCapacity ?? null,
    physicalBeforeExpiry: before, physicalAfterExpiry: c.run.enemyBullets.length,
    warnings: c.run.boss.audit.warnings, shots: c.run.boss.audit.shots,
    warningFiredFlags: c.run.telegraphs.map(warning => warning.fired),
    pass: accepted.every(Boolean) && c.run.boss.audit.shots === 2 && c.run.enemyBullets.length <= 150 });
}
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const report = { capturedAt: new Date().toISOString(), revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  sourceSha256: sha(fs.readFileSync(path.join(root, 'src/game.js'))),
  probeSha256: sha(fs.readFileSync(fileURLToPath(import.meta.url))),
  scope: 'Production functions extracted through the existing isolated runtime helper; no browser, natural-play, or performance claim.',
  cases, pass: cases.every(item => item.pass) };
if (process.argv[2]) { const output = path.resolve(process.argv[2]); fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify(report, null, 2));
if (!report.pass) process.exitCode = 1;
