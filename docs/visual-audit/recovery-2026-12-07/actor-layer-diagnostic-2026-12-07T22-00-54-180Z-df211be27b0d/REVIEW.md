# Actor shadow/equipment attribution — no cache justified

This diagnostic snapshots exact packet-corrected revision `df211be27b0de6e8c6be2a9fa9038645f42ce7ce` and adds server-only omission guards and timing wrappers. The production files are unchanged. It is **not acceptance evidence**: simulation is frozen, specific art is omitted in labeled cases, and cadence is recorded while tracing. Every sample is explicitly ineligible for acceptance.

The fixed scene retains 60 individual squad sprites, 203 active enemies, 403 player projectiles and the phase-three boss at exactly 12.000000000000176 simulation seconds and production render scale 0.72. All seven samples draw once per observed rAF. The complete-control screenshot was opened and inspected: bodies, boss, furniture, projectile, status indicators and the diagnostic label are present at their normal sizes. There were no browser errors. Full runtime hashes, instrumented game hash and all raw timings/traces are preserved.

| Case | Enemy-layer submission median | Squad-layer submission median | Canvas FinalizeFrame mean | Actual diagnostic draw p95 |
| --- | ---: | ---: | ---: | ---: |
| Complete control | 4.6 ms | 2.4 ms | 36.881 ms | 66.7 ms |
| Infantry ground shadows omitted | 3.3 ms | 2.1 ms | 35.587 ms | 66.7 ms |
| Complete control | 4.0 ms | 1.9 ms | 34.945 ms | 66.7 ms |
| Upright squad shadows omitted | 4.4 ms | 2.0 ms | 41.320 ms | 66.7 ms |
| Complete control | 4.3 ms | 2.3 ms | 37.010 ms | 66.7 ms |
| Static gunner/demolition/bulwark marks omitted | 4.1 ms | 2.1 ms | 40.375 ms | 66.7 ms |
| Complete control | 3.7 ms | 2.1 ms | 40.993 ms | 66.6 ms |

The ordinary-enemy shadow paths account for a modest submission cost, but omitting them does not produce a convincing raster improvement beyond complete-control variance. Omitting squad shadows or those static equipment marks likewise fails to resolve the dominant cost. Dynamic sapper pulses, warden auras, status/hit masks, boss/vehicle shadows and all actor bodies remain in those cases. These measurements do not justify implementing a large new shadow/equipment cache, and none was added to production.

`trace-attribution.json` examines the initial complete-control trace more deeply. Canvas finalization consumes 1,290.818 ms across 35 events (36.881 ms mean), while the only nested instrumented work is 3.446 ms of software image-cache maintenance. The actual raster operations inside finalization are opaque at the captured trace categories. Two top-level minor-GC events total 6.380 ms, far below Canvas finalization; their nested GC subevents must not be added again. Canvas resource production totals 26.531 ms, resource snapshots 15.893 ms and frame dispatch 11.455 ms in that trace. These are separate/inclusive categories and not an exact additive frame budget.

The trace's `FireAnimationFrame` event count includes both the game callback and the external timing sampler's callback. Dividing its total by event count would therefore not yield a game-frame CPU duration. Direct actor-layer submissions and actual canvas-draw intervals are reported separately above.

Earlier same-browser backend evidence under `profile-2026-12-07T21-16-46-978Z-ad7432ec3b0f/measurements.json` records SwiftShader/ANGLE, software 2D Canvas, software rasterization/compositing, and no hardware Vulkan support. The present diagnostic did not re-query that metadata, so it does not claim a fresh GPU inspection. The next renderer experiment should record current context/backend attributes and investigate the remaining Canvas finalization path. No browser flags or acceptance limits should be changed to manufacture a pass.
