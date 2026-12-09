# Restored road and feedback rendering

This batch reconstructs work lost when the executor returned an older filesystem snapshot. It is a new implementation and requires new browser evidence. Historical captures described in `EXECUTOR_ROLLBACK_HANDOFF.md` do not validate these bytes.

## Changes and reasons

- The original fine asphalt runtime asset survived as Git blob `efe96c321821288955f39c2b307f37f6993ee32c` and was recovered through the repository. The 1,254 by 1,254 RGB WebP is 477,788 bytes; SHA-256 is `038bc6b2291a96187653de07a6956d0898685a5956bb14c7f0828a871c686d69`. It was generated specifically for BLASTLINE and inspected before optimization. The original source master and exact generation prompt did not survive the filesystem rollback. Neither has been reconstructed or fabricated.
- The old asphalt was loaded but unused. The new material is sampled by inverse pinhole projection while rebuilding the static environment cache. Fine grain, wheel wear, continuous edge paint and curb contact shade follow the existing rigid deck geometry. No extra canvas, ordinary-frame material rendering or camera change is introduced.
- Squad shadows now remain on the ground while steering. Enemy and boss shadows no longer follow animated vertical bob or armor lean. The warm squad light uses the complete cached radial gradient stretched into an ellipse, eliminating the hard edge caused by clipping a circular gradient at 42% of its radius.
- Landscape boss announcements move into available water, with widths derived from the projected road at the bottom of the card. Portrait uses the existing boss health card for its live encounter announcement; the separate death payoff remains.
- Ongoing boss-phase capture fixtures expire the spawn-only announcement. The historical phase-three screenshot overlap was partly a fixture-staging error, so it is not being misreported as a proven natural phase-three defect.

## Baseline and verification

The recovered source checkpoint `6770033cc14841563d5e989c01ed922362085eb9` passed all 174 unit tests again. Commit `fcddb0f` restores 402 unchanged historical evidence files from the surviving `d666e55` object tree: 261 PNGs, 104 WebPs, three videos, 31 compressed traces and three JSON reports. These are historical evidence, not new tests.

New browser screenshots, steering-shadow instrumentation, real boss/card bounds and integrated performance results remain required. Material quality has not been rescored for this reconstruction. No release or visual acceptance is claimed by this document.
