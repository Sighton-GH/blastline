// Historical, rejected experiment. It reconstructs its exact runtime from an
// ancestor Git tree plus archived prototype bytes without changing production.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOTS = ['index.html', 'styles.css', 'src', 'assets'];
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const owns = file => ROOTS.some(root => file === root || file.startsWith(`${root}/`));

function snapshot(files) {
  const manifest = Object.fromEntries([...files].sort(([a], [b]) => a.localeCompare(b)).map(([file, bytes]) => [file, {
    bytes: bytes.length, sha256: sha256(bytes),
    gitBlobSha1: crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
  }]));
  return { capturedAt: new Date().toISOString(), manifest, sha256: sha256(JSON.stringify(manifest)), bytes: [...files.values()].reduce((sum, bytes) => sum + bytes.length, 0), read: file => files.get(file), owns };
}

export function loadRejectedLampExperiment(root) {
  const directory = path.join(root, 'tools/experiments/rejected-lamp-cache');
  const metadata = JSON.parse(fs.readFileSync(path.join(directory, 'experiment.json')));
  const tree = execFileSync('git', ['ls-tree', '-r', metadata.baseRevision, '--', ...ROOTS], { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  const entries = tree.trim().split('\n').filter(Boolean).map(line => {
    const separator = line.indexOf('\t');
    const [mode, type, hash] = line.slice(0, separator).split(' ');
    if (!['100644', '100755'].includes(mode) || type !== 'blob') throw new Error(`Unsupported experiment source mode: ${line}`);
    return { file: line.slice(separator + 1), hash };
  });
  const objects = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: `${entries.map(entry => entry.hash).join('\n')}\n`, maxBuffer: 128 * 1024 * 1024 });
  const files = new Map();
  let cursor = 0;
  for (const entry of entries) {
    const newline = objects.indexOf(10, cursor);
    if (newline < cursor) throw new Error('Truncated experiment Git object header');
    const [hash, type, length] = objects.subarray(cursor, newline).toString().split(' ');
    const size = Number(length);
    if (hash !== entry.hash || type !== 'blob' || !Number.isSafeInteger(size) || size < 0 || newline + size + 1 >= objects.length) throw new Error(`Invalid experiment Git object: ${entry.file}`);
    files.set(entry.file, objects.subarray(newline + 1, newline + 1 + size));
    cursor = newline + 1 + size + 1;
  }
  const before = snapshot(files);
  if (before.manifest['src/game.js']?.sha256 !== metadata.baselineGameSha256) throw new Error('Historical baseline differs from its recorded game hash');
  const afterFiles = new Map(files);
  afterFiles.set('src/game.js', fs.readFileSync(path.join(directory, 'game.js.fixture')));
  afterFiles.set('src/lamp-sprites.mjs', fs.readFileSync(path.join(directory, 'lamp-sprites.mjs.fixture')));
  const after = snapshot(afterFiles);
  if (after.sha256 !== metadata.prototypeRuntimeSha256) throw new Error('Archived lamp prototype does not match the recorded runtime manifest');
  return { metadata, before, after };
}
