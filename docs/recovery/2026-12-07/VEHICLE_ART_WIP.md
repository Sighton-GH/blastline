# Vehicle art candidate — source checkpoint

This is an isolated art candidate, not visual or release acceptance. Both
original masters were generated with the built-in image-generation tool after
inspecting the actual red infantry sprites and a real dense-game capture.
Exact prompts, unmodified masters and derivative metadata live under
`assets/source/blastline/recovery-2026-12-07/vehicles/`.

The technical and transport use centered front views with visible roofs,
scarlet armor and upper-left lighting. The selected runtime WebPs retain alpha
and are 62,432 and 56,884 bytes. The exact production WebPs, prompts and
provenance were subsequently backed up on `recovery/vehicle-art-2026-12-07` at
`8d08812832338ec9c7ae1a7c3ada642eda12ff40`. No gameplay evidence was uploaded.

The renderer fits the measured alpha bounds with uniform scale. Existing solid
roof depth, collider footprint, projectile origins, weapon conversion and
simulation behavior are preserved. Tires keep the former small ground/side
allowance. Separate roof-mounted barrels terminate at the existing shared
muzzle anchors; a raised collar and barrel shadow establish separation above
the cab. Status masks and dark wreck art are cached during asset loading. Smoke,
flame thresholds and death fade use the existing timings. Health bars now sit
above the actual vehicle roof. Failed art loads retain the procedural renderer.

Before integration, required fresh evidence includes real portrait/landscape
pixels, near-edge hits/misses, muzzle flashes and trajectory origins, converted
weapon direction, approach/death motion, and an isolated added-cost check.
No natural-play, frame-pacing, or overall-art pass is claimed by this checkpoint.

## Third host rollback

The restored source applies the same eight anchored changes to the current
`0ec66f4d68e04e055b7d8edbf8572c6ada61fef0` baseline, preserving its read-only
clock observation and target-position fields. Applying those changes to the
retained historical baseline independently reproduces the original vehicle
game source blob `5279fab68a44f6e413f8c08b4217b40c51b274c4` exactly. This source
identity check does not replace a fresh test run on the combined baseline.

The unrun browser harness was reconstructed from its written tool input;
template expressions were rewritten as string concatenation during cloud
preservation. Its frame probe is now installed before navigation. No vehicle
browser result existed before the outage, and none is claimed here. Original
master PNG bytes remain in the agent's preserved image-generation results;
their local restoration and repository attachment are still pending.
