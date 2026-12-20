import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createProjection, projectedPixels } from '../src/projection.mjs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

test('screens up to 1080p keep the original pixel sizes', () => {
  for (const [width, height] of [[320, 568], [412, 915], [1366, 768], [1920, 1080], [1080, 1920], [2560, 1080]]) {
    assert.equal(createProjection(width, height).pixelScale, 1, `${width}x${height}`);
  }
});

test('larger screens keep the 1080p proportions of soldiers, enemies and effects', () => {
  const base = createProjection(1920, 1080);
  for (const [width, height, scale] of [[2560, 1440, 4 / 3], [3840, 2160, 2], [3440, 1440, 4 / 3]]) {
    const projection = createProjection(width, height);
    assert.ok(Math.abs(projection.pixelScale - scale) < 1e-9, `${width}x${height} scale ${projection.pixelScale}`);
    // Same world depth, same share of the screen height as at 1080p.
    const share = projectedPixels(projection, .8, 145) / height;
    const baseShare = projectedPixels(base, .8, 145) / 1080;
    assert.ok(Math.abs(share - baseShare) < 1e-9);
  }
});

test('HUD and menus grow in steps on screens larger than 1080p', () => {
  for (const [width, height, zoom] of [[2400, 1350, 1.25], [2880, 1620, 1.5], [3360, 1890, 1.75], [3840, 2160, 2]]) {
    assert.match(css, new RegExp(`@media \\(min-width: ${width}px\\) and \\(min-height: ${height}px\\) \\{ :root \\{ --ui-zoom: ${zoom}; \\} \\}`));
  }
  assert.match(css, /#hud, #floatingStats, #frenzyBadge, #comboBadge, #bossHud, #gateChoices, \.recovery-core, \.overlay > \.card, \.home-shell \{ zoom: var\(--ui-zoom\); \}/);
});

test('touch screens get finger-sized HUD buttons', () => {
  assert.match(css, /@media \(pointer: coarse\) \{ \.icon-btn \{ min-width: 44px; min-height: 44px; \} \}/);
});

test('a pixel-density change without a resize (moving between monitors) re-renders sharply', () => {
  assert.match(game, /function watchPixelDensity\(\) \{/);
  assert.match(game, /matchMedia\(`\(resolution: \$\{devicePixelRatio\}dppx\)`\)/);
});

test('the boss bar clears the Frenzy badge on upright tablets and the stats strip on landscape phones', () => {
  assert.match(css, /@media \(orientation: portrait\) and \(min-width: 701px\) \{ #bossHud \{ width: min\(560px, calc\(100vw - 212px\)\); \} \}/);
  assert.match(css, /#bossHud \{ top: max\(118px,calc\(env\(safe-area-inset-top\) \+ 110px\)\); left: max\(8px,env\(safe-area-inset-left\)\); width: clamp\(150px,25vw,210px\); padding: 7px 8px; \}/);
});
