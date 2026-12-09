import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runHitStopSchedule } from './runtime-loop-fixture.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const index = process.argv.indexOf('--output');
const output = index >= 0 ? path.resolve(process.argv[index + 1]) : null;
const hashes = Object.fromEntries(['src/game.js', 'src/core.mjs', 'src/fire-packets.mjs', 'src/projectiles.mjs', 'tools/runtime-loop-fixture.mjs'].map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const report = {
  generatedAt: new Date().toISOString(), revision, sourceHashes: hashes,
  runtimeMatchesRevision: Object.entries(hashes).filter(([file]) => file.startsWith('src/')).every(([file, hash]) => crypto.createHash('sha256').update(execFileSync('git', ['show', `${revision}:${file}`], { cwd: root })).digest('hex') === hash),
  scope: 'One identical production triggerHitStop(.08) event, actual loop/update/movement/fire-clock functions, deterministic callback timestamps. Includes fractional accumulated game time. Node VM with rendering, audio, spawning and collision responses isolated; not a frame-performance or natural-play claim.',
  samples: [144, 120, 60, 30, 20, 10].map(hz => runHitStopSchedule(source, hz)),
};
if (output) { fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`); }
console.log(JSON.stringify(report, null, 2));
