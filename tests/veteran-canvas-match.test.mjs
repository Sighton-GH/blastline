import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCanvasMuzzlePair } from '../tools/veteran-canvas-match.mjs';

const anchor = { x: (5 - 155 / 2) / 252, y: (120 - 252) / 252 };
const args = [-51.72340425531915, -139.40425531914894, 103.4468085106383, 139.40425531914894];

// Recorded native values preserve the original raw failure. This regression
// explains its representation; the historical browser report stays failed.
test('native translation rounding is explicit and the raw residual remains visible', () => {
  const transform = [.9982005399352042, -.059964006479444595, .059964006479444595, .9982005399352042, 189.34959411621094, 800.9474487304688];
  const expected = [{ x: 137.2832965315439, y: 730.9222715288439 }, { x: 152.59017085371624, y: 730.0027553852298 }];
  const result = compareCanvasMuzzlePair(args, transform, 1, expected, anchor);
  assert.equal(result.match, true);
  assert.equal(result.model, 'float32-css-translation');
  assert.ok(result.rawError > 3e-6 && result.rawError < 3.3e-6);
  assert.ok(result.precisionError < 1e-6);
  assert.equal(result.translations[0].x, result.translations[1].x);
  assert.equal(result.translations[0].y, result.translations[1].y);
});

function fixture(dpr, lean, path) {
  const x = 189.3495951397644, y = 800.9474517728638, h = args[3];
  const a = Math.cos(lean) * dpr, b = Math.sin(lean) * dpr, c = -b, d = a;
  const expected = [-1, 1].map(barrel => {
    const lx = (anchor.x + barrel * .055) * h, ly = anchor.y * h;
    return { x: x + (a * lx + c * ly) / dpr, y: y + (b * lx + d * ly) / dpr };
  });
  const translate = value => path === 'exact' ? value * dpr
    : path === 'float32-css-translation' ? Math.fround(value) * dpr : Math.fround(value * dpr);
  return { transform: [a, b, c, d, translate(x), translate(y)], expected };
}

test('independent exact and float32 models cover DPR1, fractional and DPR2 poses', () => {
  for (const dpr of [1, 1.5, 2]) for (const lean of [-.06, 0, .06])
    for (const path of ['exact', 'float32-css-translation', 'float32-device-translation']) {
      const { transform, expected } = fixture(dpr, lean, path);
      const result = compareCanvasMuzzlePair(args, transform, dpr, expected, anchor);
      assert.equal(result.match, true);
      assert.ok(result.precisionError <= 1e-6);
      assert.ok(result.linearError <= 1e-6);
      assert.ok(result.scaleError <= 1e-6);
    }
});

test('coherent0.01px drift, wrong lean, swapped bores and one-port drift are rejected', () => {
  for (const dpr of [1, 1.5, 2]) for (const lean of [-.06, 0, .06])
    for (const path of ['exact', 'float32-css-translation', 'float32-device-translation']) {
      const { transform, expected } = fixture(dpr, lean, path);
      const shifted = transform.slice(); shifted[4] += .01 * dpr;
      assert.equal(compareCanvasMuzzlePair(args, shifted, dpr, expected, anchor).match, false);
      const wrongLean = transform.slice();
      wrongLean[0] = wrongLean[3] = Math.cos(lean + .01) * dpr;
      wrongLean[1] = Math.sin(lean + .01) * dpr; wrongLean[2] = -wrongLean[1];
      assert.equal(compareCanvasMuzzlePair(args, wrongLean, dpr, expected, anchor).match, false);
      assert.equal(compareCanvasMuzzlePair(args, transform, dpr, [expected[1], expected[0]], anchor).match, false);
      const drifted = expected.map(p => ({ ...p })); drifted[1].x += .01;
      assert.equal(compareCanvasMuzzlePair(args, transform, dpr, drifted, anchor).match, false);
    }
});

test('one shared rounding model is required for both axes, and shear cannot be fitted away', () => {
  const css = fixture(1.5, -.06, 'float32-css-translation'), device = fixture(1.5, -.06, 'float32-device-translation');
  const mixed = css.transform.slice(); mixed[5] = device.transform[5];
  assert.equal(compareCanvasMuzzlePair(args, mixed, 1.5, css.expected, anchor).match, false);
  const skewed = css.transform.slice(); skewed[2] += .001;
  assert.equal(compareCanvasMuzzlePair(args, skewed, 1.5, css.expected, anchor).match, false);
});

test('invalid dimensions, scales and nonfinite values fail closed', () => {
  const { transform, expected } = fixture(1, 0, 'exact');
  for (const dpr of [0, -1, NaN, Infinity]) assert.equal(compareCanvasMuzzlePair(args, transform, dpr, expected, anchor).match, false);
  assert.equal(compareCanvasMuzzlePair([0, 0, 0, 12], transform, 1, expected, anchor).match, false);
  const bad = transform.slice(); bad[4] = NaN;
  assert.equal(compareCanvasMuzzlePair(args, bad, 1, expected, anchor).match, false);
});
