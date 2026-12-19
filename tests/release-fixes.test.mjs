import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const game = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const assetsIgnore = fs.readFileSync(new URL('../.assetsignore', import.meta.url), 'utf8').split(/\r?\n/);

const functionBody = name => {
  const start = game.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} exists`);
  return game.slice(start, game.indexOf('\n}\n', start));
};

test('pausing refreshes the throttled HUD so it matches the pause dashboard', () => {
  // updateHud only runs every 100 ms during play; without a forced refresh the
  // HUD score froze up to one tick behind the dashboard's live total.
  assert.match(functionBody('pauseGame'), /updateHud\(true\)/);
});

test('the HUD pause control shows the resume state in the paused Armory too', () => {
  assert.match(game, /const pausedView = next === GAME_STATE\.PAUSED \|\| next === GAME_STATE\.PAUSED_SHOP;/);
  assert.match(game, /setText\(dom\.pauseBtn, pausedView \? '▶' : '❚❚'\)/);
});

test('the supply cache only counts time away, not time spent playing', () => {
  assert.match(game, /addEventListener\('pagehide', markProfileSeen\)/);
  assert.match(game, /if \(document\.hidden\) \{ markProfileSeen\(\);/);
  assert.match(functionBody('markProfileSeen'), /saveProfile\(\{ \.\.\.latestProfile\(\), lastSeen: Date\.now\(\) \}\)/);
});

test('developer probes and tooling are not published as site assets', () => {
  for (const entry of ['.probe/', 'tools/', '.agents/', '.gitignore', '.assetsignore']) {
    assert.ok(assetsIgnore.includes(entry), `${entry} is ignored`);
  }
});

test('the QA reward hook defaults to the first offered card, not its wrapper', () => {
  assert.match(game, /chooseReward\(id\) \{ const pick = id \|\| dom\.rewardCards\.querySelector\('\[data-upgrade\]'\)\?\.dataset\.upgrade;/);
});
