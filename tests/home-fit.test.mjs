import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIT_MAX, FIT_MIN, fitScale, heroSpace, homeFitMax, titleSpace } from '../src/home-fit.mjs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

test('the home page is scaled to its window, up to a limit and never past the bottom', () => {
  const page = natural => scale => natural * scale;
  assert.deepEqual(fitScale(839, page(744)), { scale: 839 / 744, fits: true });
  assert.deepEqual(fitScale(1056, page(500)), { scale: FIT_MAX, fits: true });
  const small = fitScale(400, page(600));
  assert.ok(small.fits && Math.abs(small.scale - 2 / 3) < 1e-9);
  assert.deepEqual(fitScale(100, page(600)), { scale: FIT_MIN, fits: false }, 'an unreadable size gets its scrollbar instead');
});

test('text that wraps differently at the new size is measured again, not assumed', () => {
  // Growing past 1.05 breaks a line and adds 40 pixels.
  const wraps = scale => 600 * scale + (scale > 1.05 ? 40 : 0);
  for (const room of [560, 640, 660, 690, 720, 760]) {
    const { scale, fits } = fitScale(room, wraps);
    assert.ok(fits && wraps(scale) <= room + .5, `room ${room}`);
  }
});

test('a page that cannot be measured is left alone', () => {
  assert.deepEqual(fitScale(0, () => 500), { scale: 1, fits: true });
  assert.deepEqual(fitScale(700, () => 0), { scale: 1, fits: true });
});

test('phones never grow wider than their screen', () => {
  assert.equal(homeFitMax(360, 640), 1);
  assert.equal(homeFitMax(844, 390), 1);
  assert.equal(homeFitMax(820, 1180), 1.2);
  assert.equal(homeFitMax(1366, 650), 1);
  assert.equal(homeFitMax(1920, 1080), FIT_MAX);
});

test('the hero stands where there is room, and steps out where there is none', () => {
  assert.ok(heroSpace(1915, 863, { left: 1082, bottom: 851 }));
  assert.equal(heroSpace(844, 390, { left: 10, bottom: 380 }), null);
  assert.equal(heroSpace(390, 664, { left: 10, bottom: 654 }), null);
  assert.ok(heroSpace(820, 1180, { left: 10, bottom: 800 }).height <= 366);
});

test('on a wide screen the name stands over the scene, clear of the buttons and of the hero', () => {
  for (const [width, height, left] of [[1915, 863, 960], [1532, 690, 724], [1366, 650, 644], [1024, 768, 349], [1024, 600, 349], [1280, 600, 560], [3840, 2000, 1900]]) {
    const page = { left, bottom: height - 20 }, title = titleSpace(width, height, page), hero = heroSpace(width, height, page);
    assert.ok(title.left > 0 && title.left + title.width < left, `${width}x${height}: the name keeps to the open side`);
    assert.ok(title.width >= 300, `${width}x${height}: the name is big`);
    assert.ok(hero.y - hero.height >= title.top + title.height + 18, `${width}x${height}: the face is clear, with room for the line between`);
    assert.ok(hero.height >= 250, `${width}x${height}: the hero is still a figure`);
  }
  assert.equal(titleSpace(820, 1180, { left: 26, bottom: 868 }), null, 'upright screens keep it on top');
  assert.equal(titleSpace(844, 390, { left: 10, bottom: 380 }), null, 'so does a phone held sideways');
  assert.match(css, /@media \(orientation: landscape\) and \(min-height: 501px\) \{\s*\.home-title \{ position: absolute; top: var\(--title-top/);
});

test('nothing on the home screen waits below a fold', () => {
  assert.match(css, /\.home-overlay \{ place-items: center end; overflow: hidden;/);
  assert.match(css, /\.home-shell \{[^}]*zoom: calc\(var\(--ui-zoom\) \* var\(--home-fit, 1\)\); \}/);
  for (const hook of [/function resize\(\) \{[^]*?fitHome\(\);/, /function renderMetaPanel\(\) \{[^]*?fitHome\(\);\n\}/, /function setState\(next\) \{[^]*?fitHome\(\);\n\}/, /function renderDaily\(\) \{[^]*?fitHome\(\);\n\}/]) assert.match(game, hook);
  for (const id of ['difficultyPicker', 'continueRunBtn', 'playBtn', 'dailyBtn', 'cacheBanner', 'metaPanel', 'careerStrip']) assert.match(html, new RegExp(`id="${id}"`));
  assert.doesNotMatch(css, /content: "SELECTED"/, 'the tag that covered the heading is gone');
});
