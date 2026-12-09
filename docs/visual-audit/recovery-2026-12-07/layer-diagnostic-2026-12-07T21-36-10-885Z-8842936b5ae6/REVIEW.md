# Diagnostic render-layer attribution — 8842936

## Scope and provenance

This is deliberately **not acceptance evidence**. Simulation was frozen after 12 seconds of the ordinary stress fixture. The diagnostic server injected one early-return guard at a time into the captured renderer, omitting a named layer. Production files were not modified. Every report case is marked `acceptanceEligible: false`; the complete-control screenshots contain a conspicuous diagnostic banner. Cosmetic `ambientTime` animation continues while gameplay simulation is frozen.

The pre-instrumentation runtime exactly matches `8842936b5ae691daacba9d8ead5faba41f94426c`. Its complete runtime manifest is in `measurements.json`, aggregate SHA-256 `38e0177638f20b2569ee4177644422967656ec8bccd0fa453d6d29c1c307dc15`. Instrumented game SHA-256 is `4f1d1e48f0d22d02a1a5b382e585ea6413fbfae12c400677a1076c11ea201f0f`. Chromium Headless Shell 156.0.8078.114 ran at 1365×768, DPR 1, with CDP CPU throttling 4×. The executable was the official Debian headless shell under `apt-state/chromium-runtime/usr/lib/chromium/chromium-headless-shell`. The environment has software Canvas/compositing; it is not a physical phone measurement. Other project browser jobs were held until this browser closed.

Each case had 250 ms of settling, 1,500 ms of actual rAF/canvas-draw measurement, then a separate 1,500 ms Chrome trace. Raw intervals and compressed full traces are retained. There were no page errors. The tool subsequently gained explicit configuration/dependency metadata fields for future reports; this recorded raw report has not been amended to pretend those fields were collected.

The frozen fixture retained 60 visible squad sprites, 204 enemy records (203 active), 403 player projectiles, one hostile projectile, 98 particles, 60 muzzle flashes, and a phase-three boss. The production adaptive render scale was 0.72 throughout. Its boss simulation time stayed exactly 12.000000000000176 seconds. This fixed state is useful for isolating render work, but does not assess update cost, moving combat cadence, stress acceptance or soak behavior.

## Measurements

`FinalizeFrame` is Chrome's synchronous Canvas finalization/raster work. `FireAnimationFrame` includes JavaScript callbacks and any nested instrumented work. These are inclusive event durations and must not be added into an exact frame budget. The substantial spread among the complete-render controls means small differences are not strong optimization evidence.

| Deliberately omitted layer | Canvas draw p95 (ms) | Mean FinalizeFrame (ms) | Mean animation callback (ms) |
| --- | ---: | ---: | ---: |
| None, initial complete control | 66.7 | 38.524 | 16.526 |
| Enemies and boss | 50.0 | 25.988 | 10.570 |
| Bridge furniture | 50.0 | 25.399 | 7.920 |
| None, middle complete control | 66.7 | 32.253 | 9.834 |
| Player squad | 66.7 | 31.205 | 14.102 |
| Player projectiles | 66.7 | 36.291 | 12.209 |
| Hostile projectiles | 66.7 | 38.423 | 14.068 |
| Effects | 66.6 | 41.621 | 13.910 |
| Static background | 50.0 | 32.267 | 12.623 |
| Entire dynamic environment, including furniture | 50.1 | 26.317 | 9.474 |
| None, final complete control | 66.7 | 39.742 | 13.634 |

The dynamic environment calls `drawBridgeFurniture`, so its omitted-layer result includes the furniture result. It is not an independent water-only measurement. The enemy layer includes the boss. The hostile-projectile case has only one projectile at this fixed instant and cannot characterize a saturated hostile volley.

All three full-render controls still have 66.7 ms draw p95 despite simulation being frozen. The larger and repeated direction of improvement from omitting furniture and enemies identifies those rendering paths as the next useful optimization targets. It does not justify omitting them from production. Player-projectile omission gives little raster improvement in this state; suppressing projectile visuals would therefore sacrifice gameplay readability without addressing the dominant measured cost. Effects omission also provides no convincing improvement amid the control variance. The lower background case suggests a further candidate, but its FinalizeFrame mean overlaps the middle full-render control and needs an isolated paired test before claiming a gain.

The remaining resource-snapshot calls disappear in the player-omitted case, indicating mutable squad sprite surfaces are a remaining source of snapshot work. Their roughly 0.01 ms per-call cost is much smaller than FinalizeFrame here. Converting them should be considered only with their changing animation semantics and pixel parity preserved.

## Pixel review and remaining work

The initial complete-control PNG was opened and inspected. It shows all red enemy silhouettes at ordinary size, the full red boss, 60 blue squad sprites, bridge posts and lamps, actual large hostile projectile, health/status feedback and the visible diagnostic label. The crowd is at visible combat depth; it is not hidden at the horizon. The boss's pale hit flash is a genuine captured gameplay state, not a placeholder image. This synthetic protected fixture creates overlapping hostile/player formations and is not a natural-play quality score.

The next production experiment should preserve every actor, frame and material while reducing raster/path submission or improving safe caching. It needs a frozen before/after source comparison, genuine pixels, then live update/render measurements. The full 60-second dense gate and five-minute soak remain outstanding on the final candidate. No timing threshold has been relaxed and no success claim is made by this diagnostic.
