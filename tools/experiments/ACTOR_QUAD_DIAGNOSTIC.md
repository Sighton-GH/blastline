# Actor image replay experiment

This is a diagnostic hypothesis, not a replacement renderer. Production imports
neither file. A production rewrite is not justified unless the same actor image
stream has acceptable pixels and an unambiguous end-to-end improvement on the
actual backend, including any copy back into the existing Canvas scene.

## Exact scope

`tools/actor-quad-validation.mjs` snapshots a committed runtime before launching
Chromium and acquires the shared browser-validation flock. It instruments the
served bytes only. After three seconds of the ordinary stress fixture, it freezes
time and records every real `drawImage` in `drawEnemies` (including the boss) and
`drawPlayer`, during an otherwise complete production `draw()`.

The record preserves image identity, dimensions, source crop, destination,
transformation matrix, global alpha, composite mode and smoothing. It counts
omitted path/text/gradient operations. Unsupported clips, filters, shadow state
or composite modes fail explicitly. The complete frozen production screenshot
is separate from the actor-image-only surfaces.

Only those image commands are replayed on transparent surfaces of the original
Canvas backing size, then displayed at the original CSS viewport. Actor positions,
image contents, ordering, opacity, boss boot crops and additive glows remain.
Every image-based actor shadow remains in the stream. Non-image paths, equipment
marks, vector shadows, health bars, text, background, projectiles, UI and physics
are omitted from **both** image replays. Their absence
makes every result ineligible for gameplay or release performance acceptance.

Canvas timing uses the original production image objects, including ImageBitmaps.
The GL texture upload uses a one-time canonical sRGB Canvas copy, which is compared
against the original Canvas stream pixel for pixel before timing. This avoids
accidentally slowing the Canvas baseline by replacing its ImageBitmaps with
Canvas sources. It also makes WebGL's premultiplied-alpha pixel-store option
effective: that option is ignored for ImageBitmap inputs by the WebGL specification.

GL uses premultiplied alpha, the recorded source-over/lighter/screen blend modes,
and contiguous batches only when image, smoothing and composite mode match.
Transforms and ordering are unchanged. No actor sorting or command omission is
permitted. Both replays avoid redundant state assignments: Canvas elides unchanged
matrix/alpha/smoothing/composite writes; GL elides unchanged texture/filter/blend
writes. The frozen GL vertex buffer is constructed once, so a result cannot
estimate the cost of updating moving geometry in a production renderer.
Source-over and screen use normal source-over alpha; lighter adds and
clamps both colors and alpha. GL uses linear or nearest sampling without mipmaps;
Canvas's smoothing quality may differ. Eight-bit blending, crop-edge filtering,
triangle edge coverage and resampling differences must be quantified and reviewed,
not relabeled as exact pixel equality.

Primary specification:
<https://registry.khronos.org/webgl/specs/latest/1.0/>

## Commands

Use the same Chromium executable used by the existing evidence, without adding
GPU/SwiftShader flags. First run the default pixel/capability pass:

```sh
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/actor-quad-validation.mjs
```

`BLASTLINE_PROFILE_ROOT=/absolute/checkout` selects a different committed runtime.
The output directory contains the source manifest, exact ordered image commands,
raw pixel images, a clearly named analytical error map, backend metadata and a
checkpointed report. A successful collection is not a visual or speed pass. If
WebGL is unavailable under the existing launch configuration, preserve that result
and do not add flags to force a comparison.

Only after actual pixel review, request timing explicitly:

```sh
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/actor-quad-validation.mjs --timing
```

Fresh surfaces prevent pixel-readback heuristics from biasing timing. Two four-trial
ABBA groups compare Canvas/direct GL and Canvas/GL-to-Canvas copy. Each has a
separately excluded 500 ms warmup followed by **all** native rAF/draw/submission
samples for four seconds at 4x CPU throttle. No `gl.finish` or readback occurs in
these measured frames. Rendering runs once per callback. Separate 2.5-second CPU
and Chrome trace samples follow for each mode; their instrumentation is not mixed
into the cadence trials. Raw timelines, compressed profiles/traces and analyses
remain available. Inclusive trace durations overlap and must not be summed as
an independent frame budget.

After all native cadence and profiler samples, two additional four-trial ABBA
groups measure explicit completion fences. Each draw reads the **entire** RGBA
surface back: Canvas `getImageData`, GL `readPixels`, or destination Canvas
`getImageData` after a GL-to-Canvas copy. Both APIs allocate a fresh pixel array.
Each 1.5-second sample follows a separately excluded 250 ms warmup and retains
all per-frame submission, readback and completed-frame times. These are
synchronized readback diagnostics, including allocation/checksum costs, not
native frame-pacing gates. Keeping them last prevents readback heuristics from
contaminating the earlier native comparison. A one-pixel read would not provide
equivalent whole-surface completion evidence for a deferred tiled renderer.

The copy trial combines the actor stream into one GL-to-Canvas copy. The real
production draw order includes other layers between enemies and the squad, so
preserving that order can require additional passes/copies. This trial is an
optimistic integration estimate, not the complete cost of a production port.

Physical display presentation, full live gameplay, the required 60-second dense
sample, and the five-minute soak are **not** measured by this experiment.
