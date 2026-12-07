# BLASTLINE recovery development log

## Intake

Read the complete owner recovery mandate, current README, gameplay specification,
September progression redesign, historical improvement plan, validation contract
and production-asset handoff. Checked actual approved boss-reference image pixels.
The August specification conflicts with later owner-approved progression; later
decisions take precedence. Preserve endless runs, boss every third wave, armory,
salvage/profile, records, and all meaningful current upgrades.

Three independent workstreams are reviewing combat, progression, and validator
correctness. Root integrates, reviews the player experience, and owns UI/rendering.
The prior repair candidate was merged locally for review; it is not pushed or
accepted as release-ready. The active integration branch is
`recovery/integration-2026-12-07`.

See `RECOVERY_REGISTER_2026-12-07.md` for reproduced defects and remaining gates.

## First integration and neighboring defect review

Integrated the prior candidate and independent progression fixes, with additional
runtime projectile tests. Gates now alter the plating that actually absorbs
damage, wider formations have a real cost, capped stats cannot consume points,
reserve acquisitions are finite, and the supply ledger cannot spend interest
twice. New boss visits reset paid picks. Technicals and transports receive their
intended rewards and difficulty density again reaches the income calculation.

Inspected genuine 320×568, 390×844 and 1365×768 captures. The smallest HUD placed
Pause offscreen; the armory's prices and information buttons were too small. The
responsive layout, touch targets, hidden-panel focus/inert state, keyboard modal
navigation and real plate display were repaired in `256956b`. Final responsive
browser validation remains required.

The combat review reproduced reverse rounds retaining capacity, inaccurate
hostile lane arrival, saturated volleys dropping soldiers, fixed-step alpha-zero
tracers collapsing to points, and weapon tips misaligned with sprite pixels.
Shared muzzle transforms, constant-velocity bounded aim, swept collision,
projectile lifetime bounds, fair deferred volleys, and real-size visible cores
are integrated. The dated combat report contains 18 actual browser fixtures and
genuine motion frames on its recorded source revision; it does not certify the
later integration revision. Precise muzzle follow-ups are `55b22c0`/`2494df5`.

Generated one original Ordnance icon, inspected it, retained its source master
and prompt, and produced a 192px alpha WebP runtime derivative. Damage and
Ordnance no longer reuse the same card art. See the asset-provenance document.

## Honest performance baseline and render repair

The old main stress path drew only one frame in three, shrank/skipped enemies,
hid the boss and disabled effects. All those shortcuts are removed. Webdriver no
longer silently disables sound. The validator records both raw rAF and actual
canvas draw starts, simulation advancement, exact source hashes and immutable
timestamped outputs. Headless draw starts are not physical display presentation
timestamps.

Main `f213a7b` measured stress draw p95 83.3ms, with 39.1% over50ms, despite a
misleading 33.4ms rAF p95. Full-fidelity `b31c82d` measured 100ms stress draw p95
and 77.36% over50ms. These are failures retained in the repository. Layer
diagnostics identified enemy/boss rendering as the largest cost. A transient
integration defect in `d533c0e` referenced a deleted audio constant and blocked
Deploy; failure evidence is retained and `b31c82d` plus the audio regression
fix it. No failed run was relabeled as successful.

`43f61de` replaces expensive screen-composited ellipses with pre-baked alpha
silhouette masks, confines boss phase/hit lighting to its armor, aligns glows to
measured barrels, and depth-sorts enemies and boss together. This also fixes
distant reinforcements drawing over nearer survivors. The independently
measured fence batch retained all posts/pickets/lamps and reduced that isolated
4x-CPU layer median from11.51ms to4.20ms; the full scene still failed the release
gate. It is integrated as `e44398d`. Combined measurements are pending.

Dense kill/explosion cues and total audio voices are now bounded on the ordinary
audio path. Completed sound nodes disconnect explicitly; mute prevents both
new sounds and output. The regression executes under `navigator.webdriver=true`
so automation receives the same path as a player's Deploy.

## Open findings and repository publication

Further review found late Squad purchases adding no DPS after the visible cap,
wide edge formations collapsing columns, and fractional fire cadence being
discarded each shot. The combat/progression reviewers are repairing these before
the full balance matrix. Current balance pilots are diagnostic, superseded and
not acceptance evidence.

All nine historical branches have been content-audited. Six are main ancestors;
three apparent divergences exactly match squash patches already in main. Their
rejected historical camera/tower implementations will not be restored. Local
archive tags exist. Git CLI publication failed because this executor has no
GitHub HTTPS credentials; no remote tag was created and no branch was deleted.
The connected GitHub API remains available for publication. Final main update,
archive verification, deletion and deployed-source verification are outstanding.

## Integrated browser audit and second failure-driven iteration

The `7dfe1ed` integration passed219 actual browser functional checks, covering all
11 required viewport sizes, rotation, touch, native menus, purchases, recovery
and20 forced boss-transition cycles. Those cycles are transition regression
evidence, not20 naturally played boss fights. A separate22-check combat report
verified52/56/60/64 volleys over10s at rate5.2/5.6/6/6.4, real massive-shell troop
loss, finite ricochets, complete saturated volleys and visible tracer cores.
Exact reports and genuine frames are retained in their dated source folders.

The `7f862a9` capture pass confirmed the boss HUD now leaves the head and weapons
visible, and the compact controls/armory/game-over layouts are legible. Pixel
review also found misleading fixture names: the old “reward” is a paid armory,
“shop” is pause, and landscape “dense” keeps most enemies near the HUD-covered
horizon. Those captures are retained, but are not proof of those claimed states.
The fixtures are being corrected before the final visual audit.

Three35s native-input smokes exercise real rAF gameplay with keyboard, mouse and
touch and retain genuine timestamped silent videos. They passed their technical
checks but are intentionally censored smoke tests, not full natural runs. The
actual-runtime balance trial completed34 of60 planned runs before a browser
crash; completed runs had no game JavaScript errors or invalid state, but
Veteran results were too long (many695–900+s). Both the failure and censored
observations remain. A follow-up harness records per-run memory and can release
isolated CPU windows; a production growth prototype is not yet integrated.

The next reproduced gameplay issue is ordinary enemy body collision: a visible
upper-torso crossing deals no damage at either reference viewport on`8f343b3`.
This is being repaired before accepting balance data. Additional source review
identified vehicle/converted-ally muzzle mismatch and a possible fire-rate
plateau when an extreme volley saturates the visual projectile budget.

`8f343b3` indexes collisions across12×16 actual-position cells and reuses contact
records; `ad7432e` caches bounded combat text and removes sharp outline spikes.
Neither implies a performance pass. A new immutable tracing harness separates
timing from profiling and retains raw trace/CPU data. The first exact`ad7432e`
trace still measured99.9ms stress draw p95 and71.90% over50ms. Significant canvas
finalization cost, beyond game JavaScript, is the next optimization target.

Historical balance-test names now identify themselves as aggregate/proposal
proxies; no assertion or threshold was relaxed. Their passing results cannot
stand in for actual production-run duration. Historical August acceptance
claims are explicitly marked superseded by the December recovery findings.
