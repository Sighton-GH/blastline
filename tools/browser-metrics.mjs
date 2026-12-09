// External instrumentation: measure callbacks AND real game-canvas redraws.
// Count the full-canvas background image, which starts every actual scene draw.
// This remains valid for opaque surfaces that do not need a redundant clear.
export async function installFrameProbe(page) {
  await page.addInitScript(() => {
    const probe = { active: false, draws: [], drawWallTimes: [] };
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (probe.active && this.canvas.id === 'game' && args.length === 5 && args[1] === 0 && args[2] === 0 &&
          ((args[3] === innerWidth && args[4] === innerHeight) ||
           (args[3] === this.canvas.width && args[4] === this.canvas.height && this.getTransform().isIdentity))) {
        probe.draws.push(document.timeline.currentTime ?? performance.now());
        probe.drawWallTimes.push(performance.now());
      }
      return drawImage.apply(this, args);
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
  const measurement = page.evaluate(duration => new Promise(resolve => {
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
        const captured = {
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
        };
        // The serialized evidence belongs in the runner, not in the page's
        // long-lived probe. Otherwise a five-minute sample inflates the heap
        // comparison with instrumentation arrays rather than gameplay data.
        probe.draws = [];
        probe.drawWallTimes = [];
        resolve(captured);
      }
    }
    requestAnimationFrame(frame);
  }), durationMs);
  // A hung renderer delivers no next rAF, and Playwright's evaluate has no
  // timeout. The independent runner clock turns that into a failed sample.
  let watchdog;
  let raw;
  try {
    raw = await Promise.race([measurement, new Promise((_, reject) => {
      watchdog = setTimeout(() => reject(new Error(`Frame sample did not return within ${durationMs + 15_000} ms`)), durationMs + 15_000);
    })]);
  } finally {
    clearTimeout(watchdog);
  }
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

// Include the full interval when it crosses a window boundary. Trimming it
// would hide exactly the long stall that opening/closing soak windows detect.
export function summarizeFrameWindow(measurement, startOffsetMs, endOffsetMs) {
  if (!Number.isFinite(startOffsetMs) || !Number.isFinite(endOffsetMs)
      || startOffsetMs < 0 || endOffsetMs <= startOffsetMs) throw new Error('Invalid frame evidence window');
  const origin = measurement.rafTimestamps[0] ?? 0;
  const start = origin + startOffsetMs;
  const end = origin + endOffsetMs;
  const intervals = timestamps => timestamps.slice(1).flatMap((value, index) =>
    value >= start && timestamps[index] < end ? [value - timestamps[index]] : []);
  return {
    startOffsetMs, endOffsetMs, includesWholeBoundaryIntervals: true,
    raf: summarizeIntervals(intervals(measurement.rafTimestamps)),
    rendered: summarizeIntervals(intervals(measurement.drawTimestamps)),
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
