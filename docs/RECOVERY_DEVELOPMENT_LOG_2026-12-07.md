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

## Body hits, weapon identity, feedback and startup recovery

Integrated projected enemy body hulls and frame-specific enemy/vehicle muzzles.
The `3237d9d` replay passes 26 real browser checks, including torso and vehicle
armor impacts, massive-shell troop loss, native controls and every ordinary
hostile animation frame plus both converted vehicles. These are scoped combat
fixtures, not full natural-play acceptance. Four source-sprite defects were
cleaned with original image edits: one stray neighbor fragment and three baked
muzzle flames. The masters, prompts, original frames and optimized runtime
derivatives are retained; actual pixel dimensions drive updated muzzle anchors.

Boss entry and defeat now have readable screen-space announcements; the defeated
boss stays visible during its existing reward delay, with an armor fall, ring
and debris. Consecutive combat feedback preserves exact totals while avoiding
overlap. A stale balance on free rewards was caused by CSS overriding `hidden`.
The free three-card layout now centers the final card. A genuine portrait entry
capture caught a further HUD/banner overlap; the final placement measures the
actual DOM HUD once per banner/viewport. The corrected portrait and compact
landscape pixels were inspected in the `12d2622` surface experiment.

Startup testing found another independent defect. On the baseline, a native
Deploy click during a delayed artwork request enters `playing`; completion of
boot then silently returns to `home`. `6ea6a8b` keeps Deploy disabled with a clear
loading status until preparation completes. Four Chromium startup cases pass:
the retained baseline reproduction, fixed early pointer/keyboard interaction,
an intentionally missing asset with honest fallback notice and usable Deploy,
and a one-time injected initialization failure followed by a genuine retry
reload and successful run. Screenshots and exact source manifests are retained.

## Performance decisions and continued rejection of incomplete candidates

Immutable image sources reduce repeated Canvas resource snapshots while keeping
all actors/effects and exact pixels. The stress threshold still fails. The
`12d2622` experiment tests alpha:false and removing the redundant surface clear:
all six pixel fixtures are identical, but the live 4× controls are 83.4ms p95,
opaque is 83.4ms, and opaque/no-clear is 150ms. No demonstrated improvement, so
production remains unchanged. Both controls and failed trials are retained.

The advanced Rate plateau is now reproduced, not hypothetical. A first bounded
packet prototype was independently rejected before integration: grouped
overkill loses later logical rounds, Taming drops residual rounds, Shock arcs
fail to retarget after a secondary dies, and the boss can pay hit income after
the killing logical event. Fixing cadence arithmetic alone is insufficient.
The projectile reviewer is correcting lifecycle/path ordering, and the balance
reviewer is retaining executable independent failure probes. No stationary-DPS
comparison will be used as proof of correct crowd behavior.

The first complete 30-run tuning pilot fails the intended duration range.
Original policy coverage and thresholds remain intact. Later growth values and
boss health are isolated until the projectile corrections and combined pilot
are accepted. Earlier incomplete/censored/crashed diagnostic reports remain
available with their limitations. A source/art checkpoint is published on the
explicitly unfinished recovery branch; remote main is unchanged.


## Ordered packets, live roster changes, UI boundaries and callback timing

The corrected packet resolver preserves each logical round's target lifecycle,
critical outcome, shield/cap interaction, Shock retarget, Taming conversion,
reflection, Pierce/ricochet route and boss income. The unchanged independent
five-case probe passes. Real pressure fixtures on `df211be` distinguish Rate
33.2 from33.6:332 versus336 due/delivered volleys and +1.2048% fully drained
damage, with physical capacity bounded at1000. This proves that scoped upgrade
effect, not original-time equivalence under overload. The same legal boss duel
still fails4× pacing at83.2ms p95 and70.3% over50ms.

Review then found representation changes and legal Veteranize erased queued
body strength. The first roster fix was rejected by six unchanged training
cases. Explicit cohort shares now preserve old firing capacity through a
converted pair, reduce actual casualties, and never let later boats restore
retired work. The unchanged15-case independent comparison and real event-hook
regressions pass. Sideward ricochets now aim at the visible body rather than
the feet; genuine before/after browser frames show100HP unchanged before and
94HP after at both reference layouts, with unchanged straight-flight speed.

The exact `01ad58f` Chromium functional/responsive replay passes219 checks with
zero console/request errors. The exact `911f618` timed-mechanics browser pass
checks16 systems/layout combinations, with22 genuine captures. Neither is
natural-play or performance certification. Root `d666e55` subsequently passes
163 unit tests and both independent packet/roster probes without failures.

A fresh numeric-boundary browser audit on `0a6236d` reproduces nine failures:
HUD overflow, offscreen narrow pause controls, clipped final scores and
nonfinite malformed records. `4bd234d` repairs presentation and sanitation,
retains exact transaction values, and distinguishes nominal earned salvage
from actual bank credit. Seventeen focused regressions pass. The exact3bd2055 real Chromium replay
passes20/20 checks with no browser errors across320/390/1365 widths. Root
inspected genuine compact pause,HUD and full-bank Game Over pixels; controls
and values fit. Exact transaction balances and accessible full values remain.

Actual production-loop extraction reproduces a further defect: a three-second
10Hz callback sequence advances only one game second. The two-step cap also
loses time at30Hz through numerical residuals. `3bd2055` integrates a reviewed
six-step/100ms catch-up limit with retained fractions. Seven actual-runtime
cases confirm equal movement, steering, cadence and time across six callback
rates, bounded long-stall catch-up and real visibility/pause/resume behavior.
Native proof and callback-dependent hit-stop integration remain open.

The complete30-run isolated tuning pilot at `36f7cc8` reaches real Game Over in
every run, with no invalid state/errors/censoring and deterministic replay.
It still fails: Veteran Power lasts622.500s, and the original greedy elemental
opening boss lasts66.367s. Nonweak median durations are Recruit644.433s,
Veteran546.083s, Elite534.383s. Original policies/thresholds remain unchanged.
Long formation tails may explain prolonged cleanup; actual residual tracing is
required before changing staging. The full500-run matrix has not started.

A strict independent visual review of genuine earlier `bfeb188` captures scores
roughly3.2/5 across static categories, below acceptance. Early enemy visibility,
flat battlefield material/lighting, long empty composition and readable real
gates require more work. The previous abbreviated gate capture was artificial;
production library labels include units. No animation rating is fabricated.

The execution host temporarily disconnected and went offline. All completed root
changes remained committed; the complete pilot raw data was saved before the
outage, but its analysis commit and a visibility observer were interrupted.
After restoration, root verified the clean checkout and completed163-test log,
then resumed from the saved state. Interrupted observations remain incomplete.


## Second rollback reconstruction and immediate source checkpoints

A second host replacement erased later local commits and fresh browser artifacts, restoring the same old d666e55 filesystem. Remote6c505 survived. `SECOND_EXECUTOR_ROLLBACK.md` records the exact historical results and missing artifacts; no screenshots or raw measurements were fabricated to replace them. Subsequent source/test batches are now backed up immediately before long browser runs.

Reconstructed deferred feedback formatting reproduced10,000→100 format calls while checking every credited/displayed total. Splitter corpse presentation and immediate collision-index eligibility regressions were restored. Independent review then found a new grid/narrow-phase envelope mismatch: four exact visible-body contacts were lost across a depth-cell boundary. The correction encloses maximum endpoint radii at both centres and preserves narrow-phase/damage behavior.

Marshal reflection saturation also erased accepted warnings. The repair reserves two physical slots for the existing two-lane warning rule and retries an unexpected admission failure without discarding a displayed warning. Its limit148 for unwarned shots and changed VFX RNG consumption are explicitly documented; no seeded-outcome parity is claimed. Native browser replay and new balance controls follow.

Combined32ffb90:212/212 unit tests, zero failures/skips. Isolated contact-lighting work is separately checkpointed and unaccepted pending actual pixels and measured cost. Full release gates remain open; main is stillf213a7b. Evidence-image publication remains paused for the asynchronous explicit authorization request after an automatic review rejection.

## Local continuation on the December 8 GitHub tip

Verified draft PR #9 and official refs, and preserved the older local checkout.
The recovery tip had one new commit after the supplied checkpoint. It already
contained the contact-history source. Installed the exact npm lockfile and
Playwright browser builds. Started local previews on ports 4173 and 4174.
Preserved raw short-run Chromium diagnostics and confirmed the two sampled
production files match main. Dense combat remains a failing release gate.

Commit `90db748` reached the draft branch. The fresh detailed Node run passed
294 tests with zero failures or skips. It fixes capped descendant delivery,
adds real newborn death presentation, and repairs two stale validation setups.
Three independent workstreams are checking history sharing, vehicle geometry
and veteran barrel art. The current release is unmerged and has no new
production deployment.

## Resumed after the December 7 session ran out of credits

The saved detached worktree contained the surge and refill scheduling
patches through `d707bb5`. The fuller continuation adds truthful retries when
dead actors still occupy every slot, an amber boss-hit mask with the same
cubic fade, and the main timing repairs. The recovery runtime at `d047e2e`
passed all 219 Chromium functional checks, including 60 accelerated waves
and 20 boss encounters. Its successor `0a72995` had identical runtime bytes
and passed all 305 Node tests. Draft PR #9 now includes these changes.

Main received two independently verified batches. `5b14714` retries a
normal formation immediately after capacity opens. `913ee77` preserves due
boss attacks across a phase change and keeps the frame clock monotonic after
resume. Both passed portrait and landscape Chromium gameplay checks. The
served production game module matched `913ee77` byte for byte on December 8.

The boss-impact replay passed all 78 checks on `ef41edc`. The same single
projectile reduced boss health in both variants, and base armor pixels, hit
timing and fade matched across 320, 390 and 1365 pixel viewports. The actual
mask changed from white to warm amber. Raw captures and recordings are
stored locally in the isolated boss worktree.

The short recovery baseline still failed dense performance. Chromium's
rendered p95 was 116.7 ms at 4× CPU throttling, with 100% of intervals above
50 ms. On the same run, both normal viewports reported 16.7 ms raw p95.
The alternate water clip cache produced identical frozen pixels at DPR 1
and 2 but no repeatable cadence improvement, so it was left out. An isolated
retry of synthetic combined maxima measured 333.2 ms rendered p95. The
advanced stress observer now saves completed measurements before teardown
and isolates each advanced workload in its own browser process so one
stalled renderer cannot consume the next result.

The isolated vehicle and veteran artwork, performance of legally purchased
builds, natural play, the balance matrix and final release gate still need
combined evidence. The older webgame checkout and its existing local
deletion were preserved.

### Full Chromium validation and storage fallback

On exact revision `b89c2a4`, the full Chromium run completed all 738
checks, with no console, request or HTTP errors. The 12 failing assertions
were frame-time gates in the three 60-second throttled workloads. Rendered
p95 was 116.7 ms in standard dense combat, 216.7 ms in the legally purchased
advanced build, and 683.3 ms in the synthetic combined maxima. Each had
100% of measured rendered intervals over 50 ms. Every measured rAF produced
one scene draw. The five-minute soak passed, with 3.46% post-GC heap growth,
16.8 ms raw rendered p95 and no intervals above 50 ms. All observed entity
budgets passed. The full matrix therefore remains below the release gate.

Main advanced to `1fffa89` after a storage getter that throws a security
error was reproduced as a startup crash. The repair evaluates the getter
inside the existing session-only fallback. All 71 main Node checks passed.
Actual Chromium deployment, live enemy movement, steering, and pause and
resume passed at 390×844 and 1365×768 with storage blocked. The live
production meta module now matches that main commit byte for byte.

Removed the three obsolete perspective branch refs after verifying their
exact archive refs. Removed four old `oc/*` refs already contained in main
and the temporary remote resumption ref already contained in draft PR #9.

## Continued integrated runtime

The full-duration Chromium predecessor finished after the credit interruption.
Preserved all three failing 4× timing series and the complete five-minute heap
measurement. Restored optimized original vehicles with the independently
reviewed contour solver, retained projectile fan and projection work reuse,
and verified bridge cache recovery after a real rotation. An exact Chromium
short replay completed with no technical browser errors. Full-duration
throttled performance, final balance and natural gameplay remain open.

The combined vehicle capture at `ac1d098` passed 42 Chromium assertions and
retained 98 genuine screenshots, with no technical errors. A separate paired
Chromium replay reproduced three mislabeled simultaneous ammunition colors
and verified all five corrected colors at 390×844 and 1365×768. The same
sessions supplied a stale pre-resume callback to the real game loop. Its
baseline timestamp, ambient time and simulation time stayed monotonic. The
older exact hybrid observer still requires its original cohort evidence.

### Bridge cache and heavy shock rendering

Main commit `7168944` preserves the static bridge when adaptive resolution
only changes the combat layer. The ground projection still rebuilds on
viewport changes. Separate browser checks verified both outcomes at 390×844
and 1365×768. On the recovery runtime, tests also verified DPR 1 and 2 with
the expected live water mask after rotation. Main passed 73 Node checks.

The recovery branch now refreshes one visible lightning connection for each
enemy pair while every actual shock hit still applies its own damage and
stun. The actual Chromium impact fixture produced 10 simultaneous drawing
records for one pair before the change and one after. Both viewports
reported the same health, stun timing and remaining projectiles. The scoped
fixed-state screenshot still shows the connection. In a short four-trial
synthetic comparison, the two control samples measured 366.6 and 383.4 ms
rendered p95, and the two candidate samples measured 300.0 and 316.7 ms.
Both controls stalled during post-sample observation. The recorded
timelines preceded those stalls. The candidate still misses the release
threshold.

The 22 mechanic fixtures passed, including saturated descendant admission
and newborn death presentation. The 26 focused browser projectile checks
also passed, including ordinary and large rounds, near misses, actual
damage, warning alignment, reverse ricochet and queued fire. These browser
results were collected on `5a1da01` before the isolated shock change.

The combined vehicle and shock revision `b023b32` passed all 219 Chromium
functional checks and 328 Node cases. Two source-master identification
checks are skipped because the original vehicle PNG masters are still
missing. The optimized runtime WebPs passed the asset checks. The public
game module matched main `7168944`. The latest short cadence checks on the
pre-vehicle shock integration `5df6085` still missed the dense frame-time
gates. The normal mobile and desktop samples measured 16.7 ms rendered p95.
Absolute stress timing from overlapping continuation work on this host
should be treated as diagnostic evidence.

The Taming fixture reproduced an instant disappearance of all four converted
allies after exactly eight combat seconds. At `ba56b8f` they still stop
fighting at expiry and never award a second kill. Their real actor records
run through a 0.28-second collapse before returning to the pool. Chromium
passed 22/22 mechanics cases with no browser errors. A portrait sequence from
the genuine canvas showed the actor fade and removal.

The original keyboard path used case-sensitive state for A/D, allowing a
Shift change to leave steering held after release. The drag path also used a
single active flag for all touches. Chromium reproduced both defects. The
fix normalizes letter keys and pins active dragging to a pointer ID. The
`ff05da6` Chromium replay passed all 30 cases in portrait and landscape,
including continued movement of the original finger after a second contact.

Chromium passed all 219 functional cases at `c457354`. A measured squad
renderer improvement at `89b2cdc` reuses the weighted role distribution
for each full draw. Exact frozen canvas pixels matched in six comparisons
covering both layouts, a fresh squad, a real legal build with 60 visible
sprites, and a changed mix of purchased roles. In a shared-load Node
diagnostic the isolated role selection took 60–62 ms with reuse and
444–493 ms in the controls for 720,000 lookups. Those are microbenchmark
times. The following `e285a68` change caches projected spacing for the
current roster and viewport. Formation tests verify the exact original
offsets and steering limits through changing compact strength.

### Single-session restart and live steering repair

The continuation took over from the stopped executor at `b55ceb9`. The 500-run
balance cohort and the separate real-rate cohort were interrupted on their
original pinned revisions. Their partial evidence remains available locally
and carries no acceptance verdict. The exact full-duration `b55ceb9` validator
was retained as the sole running performance measurement.

Main `57b2d54` fixes steering that could remain stuck after a Shift-modified
release, and prevents additional touches from stealing or ending an existing
drag. It also clears input when leaving combat or losing focus. Both new
regressions failed against the prior main revision. After the fix, all 75
Node checks passed and genuine Chromium keyboard and two-finger input passed
at 390×844 and 1365×768. The draft retains its previously verified steering
implementation and adds the same coverage.
