# BLASTLINE release polish checkpoint

**Playable in local Chromium. Not ready to release.** The interaction,
responsive, progression, and five-minute soak checks passed. All three
60-second dense workloads missed the frame-time gates.

The candidate is in the original checkout on `devin/release-polish`, based on
`141a7e6ef0c267c0f0a52e3b3fb8462a60b0279d`. The validator froze the working
tree's runtime files. Their SHA-256 snapshot was
`a3d83696bf7a28747e682f107dcfa7d3c4309777b0a8c8cedd6ef13855153537`.
The runtime did not match the base Git commit, and no captured file changed
during the run.

## What changed

- Steering respects touch ownership and keyboard input. Dragging vertically
  no longer activates touch hold-to-compact. The gate HUD uses the same lane
  boundaries as the gate reward.
- The first paid armory picks unlock after a clear. Reopening the pause shop
  uses the remaining picks. Upgrade details trap focus, prevent underlying
  purchases, and return focus to the opening button.
- Converted enemies stop contributing hostile breach damage, sapper blast
  targets, and warden protection on the conversion step. Opening hordes
  now introduce Sprinters on wave 2 and leave Swarmers for wave 8.
- Projectile queries reject non-overlapping projected bounds before checking
  exact moving hulls. Shock reuses a nearest valid target during the same
  collision sweep and retargets when it dies or converts. Neither change
  reduces the number of real projectiles or skips a rendered frame.
- Scrolling bridge furniture retains its motion and geometry. The water and
  boat clip uses the straight projected deck edges.

## Current evidence

`npm test` passed 336 tests with no failures and two skips for unrecovered
vehicle-master checksums. JavaScript syntax checks and `git diff --check` passed.

The [full Chromium report][full] records 731 of 743 checks passing, 32
browser captures, 60 accelerated wave clears with 20 boss encounters, and
no console or network errors. The earlier interaction timeout did not recur.
The [mechanics fixture][mechanics] passed all 24 cases on the same frozen
runtime snapshot. Its overall result is `false` because it also requires a
runtime that matches the Git tree.

**Measured frame starts.** Chromium 159.0.8154.6, Intel i7-6700,
SwiftShader/software Canvas. Raw p95 is shown; the validator applies the
documented refresh normalization. The limits are 16.7 ms in normal play,
33.3 ms at 4x throttle, and less than 1% of intervals over 50 ms.

| Workload | Raw p95 | Over 50 ms | Result |
| --- | ---: | ---: | --- |
| Desktop, 8 s | 16.7 ms | 0% | Pass |
| Mobile viewport, 8 s | 16.8 ms | 0% | Pass after refresh normalization |
| Ordinary stress, 60 s at 4x | 100.0 ms | 99.2% | Fail |
| Legal advanced build, 60 s at 4x | 183.4 ms | 100% | Fail |
| Synthetic combined maxima, 60 s at 4x | 266.7 ms | 100% | Fail |
| Soak, 300 s | 16.8 ms | 0% | Pass after refresh normalization |

The soak's sampled entity counts stayed within their limits. JavaScript heap
after garbage collection grew 2.66%, below the 15% limit. All measured
callbacks drew. Simulation advanced 59.8 s in ordinary stress, 41.3 s in
legal advanced stress, and 30.4 s in the synthetic case, each over about 60 s
of wall time.

The [short hardware diagnostic][gpu] used an NVIDIA GTX 745 on the preceding
snapshot. Ordinary stress reached 33.4 ms raw p95 and passed after refresh
normalization. Legal advanced and synthetic p95 still missed at 116.7 ms and
150.0 ms. That is useful for separating rendering cost from remaining game
work; it is not a pass for this candidate. The [paired Shock profile][shock]
recorded fewer samples in the contact resolver, but did not establish a
repeatable improvement in frame cadence.

## Visual review and release gaps

Current desktop home, dense combat, and armory captures and current portrait
dense combat, boss entrance, armory, reward, pause, and recovery captures were
reviewed. The bridge remains straight, blue and red formations read separately,
and the boss and primary menu controls fit the reference views. Health bars
and silhouettes overlap in the densest portrait formation. This is a still
image review, not motion or independent visual acceptance.

Remaining work:

1. Improve worst-case projectile contact cost and software Canvas raster
   cost. Compare with the same independent, full-workload timing probes
   before adopting a renderer or packet fast path. The separate stable-contact
   prototype is not included in this candidate.
2. Reconcile the inherited post-wave-four enemy growth offsets with the
   specification's per-wave factors. Verify the resulting difficulty curve
   with current-source balance runs and uninterrupted play at each difficulty.
3. Complete ordered motion and independent visual review, verify on physical
   mobile hardware, and repeat the mechanics and full gates on the integrated
   revision. Do not use this checkpoint as deployment approval.

[full]: ../../visual-audit/recovery-2026-12-07/devin-final-candidate-2026-12-08T20-53-58-705Z-141a7e6ef0c2-dirty/validation-full.json
[mechanics]: ../../visual-audit/recovery-2026-12-07/devin-final-mechanics-a3d83696bf7a/report.json
[gpu]: ../../visual-audit/recovery-2026-12-07/devin-hardware-diagnostic-2026-12-08T20-32-23-078Z-141a7e6ef0c2-dirty/validation.json
[shock]: ../../visual-audit/recovery-2026-12-07/devin-shock-comparison-2026-12-08T20-40-12-590Z-d445eb0f5580/report.json
