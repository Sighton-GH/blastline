# Scrolling fence renderer review

Gameplay base: `9d84766` (same gameplay as root `b31c82d`; the one-commit difference is the cherry-picked audio fix). Actual source SHA-256 hashes, Chromium version and raw samples are in `measurements.json`. The after variant contains only the fence batching patch.

## Change and observation

Six material batches per bridge side replace hundreds of per-post shadow/base/body draw submissions. All fence post positions, counts, scroll phase, taper dimensions and picket widths remain. Rounded picket paths retain the original round line caps. A bounded 400-number scratch buffer replaces no gameplay entities and creates no new persistent canvases.

The actual browser `before-horde.png` and `after-horde.png` were opened and inspected. The straight deck edges, individual posts, continuous rails, pickets, lamp bases and lighting remain visually coherent at the same positions and scale. Minor antialias/compositing overlap differences are possible where translucent post materials touch in the distance. No visible rail gaps, new clipping or missing geometry was found in these captures. This comparison is a targeted visual assessment, not the final game scorecard.

## Measured result

Three alternating Chromium 156 CPU-throttled 4x diagnostic trials used the same seed909 fixture and fixed simulation state. Environment-layer means before:20.279,11.512,11.092ms; after:3.746,5.688,4.204ms. Median11.512 to4.204ms is a63.5% reduction. The slow first trial is retained. These are layer microbenchmarks, not frame acceptance.

Separately, eight-second real draw measurements had p9583.4ms before and66.8ms after. Draw intervals over50ms remained59.84% and53.91%. **Both still fail the33.3ms/<1% stress acceptance gates.** Enemy and simulation work require further optimization. All raw samples remain in the report; no outliers were removed. No browser exceptions were observed.

The accompanying `renderer-profile-b31c82d` directory preserves the earlier full-fidelity root profile (stress drawp95100ms, normal16.7/16.8ms), and `renderer-pass1-...d533c0e` preserves the failed Deploy run caused by the subsequently repaired residual audio `DISABLED` reference. Neither is reported as accepted.

Reproduce the targeted comparison before committing the after source with:

```bash
BLASTLINE_CHROMIUM_PATH=/path/to/chromium-headless-shell node tools/fence-render-validation.mjs BEFORE_COMMIT
```
