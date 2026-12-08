// Served only by the intrusive candidate-three attribution diagnostic.
// Production never imports this module. No observer method changes game state.
export const COMPONENT_NAMES = Object.freeze([
  'collision', 'logicalCopy', 'firstSurvivorCopy', 'divergentSurvivorCopy',
  'canReuse', 'reset', 'normalize', 'unpack', 'assign', 'sameRoute', 'key',
  'mapCreate', 'mapGet', 'mapSet', 'group', 'contacts', 'hitHistoryAppend',
  'pack', 'contactOpportunityScan', 'empty',
]);

export function createPacketSurvivorObserver(now = () => performance.now()) {
  return {
    active: false, sampleEvery: 0, stats: {}, contactOpportunities: {},
    reset(sampleEvery = 0) {
      if (!Number.isInteger(sampleEvery) || sampleEvery < 0) throw Error('Invalid sampling interval');
      this.sampleEvery = sampleEvery;
      this.stats = Object.fromEntries(COMPONENT_NAMES.map(name => [name, {
        calls: 0, sampledCalls: 0, totalMs: 0, maxMs: 0, zeroSamples: 0, rawSampleMs: [],
      }]));
      this.contactOpportunities = {
        resolverCalls: 0, singleRoundCalls: 0, packetLogicalCalls: 0,
        packetSweeps: 0, inputAlreadyDead: 0, possibleBossCalls: 0,
        liveEnemyBeforeBossCalls: 0, scannedHitEntries: 0,
        emptyCalls: 0, emptySingleRoundCalls: 0, emptyPacketLogicalCalls: 0,
        packetSweepsWithEmptyTail: 0, firstEmptyAtIndex: {},
        remainingRoundsAtFirstEmpty: 0, emptyTailStartingAfterFirstRound: 0,
        remainingRoundsAfterNonemptyPrefix: 0, tailBecameNonempty: 0,
        packetRoundSequenceErrors: 0,
      };
      this.currentCarrier = null; this.previousRoundIndex = -1; this.currentTailStarted = false;
      this.startedAt = now(); this.active = true;
    },
    begin(name) {
      if (!this.active) return null;
      const entry = this.stats[name];
      if (!entry) throw Error(`Unknown component: ${name}`);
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
    inspectContacts(bullet, hits, bossTime, physicalPacket, boss, roundIndex = 0, roundCount = 1) {
      if (!this.active) return;
      const started = this.begin('contactOpportunityScan');
      try {
        const count = this.contactOpportunities;
        const packetRound = physicalPacket !== bullet && roundCount > 1;
        count.resolverCalls += 1;
        if (packetRound) {
          count.packetLogicalCalls += 1;
          if (roundIndex === 0) {
            count.packetSweeps += 1; this.currentCarrier = physicalPacket;
            this.previousRoundIndex = -1; this.currentTailStarted = false;
          }
          if (this.currentCarrier !== physicalPacket || roundIndex !== this.previousRoundIndex + 1) {
            count.packetRoundSequenceErrors += 1;
          }
          this.previousRoundIndex = roundIndex;
        } else count.singleRoundCalls += 1;
        if (bullet.dead) { count.inputAlreadyDead += 1; return; }

        // Mirror the resolver's exact conditions. In particular, NaN must not
        // be treated like Infinity, and HP alone does not mean enemy.dead.
        const possibleBoss = Boolean(boss) && bossTime !== Infinity;
        if (possibleBoss) count.possibleBossCalls += 1;
        let liveEnemy = false;
        for (const hit of hits) {
          count.scannedHitEntries += 1;
          if (hit.t > bossTime) break;
          const enemy = hit.enemy;
          if (enemy.dead || enemy.charmed || enemy.damageEligible === false) continue;
          liveEnemy = true; break;
        }
        if (liveEnemy) count.liveEnemyBeforeBossCalls += 1;
        if (possibleBoss || liveEnemy) {
          if (packetRound && this.currentTailStarted) count.tailBecameNonempty += 1;
          return;
        }

        count.emptyCalls += 1;
        if (!packetRound) { count.emptySingleRoundCalls += 1; return; }
        count.emptyPacketLogicalCalls += 1;
        if (!this.currentTailStarted) {
          this.currentTailStarted = true;
          count.packetSweepsWithEmptyTail += 1;
          count.firstEmptyAtIndex[roundIndex] = (count.firstEmptyAtIndex[roundIndex] || 0) + 1;
          count.remainingRoundsAtFirstEmpty += roundCount - roundIndex;
          if (roundIndex > 0) {
            count.emptyTailStartingAfterFirstRound += 1;
            count.remainingRoundsAfterNonemptyPrefix += roundCount - roundIndex;
          }
        }
      } finally { this.end('contactOpportunityScan', started); }
    },
    stop() {
      this.active = false;
      return { sampleEvery: this.sampleEvery, elapsedMs: now() - this.startedAt,
        stats: this.stats, contactOpportunities: this.contactOpportunities };
    },
  };
}

export const packetObserver = createPacketSurvivorObserver();
export const sampleStart = name => packetObserver.begin(name);
export const sampleEnd = (name, started) => packetObserver.end(name, started);
globalThis.__packetSurvivorObserver = packetObserver;
