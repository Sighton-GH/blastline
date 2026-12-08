# BLASTLINE validation

The acceptance contract is [the December 7 recovery mandate](CODEX_BLASTLINE_RECOVERY_MANDATE.md). Browser captures, performance measurements and interaction assertions must come from the exact candidate being assessed. Concepts and older reports are historical evidence, not proof of the current build.

## Reproducible setup

```bash
npm ci
npm run browsers:install
npm test
node --check src/game.js
node --check src/core.mjs
node --check tools/final-browser-validation.mjs
```

Playwright is pinned in both the manifest and lockfile. Browser installation is explicit because browser binaries are platform dependencies, not repository assets. On Linux, `npx playwright install-deps` installs the browser system dependencies when the environment permits it.

The validator normally uses the Chromium supplied by Playwright. A separately installed Chromium or Chromium Headless Shell can be selected with `BLASTLINE_CHROMIUM_PATH=/absolute/path/to/executable`; the report records that override and the actual browser version. This is useful in restricted environments where the Playwright binary CDN is unavailable. It does not alter the workload or acceptance limits.

## Commands and scope

```bash
npm run validate
npm run validate:full
```

`validate` runs captures, interactions, responsive checks, 60 accelerated wave completions containing 20 boss encounters, normal performance, an eight-second throttled stress measurement, a 15-second soak, synthetic combined-maxima pressure and a legal advanced build. `validate:full` extends every throttled stress fixture to 60 seconds, normal samples to eight seconds, and the soak to five minutes.

The synthetic combined-maxima case deliberately combines more than four upgrade lines and is labeled impossible purchase breadth. It no longer claims to be a legal maximum build. The separate legal build is constructed through the production `purchaseUpgrade` rules: capped Fire Rate, Multishot, Pierce and Ricochet, plus utility reinforcements, with real prices, two picks per visit, four lines and a declared late-run item budget. Its points and completed-wave/boss prerequisites are supplied fixture inputs; it is not a naturally played run. The surrounding crowd, protection, formation density and sustained Frenzy remain explicit QA overrides for workload comparison. Both fixtures retain the same timing gates.

Focused development commands are deliberately labeled with a restricted scope in their report:

```bash
npm run validate:perf
npm run validate:functional
npm run validate:captures
BLASTLINE_BROWSER=firefox npm run validate:functional
BLASTLINE_BROWSER=webkit npm run validate:functional
```

Firefox and WebKit functional runs supplement Chromium. Chromium is required for the CDP CPU-throttling and heap measurements. Mobile contexts are emulation, not a physical-device test. Headless browser results do not prove a phone's GPU, thermals, audio output or physical display presentation.

Each major validation section records an exception and allows the independent sections to continue. A timeout is a failure; it is never counted as a skipped success. `pass` applies only to the explicitly recorded command scope. `automatedFullMatrixPassed` is true only for the full-duration, complete Chromium matrix with no automated failures. A separate natural-play and visual review is still required by the mandate.

## Interaction and responsive coverage

The tests use trusted DOM keyboard, mouse and touch-tap actions for difficulty selection, deploying, steering, pause/resume, pause-shop navigation, purchases, reward selection, retry and home controls. QA setters are labeled fixtures for expensive or rare states: wave-end transitions, bosses, gates, effects, revival, and stress populations. These fixtures are not natural playtests.

The 20-boss test advances the ordinary wave-end path through 60 waves. It asserts that only every third wave enters a boss encounter, that each free reward offers three available unique cards, and that both ordinary and boss armory exits advance exactly once. It does not force a boss on every wave.

Responsive interaction coverage includes 320x568, 360x800, 390x664, 390x844, 430x932 at DPR 3, 768x1024, 1024x768, 1280x720, 1365x768, 1440x900, and 1920x1080. It checks reachable combat controls, HUD placement, the last armory card, upgrade detail dismissal, and live rotation. The full capture matrix separately covers the two primary viewports in home, horde, gate, dense combat, Frenzy, pause, armory, revive, boss phases, chaos, and Game Over.

The capture matrix now distinguishes the pause dashboard, paid pause-shop, paid between-wave armory, and actual three-card free boss reward. DOM/state assertions verify the label against the screen shown. It also captures the actual boss spawn frame and the delayed boss-death effect before the armory opens. Dense captures keep the same crowd count but place the existing formation at visible engagement depth; at least 80 enemies must project below the HUD into the combat area. Earlier captures named `reward` showed an ordinary paid Wave 5 armory, and those named `shop` showed the pause dashboard. Earlier dense captures counted enemies behind the horizon/HUD. Those historical files are preserved and must not be presented as proof of the corrected states.

Approved persistent keys are `blastline-records-v1`, `blastline.profile.v1`, and `blastline.muted.v1`. A fresh run resets combat state, spendable run points and purchases; the owner-approved profile, salvage and settings remain. An unrelated storage sentinel must remain untouched.

## Frame timing and hard performance gates

The external frame probe observes both raw rAF callbacks and the full-canvas background `drawImage` that starts each actual scene draw. It does not depend on a redundant clear, so an opaque canvas can be measured normally. It preserves **all** measured intervals, including the first samples and long stalls. It also records raw draw wall-clock timestamps, before/after simulation clocks, entity counts and render scale. No frame samples are capped, dropped or filtered out of the summary.

Actual draw cadence uses the browser animation timeline timestamp at each complete game-canvas background draw. The independent wall-clock series captures scheduler variation. These are real canvas draw measurements, not a claim to have measured physical display scanout.

- Normal portrait and desktop p95: at most 16.7 ms.
- Dense 4x CPU-throttled p95: at most 33.3 ms.
- Frames strictly over 50 ms: less than 1%.
- Every callback should render: canvas-draw/rAF ratio at least 0.98, allowing only boundary alignment.
- Simulation clocks must advance during the measured combat window.
- Heap growth after explicit garbage collection: at most 15% over the soak.
- Stress population: at least 60 visible individual squad sprites, 180 active enemies, a phase-three boss and concurrent telegraphs at setup.
- Historical stress budgets: at most 220 enemies, 720 player bullets, 150 hostile bullets and 100 particles. Any supported higher runtime projectile maximum is measured separately with the same timing requirements; it does not replace the historical workload gate.

The soak retains continuous raw rAF, actual draw and draw-wall timelines for its entire duration, alongside the five-second entity samples and before/after garbage-collected heap measurements. It runs at CPU throttle 1× and applies the normal 16.7 ms / less-than-1% over 50 ms gates to the full sample and its opening/closing windows (30 seconds each in the full run). Window boundaries retain complete crossing intervals so a late stall cannot be trimmed away. The external frame probe releases its browser-side arrays when serializing the evidence to the runner, before the final heap collection; the timing data remains in the report without appearing as a game-memory leak.

The 720-round historical workload expectation remains a separate check from the production 1,000-physical-projectile ceiling. Soak reports retain both results; satisfying the latter does not excuse failure of the former. Entity samples are observations every five seconds, not a proof of every intervening peak. The canvas-growth check counts DOM canvas elements only; it does not enumerate offscreen canvases, ImageBitmaps or native graphics memory. Post-GC JavaScript heap growth is also not a measurement of total graphics memory.

Refresh normalization only maps timestamp quantization within 0.25 ms of a nominal 60 Hz or 30 Hz interval to that nominal interval. Both the raw and normalized p95 are retained. A missed 60 Hz refresh cannot normalize to 16.7 ms. The >50 ms fraction always uses raw samples.

Synchronous draw and layer microbenchmarks are diagnostic breakdowns. They are performed after the cadence measurements, and cannot substitute for actual frames. Stress-only render skipping, hidden sprites, unusually tiny enemies, audio suppression or any other test-specific fidelity reduction invalidate acceptance.

For bottleneck investigation, `node tools/profile-combat.mjs` serves a frozen runtime, measures eight seconds of actual 4x stress cadence, and then separately records three seconds of CPU samples and three seconds of Chrome main-thread/raster/compositor tracing. It retains the full CPU profile, a compressed raw Chrome trace, self/inclusive caller counts, grouped trace events, GPU/browser metadata, entity states and a genuine screenshot. `BLASTLINE_PROFILE_ROOT=/absolute/path/to/checkout` selects another checkout to snapshot. These are diagnostic runs, not full stress or soak acceptance. Inclusive trace events overlap; do not add them into a frame budget or mistake CPU-throttle idle samples for available capacity.

For render-command attribution, `node tools/profile-render-layers.mjs` uses the same immutable snapshot mechanism but injects diagnostic guards into the served source to omit one renderer at a time. It freezes simulation after a 12-second stress setup, measures short cadence and trace windows, and repeats complete-render controls to expose host variance. Cosmetic ambient animation continues. The dynamic-environment case also includes bridge furniture; these cases are not independent and their differences must not be added. The report preserves both the original source hashes and the instrumented game hash. Every sample, including the complete controls, is marked `acceptanceEligible: false`, and the screenshots carry a visible diagnostic banner. The background-omitted case has no production draw-probe boundary, so its draw cadence is explicitly unavailable and only its trace is used for attribution. Historical measurements taken with the earlier clear-based probe retain their recorded semantics. Omission results identify optimization candidates; they never justify removing a layer from the production game or satisfy an acceptance gate.

### Historical false-positive correction

The older renderer drew the synthetic stress scene on only every third rAF and shrank enemies to 13% of their normal size. The old validator measured only rAF, discarded the first five intervals, and accepted 48 visible squad sprites. Those historical passes do not satisfy the recovery mandate.

A fresh Chromium 156 baseline of gameplay revision `f213a7b865536c5a87d68ae894424de8d2d071de` measured stress rAF p95 33.4 ms but actual canvas-draw p95 83.3 ms, with 39.1% of draw intervals over 50 ms and a draw/rAF ratio of one third. The baseline report preserves raw timings under `docs/visual-audit/recovery-2026-12-07/baseline-f213a7b/`. Normal portrait and desktop raw p95 were 16.7 and 16.8 ms in the same short baseline. This is baseline evidence, not final acceptance.

## Artifacts

Every run writes a new immutable directory under `docs/visual-audit/recovery-2026-12-07/`, named with timestamp, Git SHA and a dirty marker when tracked files differ. Set `BLASTLINE_RUN_LABEL` to prepend a useful label. Old evidence is never overwritten.

Before opening a browser, the validator captures all runtime HTML, CSS, source modules and assets into memory. Every page is served from those same frozen bytes, even if another developer edits the workspace during a long soak. The catalog assertions also use the captured core module. Unknown new runtime files return 404 instead of being silently mixed into the candidate. Reference images under `docs/` are separate historical comparison material.

The report includes the Git revision, dirty state, a hash for every captured runtime file, an aggregate snapshot hash, whether those bytes match the stated Git revision, and any captured files changed on disk during the run. It also records browser version, executable override, host CPU/memory metadata, command scope, durations, checks, failures, raw frame samples, entity samples, screenshots, requested assets and console/network failures. Full runs also write `validation-full.json`. `runtime-asset-manifest.md` lists the observed browser requests. A report marked `runtimeMatchesRevision: false` assesses the recorded file hashes, not an unmodified commit.

Long runs write `source-snapshot.json` at startup, each completed raw performance measurement to `performance-<case>.json`, and an atomic `validation-partial.json` checkpoint at section boundaries and each five-second soak observation. The checkpoint explicitly says incomplete, has no pass verdict, and cannot claim full-matrix acceptance. A process or browser-host reset therefore preserves already completed evidence and the last soak population observation. Continuous frame arrays still require their measurement to finish; an interrupted soak is never presented as a complete one. A completed `validation.json` supersedes and removes the partial checkpoint. Chromium performance runs additionally record actual context attributes and fresh GPU/backend metadata.

Inspect the actual screenshot pixels and motion recordings in addition to the automated assertions. The visual scorecard floor remains 4/5 in each critical category and 4.2/5 overall, with a 4.6/5 target. Do not invent a passing score from geometry checks. Record reviewer observations and remaining weaknesses with the revision they assessed.

The mandate additionally requires several uninterrupted natural runs per difficulty, varied builds, projectile behavior and motion evidence, runtime-consistent balance search, independent review, and exact integration verification. A browser-test pass alone is not completion.

## Retained negative experiments

The lamp-image cache was visually faithful but rejected after an alternating same-page trace showed greater Canvas raster cost. Its evidence remains under the two `lamps-` / `lamp-alternating-` directories dated December 7, and exact replay material is under `tools/experiments/rejected-lamp-cache/`. The experiment loader reconstructs the recorded ancestor runtime plus archived prototype bytes in memory and verifies the complete historical hash. The production renderer does not import that rejected cache. Keeping a reviewed negative result prevents repeating an ineffective optimization and does not count as release acceptance.

The scoped `tools/profile-actor-layers.mjs` diagnostic separately omits ordinary infantry shadows, upright squad shadows, or static equipment marks while retaining every actor. It repeats complete controls, records actual draw/rAF samples during the trace, and distinguishes actor submission time from deferred Canvas finalization. These omissions and the tracing overhead make every result ineligible for acceptance. The first packet-corrected run did not establish a useful raster gain and did not lead to a production shadow cache.

The isolated 20-boss transaction fixture explicitly stages a cleared ordinary
wave with its scheduled events resolved. The live update still chooses the
phase and runs the boss reward countdown. DOM reward and continue actions are
exercised for all 60 waves. Dedicated elite-event regressions separately
exercise an occupied pool and the retained due event.

An independent runner watchdog fails a sample that never returns from the
browser. It does not discard intervals from a completed sample. The synthetic
and legally purchased advanced workloads run in separate browser processes.
A timed-out process is stopped before the next workload starts. Completed
frame samples are saved before browser teardown.
