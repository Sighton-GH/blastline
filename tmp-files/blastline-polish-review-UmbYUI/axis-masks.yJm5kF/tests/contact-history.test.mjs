import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactHistoryCache, beginContactHistory, appendContactHistory } from '../src/fire-packets.mjs';

test('identical immutable contact prefixes share results only within their own carrier sweep', () => {
  const cache = createContactHistoryCache(), root = Object.freeze([3, 7]);
  beginContactHistory(cache, root);
  const first = [root];
  for (const id of [11, 13, 17, 19]) first.push(Object.freeze(appendContactHistory(first.at(-1), id, cache)));
  for (let round = 0; round < 128; round++) {
    let history = root;
    for (const [index, id] of [11, 13, 17, 19].entries()) {
      history = appendContactHistory(history, id, cache);
      assert.equal(history, first[index + 1], 'equal prefixes avoid a fresh array');
    }
  }
  assert.deepEqual(root, [3, 7]);
  assert.deepEqual(first.at(-1), [3, 7, 11, 13, 17, 19]);
  beginContactHistory(cache, root);
  assert.notEqual(appendContactHistory(root, 11, cache), first[1], 'a new sweep never uses stale contact entries');
});

test('dead, charmed, reflected and redirected targets can produce distinct histories without aliasing mutations', () => {
  const cache = createContactHistoryCache();
  beginContactHistory(cache, null);
  const routes = [[1, 2, 3], [2, 3], [1, 2, 4], [1, 2, 3], [1], [], [4, 3, 2, 1]];
  const retained = [];
  for (const route of routes) {
    let history = null;
    for (const id of route) history = Object.freeze(appendContactHistory(history, id, cache));
    retained.push(history);
  }
  assert.deepEqual(retained, routes.map(route => route.length ? route : null));
  const independent = Object.freeze([1, 2]);
  const appended = appendContactHistory(independent, 3, cache);
  assert.deepEqual(appended, [1, 2, 3]);
  assert.deepEqual(independent, [1, 2]);
});

test('cache storage stays bounded while longer legitimate histories retain all contacts', () => {
  const cache = createContactHistoryCache();
  for (let sweep = 0; sweep < 100; sweep++) {
    const root = Object.freeze(Array.from({ length: sweep % 20 }, (_, i) => i));
    beginContactHistory(cache, root);
    let history = root;
    for (let i = 0; i < 100; i++) history = Object.freeze(appendContactHistory(history, 1000 + i, cache));
    assert.deepEqual(history, root.concat(Array.from({ length: 100 }, (_, i) => 1000 + i)));
    assert.ok(cache.slots.length <= 32);
  }
});
