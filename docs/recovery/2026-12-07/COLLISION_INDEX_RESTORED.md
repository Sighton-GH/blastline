# Collision-index candidate reconstructed after the second rollback

Base: `5b0e084deea9051cf8b0b7637bb35f9fdfe0bad8`, whose restored runtime is the remotely preserved integration candidate. The prior local candidate `021f801`, comparison tool `9f0801e`, and interrupted browser result were lost from the execution host. They are not claimed to be present or measured here.

The production change omits only enemies with `damageEligible === false` from spatial bucket insertion. Both existing aim and collision queries already reject that exact condition. Hit geometry, visibility/exposure, warden eligibility and wave audits continue updating for every living uncharmed enemy. This permits the first eligible update to index and hit a body immediately, and removes stale eligibility after a viewport or overlay change.

Fresh regressions execute the actual production rebuild and collision functions through hidden, eligible, occluded and eligible-again states. An independent comparison checks 4,800 exact contact ID/time arrays and 4,800 aim results against the original unfiltered index across four viewport projections, mixed enemy types, movement, killed/charmed bodies, prior-hit exclusions and absent legacy eligibility fields.

Fresh command `node --test tests/combat-index-eligibility.test.mjs tests/runtime-projectiles.test.mjs tests/enemy-hit-geometry.test.mjs` passed 31/31 with no skipped tests on this reconstruction.

No performance benefit is claimed from code inspection or Node tests. Before/after frozen and native live browser measurements must be rerun after this source and its compact tooling checkpoint are backed up. All browser invocations must acquire `/workspace/scratch/d24462a695cd/browser-validation.lock`. The separate maximum-endpoint-radius versus broad-phase-bound concern remains an unverified hypothesis until reproduced; this patch does not alter collision shapes or bounds.
