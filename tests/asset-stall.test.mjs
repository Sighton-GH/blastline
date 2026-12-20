import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

function harness() {
  const images = [];
  let now = 0;
  const timers = new Map();
  let nextId = 1;
  class FakeImage {
    constructor() { images.push(this); this._src = ''; }
    set src(value) { this._src = value; if (value === '' && this.onerror) queueMicrotask(() => this.onerror()); }
    get src() { return this._src; }
  }
  const context = {
    Image: FakeImage, Array, ASSET_STALL_MS: 30_000,
    setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: id => { timers.delete(id); },
  };
  vm.createContext(context);
  const match = source.match(/function loadImagesWithStallLimit\([^]*?\n}/);
  assert.ok(match, 'actual loadImagesWithStallLimit is present');
  vm.runInContext(match[0], context);
  const advance = ms => {
    now += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
  };
  return { context, images, advance };
}

test('a stalled image request no longer blocks the game from starting', async () => {
  const { context, images, advance } = harness();
  const done = context.loadImagesWithStallLimit(['a.webp', 'b.webp', 'c.webp']);
  images[0].onload(); images[2].onload();
  advance(29_999);
  let settled = false; done.then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false, 'waits while within the stall limit');
  advance(1);
  const results = await done;
  assert.equal(results[0], images[0]);
  assert.equal(results[1], null, 'the hung request is treated as missing art');
  assert.equal(results[2], images[2]);
  assert.equal(images[1].src, '', 'the hung request is cancelled');
});

test('slow but progressing loads are not cut off', async () => {
  const { context, images, advance } = harness();
  const done = context.loadImagesWithStallLimit(['a', 'b', 'c', 'd']);
  for (let index = 0; index < 4; index += 1) { advance(25_000); images[index].onload(); }
  const results = await done;
  assert.deepEqual(results.map(image => image === null), [false, false, false, false], '100 s total, never 30 s without progress');
});

test('errors still resolve immediately as missing art', async () => {
  const { context, images } = harness();
  const done = context.loadImagesWithStallLimit(['a', 'b']);
  images[0].onerror(); images[1].onload();
  const results = await done;
  assert.equal(results[0], null);
  assert.equal(results[1], images[1]);
});

test('runtime assets load through the stall-limited loader', () => {
  assert.match(source, /await loadImagesWithStallLimit\(Object\.values\(RUNTIME_ASSET_PATHS\)\)/);
});
