import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RUNTIME_ROOTS = ['index.html', 'styles.css', 'src', 'assets'];
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

// A long browser run must not silently load several versions of a live checkout.
// Capture runtime bytes before opening a browser; later workspace edits cannot
// change the candidate. Reference boards under docs are deliberately separate.
export function captureRuntimeSnapshot(root, roots = RUNTIME_ROOTS) {
  const files = new Map();
  const capturedAt = new Date().toISOString();
  function visit(relative) {
    const absolute = path.join(root, relative);
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error(`Runtime snapshot refuses a symbolic link: ${relative}`);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) visit(`${relative}/${entry}`);
    } else if (stat.isFile()) files.set(relative, fs.readFileSync(absolute));
  }
  for (const relative of roots) visit(relative);
  const manifest = Object.fromEntries([...files].sort(([a], [b]) => a.localeCompare(b)).map(([file, bytes]) => [file, {
    bytes: bytes.length,
    sha256: digest(bytes),
    // Git's ordinary SHA-1 object identity allows exact comparison to ls-tree.
    gitBlobSha1: crypto.createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
  }]));
  return {
    capturedAt,
    manifest,
    sha256: digest(JSON.stringify(manifest)),
    bytes: [...files.values()].reduce((total, bytes) => total + bytes.length, 0),
    read: relative => files.get(relative),
    owns: relative => roots.some(entry => relative === entry || relative.startsWith(`${entry}/`)),
    changedFiles: () => {
      const changed = [];
      for (const [file, original] of files) {
        try { if (!fs.readFileSync(path.join(root, file)).equals(original)) changed.push(file); }
        catch { changed.push(file); }
      }
      return changed;
    },
  };
}

export function snapshotMatchesGitTree(snapshot, tree) {
  const entries = new Map(tree.trim().split('\n').filter(Boolean).map(line => {
    const separator = line.indexOf('\t');
    return [line.slice(separator + 1), line.slice(0, separator).split(' ')[2]];
  }));
  return Object.entries(snapshot.manifest).every(([file, metadata]) => entries.get(file) === metadata.gitBlobSha1)
    && [...entries.keys()].filter(file => snapshot.owns(file)).every(file => snapshot.manifest[file]);
}
