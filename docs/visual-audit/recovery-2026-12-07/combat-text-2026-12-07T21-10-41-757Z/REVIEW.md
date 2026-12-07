# Bounded floating-text cache — targeted comparison

The server captured the runtime into memory before launching Chromium 156.0.8078.114. Both variants use the same `fbad3a1` gameplay/actor/audio code; only the `drawEffects` text block and the new helper differ. Every captured runtime file and both `game.js` hashes are retained in `measurements.json`. The test starts through the real Deploy button so ordinary audio runs.

| Eight-second 4x sample | Native outline | Cached outline |
| --- | ---: | ---: |
| Actual-draw p95 | 116.6 ms | 100.0 ms |
| Draw intervals strictly over 50 ms | 72.64% | 70.25% |
| Draw/rAF ratio | 1 | 1 |
| Frozen effects diagnostic | 0.175 ms | 0.033 ms |

**Both variants fail the stress gate.** This short pair is evidence of a measured local text-rendering improvement, not proof of the size of its whole-frame gain. The main frame result is noisy and needs integrated-candidate verification. No frame samples are removed. The synchronous effects number is a diagnostic and is not a substitute for live frame cadence. No browser errors occurred.

The before/after stress PNGs and `text-grid.png` were opened and inspected. The stress state preserves squad members, enemies, projectiles and the full environment. Nine text cases compare labels, colors, sizes, opacity and descenders. Centered alphabetic placement and separate fading stroke/fill layers remain. Raster antialiasing differs slightly, most visibly in the smallest 10 px label; these images are actual captures, not edited comparisons.

Pixel review found a pre-existing miter-stroke defect: acute corners, especially the W in BOSS DOWN, extend into long dark spikes outside the glyph. The final cache explicitly rounds joins to remove that defect. The final rounded-outline pixels were captured separately in `../combat-text-2026-12-07T21-11-46-688Z/`; the timing above predates that small outline-style correction and is not labeled as a measurement of the final exact source.

The cache retains all labels and animation. It uses 64 px raster glyphs, separate stroke and fill atlas regions, a 96-entry LRU, and at most 1,048,576 cached pixels (4 MiB of RGBA backing pixels). Eviction shrinks old canvases to release their backing store. An oversized label uses complete native text instead of allocating beyond the budget or truncating text. Three Node regressions cover reuse/fade layers/placement, eviction and pixel limits, distinct colors, and oversized-message fallback.
