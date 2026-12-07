# Desynchronized Canvas context comparison — negative result

The experiment does not justify changing production context options. All twelve frozen Canvas comparisons are byte-identical, but live frame pacing remains far outside the unchanged dense-combat acceptance limits. Production keeps its existing context request.

## Exact scope and provenance

- Immutable runtime: `371ce86f336a610b9bd33819e881d1529d0cd0ed`, with every captured runtime file matching that Git tree. `measurements.json` contains the complete file manifest and the three served `src/game.js` hashes.
- Chromium Headless Shell 156.0.8078.114, Playwright 1.65.2; the same ordinary launcher configuration for every case. No rendering layers, actors, projectiles, animation steps, alpha options, or clear operations were removed.
- The sole served-source modification replaces `desynchronized: true` with `false`, or omits that option. `getContextAttributes()` confirms the requested modes: true, false, false, true. All report alpha enabled, sRGB, unorm8, standard tone mapping, and `willReadFrequently: false`.
- Four independent seven-second, live, 4× CPU-throttled samples at 1365 × 768, in true/false/default/true order. These are diagnostic samples, not the mandatory sixty-second stress or five-minute soak. Traces are separate three-second intervals after the first two cadence samples; tracing overhead is not included in those cadence samples.
- Native Deploy clicks activated the normal Web Audio graph. Every live observation reports a running context, ambience, no mute state, bounded voices, and no dropped voices.

A collaborator reported approximately one second of Node unit-test CPU overlapping this job. The exact measured interval is unknown because this version did not record per-trial absolute timestamps. Treat timing as potentially contended; it cannot establish a clean optimization win. The repeated original configuration was also slower, reinforcing the need to avoid attributing small differences to the context flag.

## Live cadence

| Requested context | Actual draw p95 | Draw intervals strictly above 50 ms | Draws per observed rAF |
| --- | ---: | ---: | ---: |
| Desynchronized true, first | 83.4 ms | 84.54% | 1.000 |
| Desynchronized false | 83.4 ms | 70.00% | 1.000 |
| Option omitted / default false | 100.1 ms | 91.67% | 1.000 |
| Desynchronized true, repeated | 100.0 ms | 89.89% | 1.000 |

The unchanged dense acceptance targets are p95 ≤33.3 ms and strictly more than 50 ms in less than 1% of intervals. All four cases fail by wide margins. All raw rAF, draw-start and wall-clock timestamps remain in the report. Each sample ended with 60 individually visible squad sprites, 204 active enemies, a phase-three boss, and render scale 0.72. Simulation advanced, but only about three simulation seconds elapsed during each seven-second wall sample; this is not smooth real-time play.

The end-of-cadence physical projectile counts were 767, 450, 729 and 755. Later observation snapshots were taken after additional asynchronous work and therefore differ. The first, default and repeated-true endpoints exceed the historical validator's 720-round budget. The production physical cap is a separate 1,000-round bound; that distinction must remain explicit, and this experiment does not change either expectation or suppress complete volleys to satisfy it.

## Trace attribution: work moved between events

| Main renderer event | True: total / count / mean | False: total / count / mean |
| --- | ---: | ---: |
| `CanvasRenderingContext2D::FinalizeFrame` | 1,536.578 ms / 40 / 38.414 ms | 1.705 ms / 44 / 0.039 ms |
| `LayerTreeHost::DoUpdateLayers` | 0.845 ms / 5 / 0.169 ms | 1,657.210 ms / 44 / 37.664 ms |
| Enclosing `Commit` | 20.406 ms / 40 / 0.510 ms | 1,679.165 ms / 44 / 38.163 ms |

`Commit` encloses layer-update work, so these nested costs must not be added. Disabling desynchronization makes FinalizeFrame look almost free while a comparable cost appears in the layer commit. The plausible interpretation is that native Canvas work moved to a different point in the pipeline. Overall cadence did not improve. The gzip traces and full event analyses are retained for independent inspection.

Fresh `SystemInfo.getInfo` reports software 2D Canvas, software rasterization and compositing, ANGLE SwiftShader, Skia backend None, and no hardware Vulkan. These properties qualify this execution host; they do not waive acceptance or establish real-device performance. All four live `#stage` inline transforms were empty, so active screen-shake CSS is not required for the observed bottleneck. Trace categories were queried before a renderer page existed; an empty filtered category list is not proof that later renderer tracing has no additional categories.

## Genuine visual review

The six frozen fixtures cover a portrait horde, a visibly engaged landscape dense crowd, portrait and compact-landscape boss entrance, a free boss reward, and fractional DPR 1.5. Comparing true against false and default yields zero changed Canvas pixels in all twelve pairs, including alpha. Freeze-time fixtures are pixel evidence only and do not prove motion or natural gameplay.

The reviewer opened the true/false landscape dense pair, compact boss entrance, portrait free reward and original live stress screenshot. Dense actor bodies and squad positions remain present, the compact boss announcement and HUD remain distinct, and the reward cards visibly identify free upgrades. Live images show the full boss, troops, red enemies, warning beams and projectiles; no alternate renderer was substituted. No visual regression was found from this flag-only change, but that alone is insufficient reason to retain it.

Zero page errors were recorded. No production source change is included in this evidence commit.

## Reproduction

Run `tools/canvas-desync-validation.mjs` with `BLASTLINE_PROFILE_ROOT` pointing to a checkout of the exact revision and `BLASTLINE_CHROMIUM_PATH` pointing to the installed Chromium Headless Shell. The tool freezes all runtime bytes before serving them and emits a new dated directory. Later gameplay revisions can be tested, but their results are different experiments and must retain their own source hashes.
