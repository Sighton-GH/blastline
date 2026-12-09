// Independent production firing review with labelled roster/pool fixtures.
// Purchases and casualties use production pure functions. World/FX are stubbed
// by the existing runtime harness; this is not browser or natural gameplay.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(process.env.BLASTLINE_TEST_ROOT || '.');
const output = process.argv[2];
if (output && fs.existsSync(output)) throw new Error(`Existing evidence: ${output}`);
const helperFile = path.join(root, 'tests/runtime-projectiles.test.mjs');
const helper = fs.readFileSync(helperFile, 'utf8').split('\ntest(')[0].replaceAll("'../src/", `'${pathToFileURL(path.join(root, 'src')).href}/`);
const { runtime } = await import('data:text/javascript;base64,' + Buffer.from(helper + '\nexport { runtime };\n').toString('base64'));
const core = await import(pathToFileURL(path.join(root, 'src/core.mjs')).href);
const cases = [];
const definitions = [
  { name: 'reinforcement', before: { troops: 71, veterans: 69, formationDensity: 4 }, action: 'reinforcements' },
  { name: 'legal-training', before: { troops: 20, veterans: 0 }, action: 'veteranTraining' },
  { name: 'last-ordinary-pair-training', before: { troops: 6, veterans: 4 }, action: 'veteranTraining' },
  { name: 'formation', before: { troops: 120, veterans: 40, formationDensity: 4 }, action: 'formation' },
  { name: 'casualties', before: { troops: 20, veterans: 10 }, action: 'casualties' },
];
for (const definition of definitions) for (const mode of ['fully-blocked', 'partly-emitted', 'deferred-start']) {
  let c;
  const muzzles = [];
  c = runtime(['veteranSlotSet', 'fireBurst', 'drainPlayerVolley'], {
    squadLogicalSlots: () => core.squadRepresentation(c.run.player.troops, c.run.player.veterans, c.run.player.formationDensity).map(slot => ({ ...slot, y: .85 })),
    squadMuzzle: (slot, veteran, barrel) => { muzzles.push({ slot: slot.index, veteran, barrel }); return { x: 0, y: .8 }; },
  });
  Object.assign(c.run.player, definition.before, { power: 1, projectiles: 1, plates: 0, platesMax: 0, protectedFor: 0 });
  const before = { ...c.run.player };
  c.run.bullets = Array.from({ length: mode === 'partly-emitted' ? 997 : 1000 }, () => ({ dead: false, placeholder: true }));
  if (mode !== 'deferred-start') c.fireBurst();
  const prefix = c.run.bullets.filter(bullet => !bullet.placeholder).map(bullet => ({ power: bullet.power, bodySources: bullet.bodySources, basePower: bullet.basePower, barrel: bullet.barrel, shooter: bullet.shooter }));
  const prefixMuzzleCount = muzzles.length;
  if (definition.action === 'formation') c.run.player.formationDensity = 0;
  else if (definition.action === 'casualties') c.run.player = core.applyTroopDamage(c.run.player, 8).player;
  else {
    const purchase = core.purchaseUpgrade({ ...core.createCleanRun(), wave: 5, points: 1e6, player: { ...c.run.player } }, definition.action);
    if (!purchase.ok) throw new Error(`Fixture purchase is illegal: ${definition.action}/${purchase.reason}`);
    c.run.player = purchase.session.player;
  }
  const after = { troops: c.run.player.troops, veterans: c.run.player.veterans, formationDensity: c.run.player.formationDensity };
  c.run.bullets = c.run.bullets.filter(bullet => !bullet.placeholder);
  if (mode === 'deferred-start') c.fireBurst(1, { player: before }); else c.drainPlayerVolley();
  const prefixOrdinary = prefix.filter(bullet => bullet.basePower === 1).reduce((sum, bullet) => sum + bullet.bodySources, 0);
  const prefixVeteran = prefix.filter(bullet => bullet.basePower === 1.05).reduce((sum, bullet) => sum + bullet.bodySources / 2, 0);
  const ordinary = before.troops - before.veterans;
  const lossRatio = definition.action === 'casualties' ? (after.troops - after.veterans) / ordinary : 1;
  const ordinaryDelivered = prefixOrdinary + (ordinary - prefixOrdinary) * lossRatio;
  const veteranDelivered = prefixVeteran + (before.veterans - prefixVeteran);
  const expected = { bodyRounds: ordinaryDelivered + 2 * veteranDelivered, power: ordinaryDelivered + 2.1 * veteranDelivered };
  const current = core.squadRepresentation(after.troops, after.veterans, after.formationDensity);
  const original = core.squadRepresentation(before.troops, before.veterans, before.formationDensity);
  const actual = { bodyRounds: c.run.bullets.reduce((sum, bullet) => sum + bullet.sourceCount, 0), power: c.run.bullets.reduce((sum, bullet) => sum + bullet.power, 0),
    accountedBodyRounds: c.run.logicalBodyRoundsEmitted ?? null, pending: Boolean(c.run.pendingVolley), completed: c.run.completedVolleys,
    liveMuzzles: muzzles.every((muzzle, index) => (index < prefixMuzzleCount ? original : current)[muzzle.slot]?.veteran === muzzle.veteran && (!muzzle.veteran || Math.abs(muzzle.barrel) === 1)) };
  const prefixUnchanged = prefix.every((bullet, index) => ['power', 'bodySources', 'basePower', 'barrel', 'shooter'].every(key => c.run.bullets[index][key] === bullet[key]));
  cases.push({ name: definition.name, mode, before: { troops: before.troops, veterans: before.veterans, formationDensity: before.formationDensity }, after, prefix, expected, actual, prefixUnchanged,
    pass: Math.abs(actual.bodyRounds - expected.bodyRounds) < 1e-8 && Math.abs(actual.power - expected.power) < 1e-8 && !actual.pending && actual.completed === 1 && prefixUnchanged && actual.liveMuzzles });
}
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report = { revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  scope: 'Actual fireBurst/drainPlayerVolley with production purchase/damage helpers and isolated world/FX; no browser, natural-play or performance claim',
  sourceHashes: Object.fromEntries(['src/game.js', 'src/core.mjs', 'src/fire-packets.mjs', 'tests/runtime-projectiles.test.mjs'].map(file => [file, hash(path.join(root, file))])),
  probeHash: hash(fileURLToPath(import.meta.url)), cases, pass: cases.every(value => value.pass) };
if (output) { fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
console.log(JSON.stringify({ revision: report.revision, pass: report.pass, cases: cases.map(({ name, mode, actual, expected, pass }) => ({ name, mode, actual, expected, pass })) }, null, 2));
if (!report.pass) process.exitCode = 1;
