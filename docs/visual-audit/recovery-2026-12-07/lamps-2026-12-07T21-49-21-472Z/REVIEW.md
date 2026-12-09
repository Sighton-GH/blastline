# Bounded lamp artwork prototype — first paired review

The later alternating diagnostic rejected this optimization for production; see the adjacent `lamp-alternating-2026-12-07T21-54-06-356Z-6381904ccb91/REVIEW.md`. The original first-pair assessment is preserved below.

## Decision at this stage

The artwork and resource behavior pass this scoped review. The first performance pair is **inconclusive as a net improvement**, and both full-fidelity live samples fail the existing stress timing gates. Keep this evidence even if the optimization is rejected. An alternating same-page diagnostic is planned to distinguish lamp work from host variation before deciding to retain the production prototype.

## Candidate and method

The baseline is `1cee66a` (runtime from root `3237d9d`, with soak instrumentation and the full-background `drawImage` frame probe). The candidate changes only the lamp artwork path in `src/game.js` and adds `src/lamp-sprites.mjs`. All runtime bytes were captured before opening the browser. `measurements.json` records the complete source manifest and the exact baseline game override hash. Assets, posts, pickets, actor renderer, collisions, populations, audio and update rules are identical between the two served candidates.

Chromium Headless Shell 156.0.8078.114 ran at 1365×768 and DPR 1, with CDP 4× CPU throttle. Each candidate had an eight-second live stress measurement. A separate trace then used the same frozen state after 12 fixed simulation seconds. The traces are diagnostic, not acceptance; the original frozen samples do not advance simulation. Browser timing was isolated from the other project browser jobs. The renderer selected its ordinary 0.72 adaptive scale in both variants.

## Prototype behavior and bounded resources

The original vector lamp artwork was extracted intact into a canonical fallback. It includes the flanged base, tapered pole and sky-side highlight, inward arm and housed head, radial warm glow, bright core, contact shadow and pooled deck light. Projected foot coordinates and the original scrolling phase are unchanged. Posts and pickets remain in the same compound paths as before.

The cache pre-bakes both arm directions at fine far-depth levels and one proportional near level. At near depths every minimum-pixel clamp is inactive, so proportional scaling preserves the original geometry. At far depths, the exact pole height is retained and the maximum analytic head/width clamp displacement is under 0.1 CSS pixel. Raster antialiasing can differ from direct path rasterization; this is not a pixel-identical change.

There are exactly 86 immutable sprites, totaling 874,373 backing pixels (about 3.34 MiB of RGBA source storage). All 86 converted successfully and 874,287 obsolete canvas pixels were released. The cache allocated no new sprite or gradient during warmed draws. Resizing from desktop to portrait retained the same 86 sprites. With `createImageBitmap` deliberately unavailable, the same complete artwork remained available through the finite canvas fallback. There are no skipped lamps or per-stress fidelity changes.

## Measured timing

| Evidence | Before | Cached lamps |
| --- | ---: | ---: |
| Live actual canvas-draw p95 | 100.0 ms | 83.3 ms |
| Live draw intervals strictly over 50 ms | 64.29% | 67.50% |
| Actual draw / rAF ratio | 1.000 | 1.000 |
| Frozen Canvas FinalizeFrame mean | 42.743 ms | 38.533 ms |
| Frozen animation-callback mean | 10.162 ms | 14.093 ms |
| Frozen squad / active enemies / player rounds | 60 / 203 / 403 | 60 / 203 / 403 |

The frozen states have the same boss time, counts and render scale, but the first trace begins directly after fixture reset/advance and both traces contain roughly 200 ms FinalizeFrame outliers. The mean raster saving is approximately offset by callback variation. The previous complete-control diagnostic varied by several milliseconds between otherwise identical samples. These observations do not establish a dependable overall gain. The live samples also end with different bullet populations because their elapsed simulation progress differs under wall-clock scheduling. Their raw samples are retained, and neither is close to passing the unchanged 33.3 ms / less-than-1% over 50 ms stress gates.

The new frame probe did observe one complete scene draw per rAF in both variants. The browser probe arrays were empty and inactive after each sample was serialized, directly confirming the soak instrumentation cleanup in a real browser. This is a short instrumentation smoke, not a five-minute soak result.

## Genuine pixel review

The portrait before/after PNGs and the labeled vector/cache artwork board were opened and inspected. Pole taper and height, side-specific arm direction, head alignment, warm light, contact shadows and deck pools remain convincing and aligned. The board explicitly identifies itself as isolated artwork, not gameplay. Complete landscape horde, portrait horde, boss phase-three and gate captures are retained, as are the frozen stress states and resized portrait scene.

| Canvas comparison | Changed pixels | Mean absolute channel delta (0–255) | Maximum channel delta |
| --- | ---: | ---: | ---: |
| Landscape horde | 5,312 / 1,048,320 (0.51%) | 0.0183 | 61 |
| Portrait horde | 9,101 / 329,160 (2.76%) | 0.0766 | 56 |
| Landscape boss | 5,236 / 1,048,320 (0.50%) | 0.0173 | 61 |
| Landscape gate | 5,312 / 1,048,320 (0.51%) | 0.0183 | 61 |

The larger changed components follow the lamp columns, bases and glows along the bridge edges. The native canvas fallback has the same comparison metrics as the ImageBitmap candidate. These tiny global averages are descriptive, not a replacement for opening the images or a threshold invented to force a pass. There were zero browser errors.

All 138 repository tests pass on this prototype. The scoped unit regressions verify bounded cache reuse, no per-frame gradient creation after warming, released bitmap source canvases, analytic depth/anchor accuracy, and complete unsupported-API fallback. Whole-game stress and soak acceptance remain outstanding on the final integrated source.
