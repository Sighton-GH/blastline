# Packet firing-pressure proof — df211be27b0d

The immutable runtime snapshot exactly matches Git commit `df211be27b0de6e8c6be2a9fa9038645f42ce7ce`. The manifest hash is `9f50f217f04d9f6d256cdfdb440867721a11e2a2593c4b91d8b3d20c08121644`; no runtime files changed during capture, no page errors occurred and no requests failed. This commit combines root `3237d9d` with packet candidates `2b2927e` and `ffbe51f` (with existing boss audit telemetry preserved). It is not the latest final integration candidate.

Command: `BLASTLINE_PACKET_PROFILE=1 node tools/recovery-fire-pressure.mjs`, with the recorded checkout, Playwright module and Chromium executable supplied through the documented environment variables. `pressure-report.json` retains all raw frame intervals, counters, pending work and exact source manifest. The Chromium build is recorded in that report.

## Measured mechanics

Four of four pressure checks passed at 390×844 and 1365×768. The purchase fixture uses actual legal `purchaseUpgrade` calls, 102 squad and six projectiles, synthetic funding, and the explicit boss-earned item allowances required by 70/71 Fire Rate tiers. It is not claimed to be a naturally acquired build.

| Paid Rate comparison | Due/fully delivered volleys | Fully drained damage | Improvement |
| --- | --- | --- | --- |
| 5.2 → 5.6 | 52 → 56 | 16,794.541 → 18,086.429 | 7.6923% |
| 33.2 → 33.6 | 332 → 336 | 107,226.687 → 108,518.575 | 1.2048% |

These totals agree at both viewports. At the ten-second measurement boundary, high-rate runs still had one due volley plus 1,053–1,614 active logical rounds; the report preserves those values separately from the final drain. All debt and active rounds drained to zero afterward. Physical projectiles never exceeded 1,000. High-rate peak debt was two volleys in landscape and three in portrait; maximum volley-delivery lag was 83.3/100 ms. Neither collision-work deferral nor divergent-route queueing occurred in this sustained legal duel.

The deliberately blocked-pool fixture starts with 1,000 stationary harmless rounds occupying the pool for five seconds, then exercises 120 veterans, six projectiles, maximum Rate and Frenzy. It recorded peak debt 285, maximum volley delay 5.28 seconds and complete eventual debt/round drain. Its emission-work peak was 8,192 and collision-work peak 4,096; collision holds peaked at 0.9 seconds while clearing that artificial backlog. This hold is real temporal deferral, not smooth-motion evidence. Natural reinforcement boats remain enabled and alter represented slot counts during this fixture, so its physical/logical packet-round count must not be confused with a constant 960 rendered rounds per volley. A separate targeted follow-up investigates queued body-weight preservation through representation changes.

## Frame pacing: unresolved failure

| Legal boss-duel workload | Samples | Raw p95 | Strictly >50 ms | Maximum |
| --- | --- | --- | --- | --- |
| Native CPU | 477 | 16.8 ms | 0% | 50 ms |
| 4× CPU throttle | 128 | 83.2 ms | 70.3125% | 150 ms |

The native measurement is marginally above the mandate's raw 16.7 ms threshold. The throttled result clearly fails the 33.3 ms / <1% over-50 ms acceptance requirement. This workload is a high-rate boss duel, not the required ≥180-enemy full stress scene. Its maximum packet collision work was only 288 logical contacts per simulation step and maximum volley delay 78.6 ms; there was no collision or trajectory hold. The two screenshots are genuine frame captures from those timed runs. They were visually inspected: real squad sprites and tracers remain visible, the front rank overlaps the nearby boss's lower hull in depth, and the stationary durable boss is explicitly a mechanics fixture. No release or performance pass is claimed.
