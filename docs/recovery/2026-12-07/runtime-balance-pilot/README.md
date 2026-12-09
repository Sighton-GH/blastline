# Initial actual-runtime pilot — diagnostic, superseded

This directory preserves a three-run diagnostic on clean integration revision
`71200e93e85640c8c184c60fa38243dd2b341495`. It used Chromium 156.0.8078.114,
the game's actual fixed-step update, legal displayed armory choices, and movement
targets. It used no added troops, points, protection, lives, or skipped waves.
Rendering was frozen and game time was accelerated. These are policy simulations,
not natural gameplay, visual audits, frame measurements, or release acceptance.

The three Veteran policies ended at waves 16–18 after 606.783–729.25 combat
seconds. None encountered a browser error, nonfinite state, or censored finish.
Two results were substantially beyond the intended 5–10 minute run window. This
tiny sample cannot establish balance or difficulty ordering.

The pilot preceded the December repair that restores damage contribution from
soldiers beyond the visible formation cap, the cadence remainder repair, and
later projectile/collision improvements. Those changes invalidate its balance
conclusions for the new candidate. Keep these raw measurements as before-repair
evidence; use a later full, source-hashed matrix to assess acceptance.

`summary.json` is the original pilot output. Its `technicalPass` field means only
that the three diagnostic executions completed without their then-configured
runtime errors. It does not mean that the recovery contract passed. The current
harness additionally checks coverage, pooled-run reproducibility, matched-seed
random-order dominance, difficulty ordering, archetype survival, and the original
run-duration targets.
