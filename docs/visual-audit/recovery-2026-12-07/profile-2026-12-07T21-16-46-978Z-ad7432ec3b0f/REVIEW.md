# Exact integrated-candidate Chrome profile

The runtime was served from a complete immutable snapshot that matches `ad7432ec3b0f`. All runtime hashes, browser version, launch configuration and GPU metadata are retained in `measurements.json`. The run opened the actual Deploy button and kept ordinary audio graphs running. No browser errors occurred.

The eight-second 4x CPU stress sample **fails**: actual-draw p95 99.9 ms; 71.90% of intervals strictly over 50 ms; draw/rAF ratio 1. At the end there were 60 visible squad members, 204 enemies, 469 player bullets, one hostile round, 98 particles and one telegraph. This is a short diagnostic, not the full 60-second stress/300-second soak acceptance.

## Bottleneck attribution

Separate three-second CPU and Chrome trace windows follow the raw timing sample, so recording overhead does not affect the reported cadence window. GPU metadata reports software Canvas, software compositing and SwiftShader on this host; these results do not describe a physical phone GPU.

The trace contains 40 `CanvasRenderingContext2D::FinalizeFrame` events totaling 1,499 ms (37.5 ms average, 166.1 ms maximum), on the renderer main thread. Their only instrumented child work is about 3.4 ms of software image-decode cache maintenance; most finalization cost is opaque at this trace granularity. Animation callbacks total roughly 1,082 ms. These inclusive durations can overlap, so they cannot be added as a frame budget. Canvas source snapshot events occur 8,598 times and total 157 ms. Compositor thread task durations are much smaller, about 54 ms over the trace.

The evidence supports investigating software Canvas finalization in addition to JavaScript. Immutable ImageBitmap source conversion is a testable hypothesis for reducing repeated source-canvas snapshot overhead; this trace does not establish that snapshots explain all finalization time.

CPU samples identify base enemy `drawImage` (65 samples) and enemy mask overlays (10), with 109 `drawImage` samples across all callers. `collectProjectileHits` has 53 self samples; `update` has 69 self/355 inclusive; `drawEnemy` has 46 self/176 inclusive. Floating labels now account for six cached image samples and two measurement samples, with no repeated `strokeText` hot stack. Detailed call paths are retained in `cpu-analysis.json`.

The audio graph reports running context, ambience, peak eight voices and no dropped voices. Playwright's ordinary headless launch mutes physical output, so audible sound quality is not verified by this run. Heap figures are instantaneous diagnostics; they do not establish soak stability.

## Evidence boundaries

The raw compressed Chrome trace, CPU profile, aggregate analyses, all raw cadence arrays and a real stress PNG are retained. The trace thread CPU durations and sample-weighted durations have different semantics and must not be treated as interchangeable. This report contains no passing performance or final visual claim.
