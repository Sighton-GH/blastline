import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { captureRuntimeSnapshot, snapshotMatchesGitTree } from '../tools/validation-snapshot.mjs';

test('a browser candidate retains its original bytes and hashes during workspace edits', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-candidate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/game.js'), 'old source');
  const candidate = captureRuntimeSnapshot(root, ['src']);
  const originalHash = candidate.sha256;
  const tree = `100644 blob ${candidate.manifest['src/game.js'].gitBlobSha1}\tsrc/game.js\n`;
  assert.equal(snapshotMatchesGitTree(candidate, tree), true);
  fs.writeFileSync(path.join(root, 'src/game.js'), 'new source');
  fs.writeFileSync(path.join(root, 'src/new.js'), 'new module');
  assert.equal(candidate.read('src/game.js').toString(), 'old source');
  assert.equal(candidate.read('src/new.js'), undefined, 'new live modules cannot enter a captured candidate');
  assert.equal(candidate.owns('src/new.js'), true);
  assert.equal(candidate.sha256, originalHash);
  assert.deepEqual(candidate.changedFiles(), ['src/game.js']);
  assert.equal(snapshotMatchesGitTree(captureRuntimeSnapshot(root, ['src']), tree), false);
});

test('deleted and untracked runtime files cannot be reported as an exact Git revision', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blastline-candidate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/game.js'), 'one');
  const candidate = captureRuntimeSnapshot(root, ['src']);
  assert.equal(candidate.read('../src/game.js'), undefined);
  assert.equal(candidate.owns('src-other/game.js'), false);
  assert.equal(snapshotMatchesGitTree(candidate, ''), false);
  const tree = `100644 blob ${candidate.manifest['src/game.js'].gitBlobSha1}\tsrc/game.js\n100644 blob deadbeef\tsrc/missing.js\n`;
  assert.equal(snapshotMatchesGitTree(candidate, tree), false);
  fs.unlinkSync(path.join(root, 'src/game.js'));
  assert.deepEqual(candidate.changedFiles(), ['src/game.js']);
  assert.equal(candidate.read('src/game.js').toString(), 'one');
});
