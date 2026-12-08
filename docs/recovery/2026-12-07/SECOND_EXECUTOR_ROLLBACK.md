# Second executor rollback — recovery checkpoint

This is an incomplete recovery handoff, not a release certificate.

The executor disconnected again during a collision-index browser diagnostic and returned with the same older filesystem snapshot: root d666e5581d8302188c7f341f71514c0954dd53dc. Later local commit objects and worktrees were absent, not just moved branch pointers. The durable remote source checkpoint remains 6c505957bf716e34dc86b0960a08e997a4cbe2ae (equivalent runtime/source to local18beea7;194 unit tests at that time). Main remains f213a7b865536c5a87d68ae894424de8d2d071de.

## Observed work whose later local artifacts are now missing

The restored integration had reached c4174e8, containing:
- Exact deferred feedback formatting (local2016595): actual production addFloater/addCombatFloater/drawEffects regression reduces10,000 intermediate format calls to100 visible totals over100 frames, preserving all credited amounts. Complete suite199/199.
- Splitter death presentation (4ca74c5, integrated06208a4): two newborn corpses remain distinct with a road-constrained outward pose/streak, frozen death frame and unchanged .24-second lifetime. Combat positions, HP, spawn times, reward totals and RNG remain unchanged. Matched browser proof14/14 and combined198/198 units existed.
- Strict balance resume guard and fresh six-job uninterrupted versus2+4 fresh-browser comparison:11 checks passed, identical outcomes and unchanged first2 raw rows; deliberately censored60-second jobs did not pass balance acceptance. Local06b4378/3ca0b9e.
- Wave peak telemetry and restored visibility/gate/boss tooling.
- The final integrated suite at c4174e8 passed203/203,0 skipped,0 failures before disconnection. Its raw log and that revision are no longer available locally; re-run on reconstructed source.
- Original newly captured boss evidence: baseline95/297, after361/363 and supplementary42/42, all zero browser errors. Two conservative bounds failures remained retained; all12 actual selected sprite/phase/mask alpha cases showed zero opaque pixels under HUD, with positive controls. Four active-warning rotation/pause cases fired at1.983333 combat seconds from the current actual muzzle and retained the warned target.
- Original28 paired road captures,16/16 scoped checks,0 errors/failed requests. Road material4/5, contact lighting3.5/5; no overall visual pass.
- Live8-second4x stress at3ca0b9e failed: rawp95=100ms;99.0291% intervals strictly over50ms; one draw perrAF. Trace33 Canvas finalizations totaled1240.067ms, and33 game callbacks1451.021ms. Software Canvas/SwiftShader environment disclosed. Not full stress/soak.

These observations are recorded honestly as historical results. Missing raw files must not be reconstructed from prose or presented as current evidence.

## Interrupted and unaccepted work

Collision-index branch had source021f801 and harness9f0801e: skip insertion only for damageEligible===false while preserving geometry/exposure.31 focused tests and4,800 old/new contact/aim comparisons passed. The paired browser diagnostic was interrupted; no final report was recovered. A possible mismatch between broad-phase endpoint bounds and narrow-phase maximum radii is an unproven concern to reproduce.

Contact lighting had three dirty source files and no completed tests/browser run. It is unaccepted. The proposed cached alpha-silhouette shadow needs pixel, ground-anchor, and ABBA raster/cadence evidence before retention.

Marshal attack starvation was reproduced in production and real Chromium1365x768/390x844: valid reflection pressure fills150 hostile slots; two accepted .95-second telegraphs expire with zero shots while boss/player remain alive. A two-slot reserve and retain-due-warning-on-unexpected-failure repair was being implemented, not completed. Reflection cadence/damage must not be redefined to hide the issue.

The unchanged full500-run balance matrix, several full natural runs per difficulty,20 accelerated boss cycles, full60-second stress fixtures, five-minute soak, visual floor, actual audio listening, integrated browser matrix, main consolidation, remote archival/branch cleanup and exact deployment verification remain open.

## Evidence publication approval

The earlier screenshot a29b362f06fbb458f35d0585f6c128d1fdaf6302 was freshly inspected, resubmitted through the original create_blob operation and approved. Verified original upload count reached95. A different screenshot was then rejected:
docs/visual-audit/recovery-2026-12-07/combat-2026-12-07T21-20-21-963Z-5ec8fa7be6fd/landscape-massive-motion-04.webp
Git blobc3e22224ec77a96136ccec26dc5f2893f9e3060a;136,780bytes.
Automatic review said authorization was insufficient for that particular external payload. No retry or alternate route followed. A single asynchronous user question requests explicit permission to publish all BLASTLINE recovery gameplay images, motion recordings, traces and reports to Sighton-GH/blastline. No user response has yet been received. The local341-entry publication manifest was also lost in rollback; original manifest at the older scratch snapshot still survives.

## Continuation policy

Restore from the verified GitHub checkpoint. Commit and immediately back up each small source/test batch before long browser work. Preserve compact exact test metadata and source hashes remotely as soon as a run completes. Keep image uploads stopped pending the explicit approval response. Never lower acceptance thresholds or mark interrupted tests as passed.
