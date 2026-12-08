// Offline correctness check using the exact six unlit browser-loaded masks.
// This does not measure rendered contact at a viewport or native frame cost.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { vehicleArtLayout } from '../src/vehicle-art.mjs';
import { vehicleCollisionModel, vehicleBodyContains } from '../src/vehicle-hit-geometry.mjs';

const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error('Usage: node tools/check-vehicle-body-alpha.mjs alpha-report.json output.json');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const report = JSON.parse(fs.readFileSync(input, 'utf8'));
const files = ['src/vehicle-art.mjs', 'src/vehicle-hit-geometry.mjs', 'tools/check-vehicle-body-alpha.mjs'];
const hashes = Object.fromEntries(files.map(file => [file, digest(fs.readFileSync(new URL('../' + file, import.meta.url)))]));
if (hashes['src/vehicle-art.mjs'] !== report.snapshots.after.files['src/vehicle-art.mjs'].sha256) throw Error('Art transform differs from the exact mask capture');
const records = [];
for (const record of report.alpha) {
  const alpha = zlib.gunzipSync(Buffer.from(record.alphaGzipBase64, 'base64'));
  if (alpha.length !== record.width * record.height || digest(alpha) !== record.alphaSha256) throw Error('Alpha identity mismatch');
  const model = vehicleCollisionModel(record.type), layout = vehicleArtLayout(record.type, 0, 0, 1, record.width, record.height);
  let inside = 0, transparent = 0, minimumAlpha = 255;
  const examples = [];
  for (let iy = 0; iy < record.height; iy++) for (let ix = 0; ix < record.width; ix++) {
    const x = layout.x + (ix + .5) / record.width * layout.width;
    const y = layout.y + (iy + .5) / record.height * layout.height - model.centerY;
    if (!vehicleBodyContains(model, x, y)) continue;
    inside++; const value = alpha[iy * record.width + ix]; minimumAlpha = Math.min(minimumAlpha, value);
    if (value < 32) { transparent++; if (examples.length < 12) examples.push({ ix, iy, alpha: value, x, baselineY: y + model.centerY }); }
  }
  records.push({ key: record.key, width: record.width, height: record.height, alphaSha256: record.alphaSha256,
    vertices: model.polygons[0].vertices.length, inside, transparent, minimumAlpha, examples });
}
const result = { scope: 'Offline exact source/LOD alpha containment only; actual viewport hit/miss and native performance remain separate gates.',
  input, inputSha256: digest(fs.readFileSync(input)), files: hashes, records,
  pass: records.length === 6 && records.every(row => row.inside > 0 && row.transparent === 0) };
fs.writeFileSync(output, JSON.stringify(result) + '\n');
console.log(JSON.stringify({ pass: result.pass, records }));
if (!result.pass) process.exitCode = 1;
