// Executes production award functions in an isolated counter/feedback context.
// This records arithmetic evidence, not browser gameplay or reachable-run pacing.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { addSafeCounter, ECO_INTEREST_PER_TIER, format } from '../src/core.mjs';
import { defaultProfile, loadProfile, saveProfile, offlineAccrual } from '../src/meta.mjs';

const baseline = process.argv[2];
const output = process.argv[3];
if (!baseline || !output) throw new Error('Usage: node tools/currency-counter-probe.mjs <baseline-revision> <new-output.json>');
const root = path.resolve(new URL('..', import.meta.url).pathname);
if (fs.existsSync(output)) throw new Error(`Refusing to replace existing evidence: ${output}`);
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const beforeSource = execFileSync('git', ['show', `${baseline}:src/game.js`], { cwd: root, encoding: 'utf8' });
const afterSource = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8');
function fixture(source, initial) {
  const run = { ...initial }, floaters = [];
  const context = { run, Math, Number, addSafeCounter, ECO_INTEREST_PER_TIER, format,
    upgradeTier: () => 5, addFloater: (...args) => floaters.push(args) };
  vm.createContext(context);
  for (const name of ['awardPoints', 'formatCompact', 'awardEcoInterest']) {
    const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
    if (!match) throw new Error(`Missing actual production function: ${name}`);
    vm.runInContext(match[0], context);
  }
  return { ...context, floaters };
}
function counters(c) {
  return { values: Object.fromEntries(Object.entries(c.run).map(([key, value]) => [key, Number.isFinite(value) ? value : String(value)])),
    safeIntegers: Object.values(c.run).every(Number.isSafeInteger), labels: c.floaters.map(row => row[2]) };
}
function cases(source) {
  const ordinary = fixture(source, { points: 1000, score: 2000, ecoUnspent: 100, debugEco: 0 });
  ordinary.awardEcoInterest();
  const award = fixture(source, { points: Number.MAX_SAFE_INTEGER - 1, score: Number.MAX_SAFE_INTEGER - 2 });
  award.awardPoints(10);
  const interest = fixture(source, { points: Number.MAX_SAFE_INTEGER - 7, score: 0,
    ecoUnspent: Number.MAX_SAFE_INTEGER - 10, debugEco: Number.MAX_SAFE_INTEGER - 3 });
  interest.awardEcoInterest();
  interest.awardEcoInterest();
  const invalid = fixture(source, { points: 100, score: 200 });
  invalid.awardPoints(NaN);
  invalid.awardPoints(Infinity);
  return { ordinaryLogistics: counters(ordinary), saturatedAward: counters(award), saturatedLogisticsTwice: counters(interest), invalidAward: counters(invalid) };
}
function cacheClaim(source, salvage) {
  const now = 100 * 3600_000;
  let stored = JSON.stringify({ ...defaultProfile(), salvage, tiers: { startingTroops: 3 }, lastSeen: now - 8 * 3600_000 });
  const storage = { getItem: () => stored, setItem: (_key, value) => { stored = value; } };
  const context = { addSafeCounter, loadProfile: () => loadProfile(storage), saveProfile: profile => saveProfile(profile, storage),
    offlineAccrual: profile => offlineAccrual(profile, now), Date: { now: () => now } };
  vm.createContext(context);
  const startup = source.match(/let profile = loadProfile\(\);[^]*?(?=let rng =)/)?.[0];
  if (!startup) throw new Error('Missing actual startup cache claim');
  vm.runInContext(startup, context);
  const { profile, returningCache } = vm.runInContext('({ profile, returningCache })', context);
  return { memorySalvage: profile.salvage, storedSalvage: JSON.parse(stored).salvage, reportedCredit: returningCache.salvage,
    permanentTiers: profile.tiers, safeInteger: Number.isSafeInteger(profile.salvage) };
}
const report = { baseline: execFileSync('git', ['rev-parse', baseline], { cwd: root, encoding: 'utf8' }).trim(),
  kind: 'Actual production awardPoints, awardEcoInterest and startup cache claim in isolated counter/storage contexts; no browser, natural reachability, balance or performance claim',
  sourceHashes: { beforeGame: sha256(beforeSource), afterGame: sha256(afterSource), afterCore: sha256(fs.readFileSync(path.join(root, 'src/core.mjs'))) },
  before: cases(beforeSource), after: cases(afterSource),
  cacheClaim: { before: { ordinary: cacheClaim(beforeSource, 100), edge: cacheClaim(beforeSource, Number.MAX_SAFE_INTEGER - 7) },
    after: { ordinary: cacheClaim(afterSource, 100), edge: cacheClaim(afterSource, Number.MAX_SAFE_INTEGER - 7) } } };
report.ordinaryPreserved = JSON.stringify(report.before.ordinaryLogistics) === JSON.stringify(report.after.ordinaryLogistics);
report.afterSafe = Object.values(report.after).every(result => result.safeIntegers) && Object.values(report.cacheClaim.after).every(result => result.safeInteger);
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (!report.ordinaryPreserved || !report.afterSafe) process.exitCode = 1;
