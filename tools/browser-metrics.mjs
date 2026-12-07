// External instrumentation: measure callbacks AND real game-canvas redraws.
// This wraps the canvas clear without changing game state, time or render policy.
export async function installFrameProbe(page) {
  await page.addInitScript(() => {
    const probe = { active: false, draws: [], drawWallTimes: [] };
    const clearRect = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (probe.active && this.canvas.id === 'game') {
        probe.draws.push(document.timeline.currentTime ?? performance.now());
        probe.drawWallTimes.push(performance.now());
      }
      return clearRect.apply(this, args);
    };
    globalThis.__blastlineFrameProbe = probe;
  });
}

export function summarizeIntervals(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = fraction => sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0;
  return {
    samples: values.length,
    p50: percentile(.5),
    p95: percentile(.95),
    max: sorted.at(-1) ?? 0,
    over50: values.length ? values.filter(value => value > 50).length / values.length : 0,
    rawIntervals: values,
  };
}

export async function measureFrames(page, durationMs) {
  const raw = await page.evaluate(duration => new Promise(resolve => {
    const probe = globalThis.__blastlineFrameProbe;
    if (!probe) throw new Error('Frame probe must be installed before navigation');
    const before = __blastlineTest.getState();
    const rafTimestamps = [];
    const started = performance.now();
    probe.draws = [];
    probe.drawWallTimes = [];
    probe.active = true;
    function frame(timestamp) {
      rafTimestamps.push(timestamp);
      if (performance.now() - started < duration) requestAnimationFrame(frame);
      else {
        probe.active = false;
        const after = __blastlineTest.getState();
        resolve({
          durationMs: performance.now() - started,
          rafTimestamps,
          drawTimestamps: probe.draws,
          drawWallTimestamps: probe.drawWallTimes,
          simulation: {
            before: { state: before.state, wave: before.wave, waveTime: before.waveTime, bossTime: before.bossTime, simulationTime: before.simulationTime ?? null },
            after: { state: after.state, wave: after.wave, waveTime: after.waveTime, bossTime: after.bossTime, simulationTime: after.simulationTime ?? null },
          },
          entities: { squad: after.visibleSquad, enemies: after.activeEnemies, bullets: after.bullets, enemyBullets: after.enemyBullets, particles: after.particles, telegraphs: after.telegraphs.length },
          renderScale: after.renderScale,
        });
      }
    }
    requestAnimationFrame(frame);
  }), durationMs);
  const intervals = timestamps => timestamps.slice(1).map((value, index) => value - timestamps[index]);
  return {
    ...raw,
    raf: summarizeIntervals(intervals(raw.rafTimestamps)),
    rendered: summarizeIntervals(intervals(raw.drawTimestamps)),
    drawWall: summarizeIntervals(intervals(raw.drawWallTimestamps)),
    renderedPerRaf: raw.rafTimestamps.length ? raw.drawTimestamps.length / raw.rafTimestamps.length : 0,
    evidenceKind: 'Headless browser rAF and actual game-canvas draw starts; physical display presentation is not measured.',
  };
}

export function normalizeRefreshQuantization(value, expectedInterval) {
  // Timestamp quantization only. Raw samples and exact raw p95 remain in evidence.
  // Never transform a missed 60 Hz refresh (33ms+) into a 16.7ms sample.
  return Math.abs(value - expectedInterval) <= .25 ? expectedInterval : value;
}

export function frameGatePassed(stats, interval, maxOver50 = .01) {
  return stats.samples > 0
    && Number(normalizeRefreshQuantization(stats.p95, interval).toFixed(1)) <= Number(interval.toFixed(1))
    && stats.over50 < maxOver50;
}
