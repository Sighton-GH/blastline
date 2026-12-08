// Offline calibration from exact browser-loaded alpha. Produces a reviewable
// candidate profile; it never writes production source or changes acceptance.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { vehicleArtLayout } from '../src/vehicle-art.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('Usage: node tools/derive-vehicle-body.mjs alpha-report.json output.json');
const maximumFitLoss = Number(process.env.VEHICLE_PROFILE_LOSS || '.0045');
const fitMargin = Number(process.env.VEHICLE_PROFILE_MARGIN || '.0012');
if (!(maximumFitLoss > fitMargin && maximumFitLoss <= .01 && fitMargin > 0)) throw Error('Invalid fitting controls');
const report = JSON.parse(fs.readFileSync(input, 'utf8'));
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
if (digest(fs.readFileSync(new URL('../src/vehicle-art.mjs', import.meta.url))) !== report.snapshots.after.files['src/vehicle-art.mjs'].sha256) throw Error('Art transform differs from exact alpha capture');
const masks = report.alpha.map(record => {
  const alpha = zlib.gunzipSync(Buffer.from(record.alphaGzipBase64, 'base64'));
  if (alpha.length !== record.width * record.height || digest(alpha) !== record.alphaSha256) throw Error('Alpha identity mismatch');
  const layout = vehicleArtLayout(record.type, 0, 0, 1, record.width, record.height);
  const rows = record.centralAlpha32Rows.map((span, index) => ({
    y: layout.y + (index + .5) / record.height * layout.height,
    // Stop before the first transparent pixel centre. The same alpha32 test
    // below independently verifies every pixel centre after simplification.
    left: span ? -(layout.x + (span[0] - .5) / record.width * layout.width) : 0,
    right: span ? layout.x + (span[1] + .5) / record.width * layout.width : 0,
  }));
  return { ...record, alpha, layout, rows };
});
function at(rows, y, side) {
  if (y < rows[0].y || y > rows.at(-1).y) return 0;
  for (let i = 1; i < rows.length; i++) if (rows[i].y >= y) {
    const a = rows[i - 1], b = rows[i];
    return a[side] + (b[side] - a[side]) * (y - a.y) / (b.y - a.y);
  }
  return rows.at(-1)[side];
}
const records = [];
for (const type of ['technical', 'transport']) {
  const sources = masks.filter(mask => mask.type === type), original = sources.find(mask => mask.height === 433);
  const half = type === 'technical' ? .25 : .31, top = type === 'technical' ? -.4 : -.5;
  const constraints = sources.flatMap(mask => mask.rows).filter(row => row.y >= top && row.y <= 0);
  const ys = [...new Set([...constraints.map(row => row.y), 0])].sort((a, b) => a - b);
  const points = ys.map(y => {
    const row = { y, left: Math.min(half, at(original.rows, y, 'left')), right: Math.min(half, at(original.rows, y, 'right')) };
    for (const limit of constraints) if (Math.abs(limit.y - y) < 1e-12) {
      row.left = Math.min(row.left, limit.left); row.right = Math.min(row.right, limit.right);
    }
    return row;
  });
  const bodyTop = type === 'technical' ? -.388 : -.485;
  const first = points.findIndex(row => row.y >= bodyTop && row.left > fitMargin && row.right > fitMargin);
  const dense = points.slice(first).map(row => ({ ...row, fittedLeft: Math.max(0, row.left - fitMargin), fittedRight: Math.max(0, row.right - fitMargin) }));
  const chosen = [dense[0]], maxLoss = maximumFitLoss;
  for (let i = 0; i < dense.length - 1;) {
    let best = i + 1;
    for (let j = i + 2; j < dense.length; j++) {
      const a = dense[i], b = dense[j]; let valid = true;
      for (let k = i + 1; k < j && valid; k++) for (const side of ['Left', 'Right']) {
        const value = a['fitted' + side] + (b['fitted' + side] - a['fitted' + side]) * (dense[k].y - a.y) / (b.y - a.y);
        const limit = dense[k][side.toLowerCase()];
        if (value > limit - 1e-10 || limit - value > maxLoss) valid = false;
      }
      // Feasibility is not monotonic in the endpoint: a later shoulder can
      // restore a valid chord after an earlier pixel stair-step rejected it.
      if (valid) best = j;
    }
    chosen.push(dense[best]); i = best;
  }
  // Split at changes of curvature. Each piece is convex on BOTH sides; the
  // complete union retains asymmetry in the real armor rather than widening
  // one side to compensate for the other.
  const profile = chosen.map(row => ({ y: row.y, left: row.fittedLeft, right: row.fittedRight }));
  const pieces = []; let piece = [profile[0], profile[1]];
  for (let i = 2; i < profile.length; i++) {
    const a = profile[i - 2], b = profile[i - 1], c = profile[i];
    const turnsOut = ['left', 'right'].some(side => (c[side] - b[side]) / (c.y - b.y) > (b[side] - a[side]) / (b.y - a.y) + 1e-9);
    if (turnsOut) { pieces.push(piece); piece = [b, c]; } else piece.push(c);
  }
  pieces.push(piece);
  const coverage = sources.map(mask => {
    let inside = 0, transparent = 0; const examples = [];
    for (let y = 0; y < mask.height; y++) {
      const py = mask.layout.y + (y + .5) / mask.height * mask.layout.height;
      if (py < profile[0].y || py > 0) continue;
      const left = at(profile, py, 'left'), right = at(profile, py, 'right');
      for (let x = 0; x < mask.width; x++) {
        const px = mask.layout.x + (x + .5) / mask.width * mask.layout.width;
        if (px < -left || px > right) continue;
        inside++;
        if (mask.alpha[y * mask.width + x] < 32) { transparent++; if (examples.length < 10) examples.push({ x, y, px, py, alpha: mask.alpha[y * mask.width + x] }); }
      }
    }
    return { key: mask.key, inside, transparent, examples };
  });
  const area = profile.slice(1).reduce((sum, b, i) => { const a = profile[i]; return sum + (b.y - a.y) * (a.left + a.right + b.left + b.right) / 2; }, 0);
  records.push({ type, profile, pieces, pointCount: profile.length, pieceCount: pieces.length, area,
    previousArea: half * -top * 2, reductionPercent: 100 * (1 - area / (half * -top * 2)), coverage });
}
const result = { input, inputSha256: digest(fs.readFileSync(input)), toolSha256: digest(fs.readFileSync(new URL(import.meta.url))),
  fittingControls: { maximumFitLoss, fitMargin, scope: 'Simplification controls only. They do not change alpha32 or any actual browser/core acceptance threshold.' },
  scope: 'Offline candidate derived from exact loaded alpha masks. Source/LOD containment is checked without changing alpha32; no browser collision or performance pass is implied.',
  records };
fs.writeFileSync(output, JSON.stringify(result) + '\n');
console.log(JSON.stringify(records.map(({ type, pointCount, pieceCount, area, reductionPercent, coverage }) => ({ type, pointCount, pieceCount, area, reductionPercent, coverage }))));
