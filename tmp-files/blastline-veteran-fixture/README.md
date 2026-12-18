# Veteran equipment checkpoint

## Source

The original prototype and Canvas precision witness came from `b151ce80fb31820ed826a7a760d0dc5c9a556e31`. The recovered source was applied selectively to comprehensive `7f48e090576733833feacee8a56bf7878c919c6a`. The older branch's pooled-record initialization and fixed boss attack timer changes were excluded.

- `3387c6c37610ef538ea892dac5f777bdd9a64e2e` restores the prepared twin-barrel equipment and its observer.
- `d12ace4212b5531a0950c4759f6f27cb15cf1ab7` applies the firing lean to the sprite even as steering settles.
- `1187799` extends the art witness with explicit recoil and micro-LOD checks. The runtime bytes are identical to `d12ace4`.

The carbine is original vector drawing code baked into variants of the existing authorized player images. No new external artwork or runtime image requests are involved. The full cache contains 112 prepared art surfaces with 3,043,102 pixels, including the four part-only fallback surfaces. On the missing-art test, exactly the four fallback surfaces remain and total 186,880 pixels. Surface counts and pixels describe these cached images. The counts do not estimate total native renderer memory.

## Correctness and visual evidence

The full candidate Node suite passed 302 tests without errors or skips. See `unit-suite.tap`. The small-lean regression fails before the fix in `small-lean-before.tap` and passes with the final source in `focused-after.tap`.

The 60-pose baseline browser witness completes with 179 passing checks and 74 failing checks. It records the missing second visible bores and raw physical mismatches of 0.0358–0.0561 CSS pixels in the six near-zero lean cases. The baseline report remains unchanged at:

`/tmp/blastline-veteran-work/docs/visual-audit/recovery-2026-12-07/veteran-equipment-baseline-2026-12-08T04-21-58-233Z-7f48e0905767/`

The first after witness passes all 253 checks at `d12ace4212b5531a0950c4759f6f27cb15cf1ab7` on Chromium 159.0.8154.6. The snapshot hash is `dce7cd8f910e119961931b69d0ba59016437a31c37718c23ad2825fee89bb461`. It records 356 emitted origins across 178 visible firing actors and has no unexpected console, page, or request errors. Maximum error after the independently modeled native translation is 1.97e-12 CSS pixels at an unchanged 1e-6 CSS-pixel threshold. The largest raw residual remains recorded at 3.77e-5 CSS pixels. The pure negative controls reject 0.01px coherent movement, swapped bores, wrong lean, one-port drift, mixed translation models, shear, and invalid geometry.

`/tmp/blastline-veteran-candidate/docs/visual-audit/recovery-2026-12-07/veteran-equipment-integrated-2026-12-08T04-22-18-421Z-d12ace4212b5/`

The selected dry crops in `dry-readable-comparison.png` compare the native screenshots. Distinct steel bores and visible attachment to the left side of the retained character silhouette were inspected in rifleman, gunner and landscape captures. Those crops represent a targeted equipment inspection on an emulated viewport. They do not establish overall gameplay art quality.
