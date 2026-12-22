import test from 'node:test';
import assert from 'node:assert/strict';
import { SKY_CHAPTERS, WAVES_PER_SKY, paintAmbientLight, paintSeaLight, paintSky, skyChapterForWave, sunPosition, withAlpha } from '../src/sky.mjs';

function recorder() {
  const numbers = [], gradient = { addColorStop: (stop, color) => { assert.ok(stop >= 0 && stop <= 1); assert.match(color, /^(#[0-9a-f]{6}|rgba\([\d.,]+\))$/); } };
  const target = new Proxy({}, {
    get: (_, key) => /^create.*Gradient$/.test(key) ? (...args) => { numbers.push(...args); return gradient; }
      : (...args) => { numbers.push(...args.filter(value => typeof value === 'number')); },
    set: () => true,
  });
  return { target, numbers };
}

test('the sky moves on after every boss chapter and loops for endless runs', () => {
  assert.deepEqual([1, 3, 4, 6, 7, 10, 13].map(skyChapterForWave), [0, 0, 1, 1, 2, 3, 4]);
  assert.equal(skyChapterForWave(1 + WAVES_PER_SKY * SKY_CHAPTERS.length), 0);
  for (const wave of [0, -4, NaN, undefined, 1_000_000]) assert.ok(SKY_CHAPTERS[skyChapterForWave(wave)], String(wave));
});

test('every chapter paints with finite coordinates and valid colours at every screen shape', () => {
  for (const [width, height] of [[1440, 813], [390, 844], [844, 390], [320, 568], [3840, 2160]]) {
    for (const palette of SKY_CHAPTERS) {
      const { target, numbers } = recorder(), seaRow = height * .2;
      paintSky(target, width, height, seaRow, palette);
      paintSeaLight(target, width, height, seaRow, palette);
      paintAmbientLight(target, width, height, palette);
      assert.ok(numbers.length > 100 && numbers.every(Number.isFinite), `${palette.id} ${width}x${height}`);
      const sun = sunPosition(width, height, seaRow);
      assert.ok(sun.x + sun.r < width && sun.y + sun.r < seaRow, 'sun or moon sits wholly in the sky');
    }
  }
  assert.equal(withAlpha('#ff8000', .5), 'rgba(255,128,0,0.5)');
});

test('a wide sky has clouds in its middle, clear of the top bar and the mist', () => {
  for (const [width, height] of [[1366, 768], [1440, 813], [1920, 1080]]) for (const palette of SKY_CHAPTERS) {
    // Each cloud clips to its own box: [left, top, width, height], with its flat base 1.4 / 1.44 of the way down.
    const boxes = [], target = new Proxy({}, { get: (_, key) => /^create.*Gradient$/.test(key) ? () => ({ addColorStop() {} }) : key === 'rect' ? (...box) => boxes.push(box) : () => {}, set: () => true });
    const seaRow = height * .195;
    paintSky(target, width, height, seaRow, palette);
    const middle = boxes.map(([left, top, w, h]) => ({ x: (left + w / 2) / width, base: top + h * 1.4 / 1.44 })).filter(({ x, base }) => x > .28 && x < .72 && base > 72);
    assert.ok(middle.filter(({ base }) => base < seaRow * .66).length >= 2, `${palette.id} ${width}`);
  }
});
