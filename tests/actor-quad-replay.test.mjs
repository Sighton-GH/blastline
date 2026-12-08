import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImageRect, quadVertices, comparePixels } from '../tools/experiments/actor-quad-replay.mjs';

test('all Canvas drawImage signatures retain source/destination rectangles', () => {
  assert.deepEqual(normalizeImageRect(100, 80, [4, 6]), { sx: 0, sy: 0, sw: 100, sh: 80, dx: 4, dy: 6, dw: 100, dh: 80 });
  assert.deepEqual(normalizeImageRect(100, 80, [4, 6, 20, 16]), { sx: 0, sy: 0, sw: 100, sh: 80, dx: 4, dy: 6, dw: 20, dh: 16 });
  assert.deepEqual(normalizeImageRect(100, 80, [10, 20, 30, 40, 4, 6, 20, 16]), { sx: 10, sy: 20, sw: 30, sh: 40, dx: 4, dy: 6, dw: 20, dh: 16 });
});

test('source overflow proportionally clips the destination instead of stretching it', () => {
  assert.deepEqual(normalizeImageRect(100, 80, [-10, -20, 120, 120, 5, 7, 240, 120]),
    { sx: 0, sy: 0, sw: 100, sh: 80, dx: 25, dy: 27, dw: 200, dh: 80 });
});

test('negative source/destination dimensions expand in the opposite direction without flipping', () => {
  assert.deepEqual(normalizeImageRect(100, 80, [50, 60, -30, -40, 100, 200, -60, -80]),
    { sx: 20, sy: 20, sw: 30, sh: 40, dx: 40, dy: 120, dw: 60, dh: 80 });
});

test('empty rectangles are skipped and unsupported nonfinite inputs fail explicitly', () => {
  assert.equal(normalizeImageRect(100, 80, [0, 0, 0, 1]), null);
  assert.equal(normalizeImageRect(100, 80, [110, 0, 10, 10, 0, 0, 20, 20]), null);
  assert.throws(() => normalizeImageRect(100, 80, [0, NaN]));
  assert.throws(() => normalizeImageRect(100, 80, [0, 1, 2]));
});

test('affine transform, crop UVs, alpha and triangle order preserve each corner', () => {
  const vertices = quadVertices({ sx: 10, sy: 20, sw: 30, sh: 40, dx: 1, dy: 2, dw: 4, dh: 5 },
    { a: 0, b: 2, c: -3, d: 0, e: 10, f: 20 }, 100, 100, 100, 200, .25);
  const expected = [
    -.92, .78, .1, .2, .25,
    -.92, .70, .4, .2, .25,
    -1.22, .78, .1, .6, .25,
    -1.22, .78, .1, .6, .25,
    -.92, .70, .4, .2, .25,
    -1.22, .70, .4, .6, .25,
  ];
  assert.equal(vertices.length, expected.length);
  vertices.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6, `vertex ${index}: ${value}`));
});

test('boss torso and overlapping boot crops retain their distinct source intervals', () => {
  const torso = normalizeImageRect(400, 500, [0, 0, 400, 400, -100, -250, 200, 200]);
  const left = normalizeImageRect(400, 500, [0, 390, 200, 110, -101, -56, 100, 55]);
  const right = normalizeImageRect(400, 500, [200, 390, 200, 110, 1, -54, 100, 55]);
  assert.equal(torso.sy + torso.sh, 400);
  assert.equal(left.sy, 390);
  assert.equal(right.sx, 200);
  assert.equal(left.dx, -101);
  assert.equal(right.dy, -54);
});

test('pixel report retains alpha, opaque-interior and threshold differences without hiding errors', () => {
  const a = Uint8ClampedArray.from([10, 20, 30, 255, 1, 2, 3, 100, 0, 0, 0, 0]);
  const b = Uint8ClampedArray.from([12, 20, 30, 255, 7, 2, 3, 100, 0, 0, 0, 0]);
  const result = comparePixels(a, b);
  assert.equal(result.pixels, 3); assert.equal(result.covered, 2);
  assert.equal(result.changed, 2); assert.equal(result.over1, 2); assert.equal(result.over4, 1);
  assert.equal(result.maximumChannelDifference, 6);
  assert.equal(result.opaqueInteriorPixels, 1);
  assert.equal(result.opaqueInteriorMeanAbsoluteChannelDifference, .5);
  assert.equal(result.opaqueInteriorMaximumChannelDifference, 2);
  assert.throws(() => comparePixels(a, b.slice(1)));
});
