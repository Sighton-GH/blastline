import test from 'node:test';
import assert from 'node:assert/strict';
import { createImmutableSurfaceStore, createReplaceableSurfaceSnapshot } from '../src/immutable-surfaces.mjs';

const surface = () => ({ width: 80, height: 40, getContext() {} });

test('immutable source conversion is shared and backing pixels release only after references are replaced', async () => {
  let calls = 0;
  const source = surface();
  const bitmap = { width: 80, height: 40 };
  const store = createImmutableSurfaceStore(async () => { calls += 1; return bitmap; });
  const [a, b] = await Promise.all([store.convert(source), store.convert(source)]);
  assert.equal(a, bitmap);
  assert.equal(b, bitmap);
  assert.equal(calls, 1);
  assert.equal(source.width, 80, 'caller still owns its source until references are redirected');
  store.releaseSources();
  assert.equal(source.width, 1);
  assert.equal(source.height, 1);
  assert.equal((await store.convert(source)).width, 80, 'aliases retain the original immutable dimensions');
  assert.equal(store.audit().releasedPixels, 3199);
});

test('unsupported and failed conversions preserve the complete canvas fallback', async () => {
  for (const factory of [null, async () => { throw new Error('unsupported source'); }]) {
    const source = surface();
    const store = createImmutableSurfaceStore(factory);
    assert.equal(await store.convert(source), source);
    store.releaseSources();
    assert.equal(source.width, 80);
    assert.equal(source.height, 40);
  }
});

test('resizes cannot install stale environment images and replaced bitmaps close exactly once', async () => {
  const pending = [];
  const snapshot = createReplaceableSurfaceSnapshot(() => new Promise(resolve => pending.push(resolve)));
  const source = surface();
  const first = snapshot.refresh(source);
  const second = snapshot.refresh(source);
  let oldClosed = 0;
  let liveClosed = 0;
  const old = { close() { oldClosed += 1; } };
  const live = { close() { liveClosed += 1; } };
  pending[1](live);
  await second;
  pending[0](old);
  await first;
  assert.equal(snapshot.current(), live);
  assert.equal(oldClosed, 1);
  snapshot.invalidate();
  snapshot.invalidate();
  assert.equal(liveClosed, 1);
  assert.equal(snapshot.current(), null);
});
