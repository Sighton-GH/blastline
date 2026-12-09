# Lamp cache rejected after alternating diagnostic

**Decision: retain the original vector lamps in production.** The cached artwork preserves the visual design, but this controlled follow-up does not demonstrate a useful performance improvement. Its Canvas finalization cost is worse in each adjacent comparison. The prototype and all evidence are retained as a rejected experiment, not silently integrated as an optimization.

This run snapshots exact prototype revision `6381904ccb91` and injects a diagnostic-only switch between its canonical original vector lamp helper and the cached images. Production source is not edited. All runtime files and the instrumented game SHA-256 are in `measurements.json`. The same browser page, 60 squad sprites, 203 active enemies, 403 player projectiles, phase-three boss, 0.72 production adaptive scale and 12-second simulation clock persist throughout. Cosmetic ambient animation continues. The complete scene remains drawn; no actor or environmental layer is omitted.

Chromium Headless Shell 156.0.8078.114, viewport 1365×768, DPR 1, CPU throttle 4×. Other project browser jobs were idle. After an initial one-second settling period, six two-second traces alternate in AB / BA / AB order, with 300 ms settling after each selection. The diagnostic wrapper also records direct `drawBridgeFurniture` submission duration. Those samples include the brief trace-transfer tail and are descriptive function timings, not complete frame timings. No screenshot or sample from this frozen scene is acceptance-eligible. Both screenshots carry an explicit diagnostic banner; the cached image was opened and inspected.

| Trial | Lamp mode | Furniture submission median | Furniture p95 | Canvas FinalizeFrame mean | Animation-callback mean |
| --- | --- | ---: | ---: | ---: | ---: |
| 0 | Vector | 3.5 ms | 5.6 ms | 39.703 ms | 16.892 ms |
| 1 | Cached | 3.6 ms | 5.0 ms | 45.975 ms | 18.972 ms |
| 2 | Cached | 2.7 ms | 3.8 ms | 47.198 ms | 15.738 ms |
| 3 | Vector | 3.3 ms | 4.4 ms | 44.022 ms | 16.233 ms |
| 4 | Vector | 2.7 ms | 4.0 ms | 37.661 ms | 13.423 ms |
| 5 | Cached | 2.6 ms | 3.8 ms | 39.379 ms | 14.909 ms |

Pooled Canvas FinalizeFrame means are 40.269 ms for vector and 43.923 ms for cached artwork. Pooled animation callbacks are 15.416 and 16.440 ms respectively. Inclusive trace durations overlap and must not be added into an exact frame budget. Large outliers remain in every raw trace and its summaries; none were removed to improve the conclusion.

The small, inconsistent path-submission savings do not offset the repeated raster regression or justify the additional 874,373 cached pixels. A likely explanation is that a whole-lamp image expands the blended raster footprint to include the mostly empty space around the narrow pole, but the trace does not independently prove that mechanism. The measured decision does not depend on that explanation.

The first paired live run showed lower p95 but a worse fraction of intervals over 50 ms; both failed acceptance. This alternating result resolves that ambiguity against retaining the prototype. The three unit regressions and visual review remain useful checks of correctness, but they do not establish performance value. Main should keep the original lamp paths while the next experiment targets separately measured actor-shadow/equipment costs.
