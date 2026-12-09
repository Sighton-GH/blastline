import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacketComponentObserver } from '../tools/experiments/packet-component-observer.mjs';
import { instrumentPacketComponents } from '../tools/experiments/packet-component-instrumentation.mjs';

test('original component observer fails closed when an optimized reset path is present', () => {
  assert.throws(() => instrumentPacketComponents('resetLogicalRound(packet,index,result)', ''), /refuses resetLogicalRound/);
  assert.throws(() => instrumentPacketComponents('', 'export function resetLogicalRound() {}'), /refuses resetLogicalRound/);
});

test('inactive and counter-only observers avoid per-call clocks while retaining every call count', () => {
  let ticks = 0; const observer = createPacketComponentObserver(() => ++ticks);
  assert.equal(observer.begin('unpack'), null); assert.equal(ticks, 0);
  observer.reset(0); assert.equal(ticks, 1);
  for (let i = 0; i < 1000; i++) observer.end('unpack', observer.begin('unpack'));
  assert.equal(ticks, 1);
  const result = observer.stop(); assert.equal(ticks, 2);
  assert.equal(result.stats.unpack.calls, 1000); assert.equal(result.stats.unpack.sampledCalls, 0);
  assert.deepEqual(result.stats.unpack.rawSampleMs, []);
});

test('one-in-64 sampling retains all raw selected durations, including zero and a start timestamp of zero', () => {
  const values = [-1, 0, 0, 5, 12, 15];
  const observer = createPacketComponentObserver(() => values.shift());
  observer.reset(64);
  for (let i = 0; i < 128; i++) observer.end('assign', observer.begin('assign'));
  const result = observer.stop(), entry = result.stats.assign;
  assert.equal(entry.calls, 128); assert.equal(entry.sampledCalls, 2);
  assert.deepEqual(entry.rawSampleMs, [0, 7]); assert.equal(entry.totalMs, 7);
  assert.equal(entry.zeroSamples, 1); assert.equal(entry.maxMs, 7);
  assert.throws(() => observer.reset(-1)); assert.throws(() => observer.reset(1.5));
});
