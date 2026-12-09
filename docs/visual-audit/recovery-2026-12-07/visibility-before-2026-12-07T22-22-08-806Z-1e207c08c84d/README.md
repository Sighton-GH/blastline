# Interrupted visibility observation — diagnostic only

The executor disconnected during this browser run. The original process did not
write its final per-enemy JSON. The raw runtime manifest and 16 WebP screenshots
were recovered intact after the host returned. This directory is deliberately
retained separately from the complete rerun; it is **not a passing validation**.

Source: `1e207c08c84d` (the production runtime is identical to `4bd234d`). The
source-preserving observer is `tools/recovery-visibility-browser.mjs` at that
commit. It used native Deploy and real-time combat with only `Date.now` fixed for
a reproducible initial seed. Gate screenshots are separately labelled fixtures
using actual `GATE_LIBRARY` titles/effects. No damage, health, movement, or firing
advantage was introduced.

The following summaries reached tool stdout before the disconnect:

| Viewport | Runtime kills | Observed dead enemies | Dead body bounds overlapping a visible HUD rectangle | Dead enemies with horizon alpha below 1 |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 152 | 153 | 0 | 151 |
| 1365 × 768 | 38 | 40 | 38 | 38 |
| 844 × 390 | 44 | 46 | 0 | 44 |
| 320 × 568 | Not recovered | Not recovered | Not recovered | Not recovered |

Observed dead enemies include breach cleanup and must not be equated with
rewarded kills without HP/state correlation. A faded death means alpha below 1,
not necessarily invisibility. The observer uses conservative projected body
rectangles against DOM HUD bounds; this is not a per-pixel silhouette test.

The first three viewports have natural snapshots at approximately 2, 4, 7 and
10 wall-clock seconds. Portrait and desktop also have real-label gate fixtures
at world depths .55 and .75. No fourth-viewport result or final error summary was
recovered. The full rerun must recover exact per-enemy states and error/network
results before the issue can be closed.

Actual pixel inspection after recovery confirmed that the desktop 4-second
image has approaching red heads/upper bodies covered by the top HUD. The
portrait real-label gate image at .55 shows full production units, but the
small text extends beyond the narrow energy panels and is difficult to read.
Those findings justify a targeted repair; this interrupted run does not prove a
fix or satisfy natural-run, animation, performance, or release acceptance.
