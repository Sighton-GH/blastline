# Diagnostic renderer profile — uncertain exact revision

This run began from `e44398d188151de6f6f9312fbf9acc3327f288fc`, but the live served checkout changed during collection. Audio voice limits and an audio QA hook were committed as `fbad3a1` before the last profile finished. Response-body hashes were not retained. **These measurements are diagnostic only and cannot certify either revision.** Raw measurements and the original CPU profile are retained without filtering; the provenance correction was added after discovering the overlap.

Normal portrait and landscape actual-draw p95 were 16.7 ms with zero intervals strictly over 50 ms in the short samples. The 4x stress sample failed: actual-draw p95 83.4 ms and 73.50% of intervals over 50 ms. Draw/rAF ratio was 1, so the old every-third-frame render omission did not cause this result. This is not a full 60-second stress run or a five-minute soak.

## CPU samples

The separate profile ran for roughly 3.5 seconds after the frame-timing window. It identifies stacks worth investigating; its 4x throttle sleep/idle samples do not establish available CPU capacity. Canvas raster work can be deferred until a later API call. Synchronous layer timings from this run are non-additive and inconsistent with whole-frame measurements, so they must not be treated as an exact cost breakdown.

| Function | Self samples | Inclusive samples |
| --- | ---: | ---: |
| collectProjectileHits | 147 | 148 |
| collidePlayerBullets | 29 | 222 |
| update | 37 | 393 |
| drawEffects | 20 | 102 |
| drawEnemy | 33 | 135 |
| drawBridgeFurniture | 23 | 137 |
| drawPlayer | 15 | 70 |
| draw | 6 | 564 |

`strokeText` accounts for 76 samples across all call sites: 74 under `drawEffects` (floating combat labels) and two under `drawPlayer` (squad count). `drawImage` accounts for 87 samples, including 47 base enemy sprites and eight status-mask overlays. Exact aggregated functions and caller stacks are in `cpu-analysis.json`.

## Actual pixel inspection

The two saved PNGs were opened and inspected. Individual enemies, squad members, bridge posts and lamps remain present. The previous large opaque white boss ellipse is absent; the boss silhouette and army remain distinguishable during combat. The isolated phase-three fixture still places much of the boss's upper body/head beneath the boss HUD. That overlap was reported for repair. These screenshots are truthful captures of this diagnostic run, not final visual acceptance.

The validator now captures a frozen runtime snapshot before opening a browser and serves every context from it. New reports include all runtime file hashes and state whether the captured bytes match the reported Git revision.
