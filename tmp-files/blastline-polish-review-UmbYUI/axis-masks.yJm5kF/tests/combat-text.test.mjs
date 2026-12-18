import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombatTextCache } from '../src/combat-text.mjs';

function harness(options) {
  const canvases = [];
  const writes = [];
  const draws = [];
  const createCanvas = () => {
    const context = {
      measureText: text => ({ width: text.length * 34, actualBoundingBoxLeft: text.length * 17, actualBoundingBoxRight: text.length * 17, actualBoundingBoxAscent: 49, actualBoundingBoxDescent: 13 }),
      strokeText: (...args) => writes.push({ kind: 'stroke', args }),
      fillText: (...args) => writes.push({ kind: 'fill', args }),
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    canvases.push(canvas);
    return canvas;
  };
  const target = { globalAlpha: .35, lineCap: 'round', lineJoin: 'miter', miterLimit: 10, drawImage: (...args) => draws.push(args), strokeText: (...args) => writes.push({ kind: 'native-stroke', args }), fillText: (...args) => writes.push({ kind: 'native-fill', args }) };
  return { cache: createCombatTextCache({ createCanvas, ...options }), target, canvases, writes, draws };
}

test('moving and fading labels reuse raster text while preserving separate stroke/fill alpha', () => {
  const { cache, target, writes, draws } = harness();
  for (let i = 0; i < 30; i += 1) cache.draw(target, 'BREACH', '#ff6a5e', 10 + i * .2, 400 + i, 300 - i);
  assert.equal(writes.length, 2, 'the repeated label is rasterized only once');
  assert.equal(draws.length, 60, 'stroke and fill retain their independent alpha compositing');
  assert.equal(target.globalAlpha, .35);
  assert.equal(cache.audit().hits, 29);
  assert.equal(draws[0][5] + 115 * (10 / 64), 400, 'cached glyph anchor remains centered');
  assert.equal(draws[0][6] + 62 * (10 / 64), 300, 'alphabetic baseline stays at the projected label position');
});

test('text cache evicts least-recently-used entries and releases their backing pixels', () => {
  const { cache, target, canvases } = harness({ maxEntries: 2, maxPixels: 200_000 });
  cache.draw(target, 'ONE', '#fff', 20, 0, 0);
  cache.draw(target, 'TWO', '#fff', 20, 0, 0);
  cache.draw(target, 'ONE', '#fff', 20, 0, 0);
  cache.draw(target, 'THREE', '#fff', 20, 0, 0);
  assert.equal(canvases[2].width, 1, 'the stale TWO texture releases its backing store');
  assert.equal(cache.audit().entries, 2);
  assert.equal(cache.audit().evictions, 1);
  assert.ok(cache.audit().pixels <= cache.audit().maxPixels);
  cache.draw(target, 'ONE', '#ff0', 20, 0, 0);
  assert.equal(cache.audit().misses, 4, 'distinct colors do not reuse the wrong texture');
});

test('an oversized message falls back to full native text without exceeding the pixel budget', () => {
  const { cache, target, writes, canvases } = harness({ maxPixels: 2000 });
  const text = 'A LONG COMBAT MESSAGE';
  cache.draw(target, text, '#fff', 23, 40, 50);
  assert.equal(canvases.length, 1, 'only the one-pixel measurement canvas was allocated');
  assert.deepEqual(writes.map(write => write.args), [[text, 40, 50], [text, 40, 50]]);
  assert.equal(cache.audit().pixels, 0);
  assert.equal(cache.audit().uncached, 1);
});
