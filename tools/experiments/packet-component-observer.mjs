// Diagnostic-only counters. Never imported by production source on disk.
export function createPacketComponentObserver(now = () => performance.now()) {
  const names = ['collision', 'unpack', 'assign', 'contacts', 'key', 'group', 'map', 'survivorCopy', 'pack', 'empty'];
  return {
    active: false, sampleEvery: 0, stats: {},
    reset(sampleEvery = 0) {
      if (!Number.isInteger(sampleEvery) || sampleEvery < 0) throw Error('Invalid component sampling interval');
      this.sampleEvery = sampleEvery;
      this.stats = Object.fromEntries(names.map(name => [name, { calls: 0, sampledCalls: 0, totalMs: 0, maxMs: 0, zeroSamples: 0, rawSampleMs: [] }]));
      this.startedAt = now(); this.active = true;
    },
    begin(name) {
      if (!this.active) return null;
      const entry = this.stats[name];
      entry.calls += 1;
      return this.sampleEvery && entry.calls % this.sampleEvery === 0 ? now() : null;
    },
    end(name, started) {
      if (started === null) return;
      const elapsed = now() - started, entry = this.stats[name];
      entry.sampledCalls += 1; entry.totalMs += elapsed;
      entry.maxMs = Math.max(entry.maxMs, elapsed); entry.zeroSamples += Number(elapsed === 0);
      entry.rawSampleMs.push(elapsed);
    },
    stop() { this.active = false; return { sampleEvery: this.sampleEvery, elapsedMs: now() - this.startedAt, stats: this.stats }; },
  };
}
export const packetObserver = createPacketComponentObserver();
export const sampleStart = name => packetObserver.begin(name);
export const sampleEnd = (name, started) => packetObserver.end(name, started);
globalThis.__packetComponentObserver = packetObserver;
