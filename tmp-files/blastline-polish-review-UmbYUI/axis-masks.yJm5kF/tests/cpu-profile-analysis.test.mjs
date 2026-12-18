import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCpuProfile, analyzeTrace } from '../tools/cpu-profile-analysis.mjs';

test('CPU aggregation keeps self time separate and does not double-count recursive inclusive samples', () => {
  const frame = name => ({ functionName: name, url: 'game.js', lineNumber: 4 });
  const result = analyzeCpuProfile({ nodes: [
    { id: 1, callFrame: frame('(root)'), children: [2, 4] },
    { id: 2, callFrame: frame('update'), children: [3] },
    { id: 3, callFrame: frame('update'), children: [] },
    { id: 4, callFrame: frame('draw'), children: [] },
  ], samples: [2, 3, 4], timeDeltas: [1000, 2000, 1000] });
  const update = result.functions.find(row => row.function === 'update');
  assert.equal(update.selfSamples, 2);
  assert.equal(update.inclusiveSamples, 2);
  assert.equal(update.selfWeightedMs, 3);
  assert.equal(update.inclusiveWeightedMs, 3);
  assert.equal(result.functions.find(row => row.function === '(root)').inclusiveSamples, 3);
  assert.equal(result.stacks.length, 3);
});

test('trace attribution distinguishes renderer and raster worker events and preserves overlapping totals', () => {
  const result = analyzeTrace({ traceEvents: [
    { ph: 'M', pid: 1, tid: 1, name: 'thread_name', args: { name: 'CrRendererMain' } },
    { ph: 'M', pid: 1, tid: 2, name: 'thread_name', args: { name: 'CompositorTileWorker1' } },
    { ph: 'X', pid: 1, tid: 1, name: 'RunTask', dur: 20000, tdur: 5000 },
    { ph: 'X', pid: 1, tid: 1, name: 'FunctionCall', dur: 18000 },
    { ph: 'X', pid: 1, tid: 2, name: 'RasterTask', dur: 12000 },
    { ph: 'X', pid: 1, tid: 2, name: 'RasterTask', dur: 8000 },
  ] });
  const raster = result.timings.find(row => row.event === 'RasterTask');
  assert.deepEqual(raster, { thread: 'CompositorTileWorker1', event: 'RasterTask', count: 2, totalMs: 20, threadCpuMs: 0, maxMs: 12 });
  assert.equal(result.timings.find(row => row.event === 'RunTask').threadCpuMs, 5);
  assert.match(result.warning, /overlap/);
});
