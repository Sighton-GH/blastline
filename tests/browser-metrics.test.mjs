import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeIntervals, frameGatePassed, normalizeRefreshQuantization } from '../tools/browser-metrics.mjs';

test('frame evidence retains startup stalls, all raw samples and strictly-over-50 fraction', () => {
  const samples = [500, 50, 16.7, 16.6, 50.1, 16.7];
  const result = summarizeIntervals(samples);
  assert.deepEqual(result.rawIntervals, samples);
  assert.equal(result.samples, 6);
  assert.equal(result.max, 500);
  assert.equal(result.over50, 2 / 6);
});

test('rendered cadence fails when rAF remains 60Hz but canvas draws every third callback', () => {
  const raf = summarizeIntervals(Array(120).fill(1000 / 60));
  const rendered = summarizeIntervals(Array(40).fill(50));
  assert.ok(frameGatePassed(raf, 1000 / 60));
  assert.equal(frameGatePassed(rendered, 1000 / 30), false);
});

test('refresh normalization retains missed refreshes and empty evidence never passes', () => {
  assert.equal(normalizeRefreshQuantization(16.8, 1000 / 60), 1000 / 60);
  assert.equal(normalizeRefreshQuantization(33.3, 1000 / 60), 33.3);
  assert.equal(frameGatePassed(summarizeIntervals([]), 1000 / 60), false);
});
