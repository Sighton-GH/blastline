# BLASTLINE recovery register — December 7, 2026

Acceptance contract: `CODEX_BLASTLINE_RECOVERY_MANDATE.md`. Intake main:
`f213a7b865536c5a87d68ae894424de8d2d071de`. Prior candidate:
`efb7d9f127c6899f9b6201567e7dfead709d8c97`.

This is an active engineering register, **not a completed release certificate**.
Evidence, tests, and exact revisions are added as work is verified. Historical
August/September validation results are not evidence for this candidate.

## Current evidence availability after executor rollbacks

Two executor replacements restored an older filesystem snapshot. The durable source checkpoint and exact missing-work inventory are documented in `recovery/2026-12-07/SECOND_EXECUTOR_ROLLBACK.md`. Historical entries below retain their original observations, but raw artifacts from missing revisions (including numeric3bd2055, later boss/road/descendant captures and native-clock evidence) must be regenerated before final acceptance. No historical scoped pass certifies the current candidate.

Fresh reconstruction now includes deferred feedback formatting, splitter corpse separation, collision-index eligibility filtering, conservative swept-body bounds and reserved hostile capacity for accepted warnings. The combined source at32ffb90 passes212/212 unit tests with no skips. Browser replay and performance are still pending for this exact source.

## Defects and acceptance evidence

| ID | Severity | Reproduction / expected and actual | Root cause / affected system | Repair and regression evidence | Status |
|---|---|---|---|---|---|
| R001 | P1 | Send a ricochet toward a target below it; kill the target first. Round must expire but continues below the screen and occupies capacity. | Player projectile cleanup has no upper depth or lifetime bound. | Combat workstream; exercise reverse trajectories and bounded lifetime. | Fixed in `099620a`; runtime/unit and dated combat browser evidence; final integration replay pending |
| R002 | P1 | Boss warns an outer lane and fires from a side muzzle. Round should cross the warned lane but arrives near center. | Horizontal velocity assumes a constant flight duration unrelated to source depth/speed. | Solve actual intercept and test warning, motion and damage together. | Fixed in `099620a`/`55b22c0`; actual warned-lane damage and motion fixtures; final replay pending |
| R003 | P1 | Choose Fortify/Overclock. Advertised plating benefit/cost should affect defense. | Gates modify legacy `armor`; damage uses `plates`. | Progression repair plus direct state/damage tests. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R004 | P1 | Choose Glass Cannon from the initial formation. Width cost should be real. | Negative formation value is clamped back to zero. | Legal wider formation range and eligible gate costs. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R005 | P1 | Exhaust the previous armory's picks, defeat next boss, choose free reward. New shop should allow fresh picks. | Boss reward entry does not reset `armoryPicks`. | Reset at genuine new visit; preserve pause-shop limits. | Implemented `256956b`; regression passes; final browser/visual confirmation pending |
| R006 | P1 | Purchase at supported stat limit. Points must not buy a no-op. | Tier-only cap checking disagrees with runtime stat caps. | Effective-change eligibility and numeric edge cases. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R007 | P1 | Spend logistics interest normally then try breaking item cap. Spent funds must not remain eligible. | Interest ledger exceeds remaining bank. | Clamp ledger on every transaction. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R008 | P1 | Run old stress validator. It reports rAF cadence although only every third frame is drawn. | Test-specific render skipping, tiny enemies, hidden boss and skipped sprites; no raw presented cadence. | Remove shortcuts; retain all original performance thresholds; record actual draws/raw intervals. | Shortcuts removed `256956b`/`d533c0e`; honest measurements still fail; optimization in progress |
| R009 | P2 | Read starting defense in HUD/pause. Display should match actual defense. | HUD renders legacy armor=0 while live plates=2. | Display current/max plating consistently. | Implemented `256956b`; regression passes; final browser/visual confirmation pending |
| R010 | P2 | Inspect hostile massive shot. Opaque visual body must agree with damaging radius. | Explicit oversizing and long opaque effect are unrelated to collision footprint. | Shared projectile size/role and real motion sequence. | Implemented `099620a`/`bd57ae7`; true-core/motion tests pass; final visual replay pending |
| R011 | P1 | Clean `npm ci`, then `npm run validate`. Browser dependency must be reproducible. | Playwright imported but absent from manifest/lock. | Pin dependency; install browser; run from clean install. | Fixed `4532541`; pinned Playwright, Chromium/Firefox/WebKit launched; full final gates pending |

| R012 | P1 | At exact 60Hz render alpha=0, fresh tracers collapse to points. Expected visible travel trails through all interpolation phases. | Tail chosen from the same interpolated fixed-step segment as the head. | `bd57ae7`: finite age-limited velocity trail; render regression and browser interpolation fixture in `2494df5`. | Fixed; final integrated visual replay pending |
| R013 | P1 | New distant reinforcements paint over nearer survivors; boss always paints last. | Rendering uses spawn-array order. | `43f61de`: shared interpolated depth order, stable ties, no simulation-array reorder; two regression cases. | Implemented; pixel review pending |
| R014 | P2 | Boss/status hit flashes create large bright ellipses across neighboring units. | Screen compositing against the whole live canvas; effect shape independent of sprite. | `43f61de`: pre-baked sprite-alpha masks and phase art; measured barrels drive glow. | Implemented; before/after profile and pixel review pending |
| R015 | P1 | Buy Squad after the individual rendering cap. Troop count rises but total firing power does not. | No representation weight for offscreen bodies; veteran classification overcounts when compressed. | `c2a415b`/`7dfe1ed`: exact ordinary/veteran representation and per-body shield/armor limits. | Unit/runtime verified; natural balance recalibration in progress |
| R016 | P1 | Steer a large wide formation to the road edge. Distinct columns collapse onto one clamped X. | Independent per-slot clamping instead of coherent whole-formation containment. | `7dfe1ed`: constrain the whole formation center, preserve distinct columns and accurate targeting. | Unit and actual portrait/landscape control fixtures pass; resized layouts inspected |
| R017 | P1 | Adjacent Fire Rate upgrades can emit the same number of volleys. | Countdown resets to a fresh interval, losing fractional remainder each tick. | `7dfe1ed`: preserve countdown remainder. | Browser counts at5.2/5.6/6/6.4 produce52/56/60/64 volleys over10s; separate capacity concern R025 remains |
| R018 | P0 | Native Deploy fails on intermediate `d533c0e` with `DISABLED` undefined. | Removing the webdriver mute shortcut left one stale ambient-start guard. | `b31c82d` removes stale reference; `43f61de` contains actual audio unlock regression under webdriver. Failed browser report retained. | Fixed; native Deploy replay required on final source |
| R019 | P1 | Dense simultaneous kills create unbounded noise nodes and overlapping volume. | Kill/explosion cues lacked aggregation; completed graph nodes not explicitly disconnected. | `fbad3a1`: 32 total SFX voices, clustered cues, onended disconnect; 500-event regression and mute audit. | Unit verified; real browser audio/soak pending |
| R020 | P1 | 320px HUD places Pause offscreen and upgrade information buttons are undersized. | Desktop dimensions/positioning survive compact layout; icon-only small hit targets. | `256956b`: bounded compact grid, 44px controls, readable cards, modal focus/keyboard repair. Genuine intake screenshots retained. | Implemented; all-size responsive replay pending |
| R021 | P1 | Rifle core traverses a grunt's visible upper torso with no damage in portrait and landscape. | Ordinary collision tests cover the ground footpoint rather than the drawn body. | `5ec8fa7`: cached projected body hulls, exact swept ordering, retained shields/caps/frost. Actual body/vehicle hits in the 26-check `3237d9d` browser report. | Fixed in scoped runtime/unit/browser cases; final integrated replay pending |
| R022 | P1 | Corrected full-squad DPS produces very long ordinary runs. | Previous balance relied on lost firepower; actual-runtime trial survives695–900+s and censored observations. | Gradual post-wave4 growth prototype, to be tested after body hits are corrected. | Failed34/60 diagnostic retained; browser crash investigation and complete matrix pending |
| R023 | P2 | Landscape boss HUD covers the boss head and combat badges intrude on actors. | Centered multi-row HUD overlaps the boss's projected body. | `7f862a9`: compact bar/hint over left ocean; responsive combat badges. | Genuine portrait/landscape screenshots inspected; final integrated replay pending |
| R024 | P2 | Capture labels imply a free boss reward and visible dense combat, but show paid armory and enemies near the hidden horizon. | Fixture setup does not match the claimed visual state. | `dcfa84a`: genuine separate pause/paid/free-reward states and the same 96 dense actors at engagement depth; all 32 capture checks pass on `bfeb188`. | Corrected fixtures; genuine dense/reward/entry/death pixels inspected; final all-state review pending |
| R025 | P1 | Adjacent paid Rate tiers 33.2 and 33.6 produce identical 238 volleys, 74,064 represented rounds and 76,809.354 damage over 10s on a legally purchased advanced fixture. | A single deferred volley blocks subsequent due volleys at the 1000-projectile capacity. | Exact `2a2e5d1` pressure report retains synthetic funding/boss-allowance scope. Independent review rejected the first packet prototype because later rounds were lost at target death/conversion and Shock/boss-income ordering diverged. | Corrected packet ordering integrated as `01ad58f`; independent five-case comparison passes. Exact `df211be` browser pressure proof shows adjacent 33.2/33.6 Rate tiers deliver 332/336 volleys and +1.2048% drained damage. Cohort changes `e245ab2`/`b11a2fa` preserve owed fire through training and losses. Timing/performance acceptance remains open. |
| R026 | P2 | Sprinter, reflector and swarmer look like the same grunt despite different behavior. | All share the same unmodified sprite frames. | Bake gold chevrons, silver mirror armor (including spent cracked state) and two violet capsules matching the actual two-child split. | Implemented; actual identity pixels and immutable-surface pixel parity inspected |
| R027 | P1 | Gun-truck shells and converted ally rounds use generic origins unrelated to their weapons. | Shared infantry offset applied to vehicle; ally shot starts near feet. | `e6f44ee`: measured per-frame barrel anchors and shared vehicle/converted-weapon geometry; return fire starts at actual impact. | All 26 combat browser cases pass on `3237d9d`, including 16 hostile frame origins and both converted vehicles per viewport; final replay pending |
| R028 | P1 | Click Deploy while an artwork request is pending: the run starts, then boot resets it to home when artwork arrives. | Deploy is enabled before asynchronous initialization and `prepareCapture(null)` calls `returnHome`. | `6ea6a8b`: native disabled loading state and guarded handler until initialization finishes, clear partial-art notice, usable retry after initialization error. | Baseline reproduced and four actual Chromium startup/recovery cases pass; final browser-matrix replay pending |
| R029 | P2 | Portrait boss entrance banner overlaps the boss health/hint panel. | Fixed canvas banner Y ignores responsive DOM HUD height. | `61beea3`: measure the actual overlapping HUD once per banner/viewport; keep an 8px gap and offset compact landscape banner beside the HUD. | Genuine 390×844 and 568×320 captures on `12d2622` inspected with no overlap |
| R030 | P2 | Free reward displays stale points and an unbalanced final card; simultaneous point/casualty feedback overlaps. | Author `display` overrides hidden attribute; odd reward grid left-aligns; unbounded coincident text positions. | `3369150`/`61beea3`: reliable hidden behavior, centered odd reward, exact short-window feedback totals and nonoverlapping placement, readable boss entry/death payoff. | Exact reward/entry/death screenshots inspected; feedback total regressions pass; final motion review pending |
| R031 | P1 | One extra Rate purchase at 39.99999999999992 consumes 948,834 points for a negligible rounding remainder. | Floating-point accumulation disagrees with the 40-rate cap. | `03db93d`: normalize the supported cap and reject paid/free no-op upgrades, preserving real later slow-gate recovery. | Production-purchase regression and before/after evidence retained |


| R032 | P1 | Currency awards/offline/end-of-run rewards near the safe-integer rail must agree with actual credited balances. | Unbounded additions and nominal reward labels could disagree with capped saved values. | `30656d5`/`c08e081` exact award/startup accounting; `4bd234d` separates nominal earned salvage from actual credited bank capacity. | Actual runtime regressions and exact3bd2055 numeric browser replay pass; all three viewports accurately show a full bank with zero credit |
| R033 | P1 | Queue a volley, buy legal Veteranize, then drain it. Training must not erase already-owed ordinary shots; later casualties must not be restored by boats. | Snapshot representation was clipped against current visible slot weights and later total counts treated training as casualties. | `e245ab2`/`b11a2fa` record original ordinary/veteran and converted-ordinary shares, update at real roster events, retain original offensive stats and use current visible muzzles. | Unchanged independent 15-case probe and actual training/damage/boat regressions pass; root replay passes |
| R034 | P1 | A sideward bounce from an upper-body impact aims at the next enemy's feet and passes below its visible body. | Ricochet used target ground coordinates instead of cached body aim. | `9a26960`: launch once toward the actual body aim at unchanged scalar speed; 252 geometry cases and real before/after sequences at both reference viewports. | Before target remains 100HP; after reaches94HP, with no in-flight homing; scoped motion evidence inspected |
| R035 | P1 | Maximum-safe bank values overflow narrow HUD cells and push pause controls offscreen; final score clips even on desktop. | Compact formatting stops at billions; pause/result cells render full large counters. | `4bd234d`: compact units through quadrillions, exact accessible/hover values, exact armory transactions unchanged. Nine baseline failures are retained. | Unit coverage and20/20 exact3bd2055 browser checks pass at320/390/1365 widths; root inspected pause/HUD/Game Over pixels |
| R036 | P1 | Load record strings `Infinity` and `1e309`; home displays InfinityB/∞ and record comparisons become nonfinite. | Loose Number conversion without finite/integer bounds. | `4bd234d`: sanitize fields individually, preserve valid records, cap exact run count, retain once-only commits. | Actual loader/commit regressions and malformed-storage real browser replay pass on3bd2055; valid fields preserved |
| R037 | P1 | Three wall seconds at30/20/10Hz advance only2.65/2/1 game seconds; movement and firing slow together. | Two-step callback cap discards backlog and floating residuals. | `3bd2055` from independently reviewed `8706733`: six bounded fixed steps cover existing100ms allowance and preserve fractions. | Seven actual-runtime regressions pass across144/120/60/30/20/10Hz, irregular intervals, visibility/pause and bounded stall recovery; native browser proof pending |
| R038 | P1 | Early landscape enemy bodies overlap the visible HUD while receiving hits; portrait entry damage can begin at25% horizon opacity. | Global engagement depth accounts for feet, not body exposure; killViz world-Y criterion is not visibility evidence. | Partial immutable `1e207c0` observer records38 HUD-intersecting deaths alongside38 kills in the landscape sample. Final report interrupted by host disconnect; correlation and corrected rerun required. | Open; no body-visibility repair or final pass claimed |

## Baseline evidence

- Clean clone and fetch succeeded; no pre-existing local changes or root `AGENTS.md`.
- GitHub open issue and PR collections were empty at intake.
- `npm ci` succeeded; `npm test`: 67 passed, 0 failed, 0 skipped on intake main.
- Live production home, deployed run and pause screen inspected through connected
  Chrome at 1280×665. No console warnings/errors returned for those interactions.
  Exact served source revision is not yet verified; this is not local evidence.
- Independent combat, progression and validation reviewers are active. Every
  proposed defect still requires executable/browser evidence before closure.

## Remaining acceptance work

Complete current-source feature matrix, natural runs on every difficulty, projectile frame evidence,
current browser matrix, 20 boss cycles, runtime-consistent balance seeds,
60-second throttled stress, five-minute soak, independent visual review, source
revision and deployment verification, reviewed branch consolidation/archival.

The latest complete30-run tuning pilot at36f7cc8 remains a **failure**, not a release
certificate: Veteran Power lasts622.500s and the greedy elemental opening boss
lasts66.367s. The previous630.65s-median failed pilot remains historical evidence.
Formation cleanup and policy/aim coverage are being investigated before more tuning. The original ten policies and full 500-run matrix remain
required. Counter-aware purchase-order comparisons do not replace the weak
ordering witness or the original acceptance policies.

Rendering remains open. Immutable actor surfaces have exact pixel parity and
reduce repeated canvas snapshots, but the measured 4× stress p95 still fails.
The `12d2622` opaque/no-clear experiment changed zero fixture pixels but did not
improve cadence, so neither surface change was adopted. All raw trials remain.
The latest live draw probe measures the complete background draw rather than
an otherwise redundant clear, and observed one actual complete draw per rAF.

A source/art checkpoint is published on `recovery/comprehensive-2026-12-07` at
`73757d51a77514754f40957e36eca1765f681ddf`, matching local runtime/source through
`fb54dbc`. It is explicitly work in progress, with evidence transfer and later
repairs still to follow. Remote main remains at the intake revision; no final
release, archive tag or branch deletion is claimed.

Chromium CDN installation failed. Official Debian rootless Chromium headless-shell
installation succeeded, alongside Playwright Firefox and WebKit. These are real
headless browser engines; physical mobile hardware and display presentation have
not been tested. No failed gate is recorded as passed.

## Newly reproduced defects and current work

| ID | Severity | Reproduction and cause | Repair and evidence | Status |
| --- | --- | --- | --- | --- |
| R039 | P1 | A fully visible moving grunt straddles a grid boundary. Exact narrow phase reports contact while grid search returns no target, leaving HP10 rather than7. Broad phase used each endpoint's own radius; narrow phase uses the larger radius at both. | b5135bd encloses the exact narrow-phase swept hull. Four original viewport cases and five failing-before regressions are retained; all five pass after. Collision formula, visual radius and damage remain unchanged. | Fixed in production-function regressions; combined browser replay pending. |
| R040 | P1 | Marshal reflections fill150 hostile slots. Two accepted .95s warnings expire with zero actual shots. |1f4c608 reserves2 slots, checks actual reservations and retains an expired warning on unexpected admission failure. Six fresh regressions pass. Unwarned limit148 and changed shared VFX RNG consumption are disclosed; no false reflection flash is emitted on refusal. | Source fixed; native browser proof and balance replay pending. |
| R041 | P2 | Two swarmer children die between display callbacks and their original corpses overlap. |4b82e74 separates only their existing death presentation, freezes the dead animation frame and keeps original .24s lifetime. Four fresh production/render geometry regressions pass. Lost prior14-check matched browser report is historical, not current evidence. | Source restored; fresh matched motion required. |
| R042 | P2 |10,000 reward events format10,000 intermediate strings over100 rendered totals. |51b6bff retains exact numeric accumulation and formats once at visible draw. Fresh before10000/after100 regression and195-unit raw logs retained. | Work reduction verified; browser frame-pacing benefit unmeasured. |

The previous complete30-run control remains a failure. Full500 balance, natural full runs,20 boss cycles, current responsive/engine matrix, full stress/soak, visual quality floor, sound listening and final integration/deployment remain open. The last historical live dense profile was100ms p95 and99.0291% over50ms at4×, so performance remains FAILING. No thresholds are waived.

## Local continuation on the December 8 GitHub tip

The old local checkout referenced `Sighton-GH/webgame`; recovery resumed in an
isolated checkout of `Sighton-GH/blastline`. The remote starting revision
`7f48e090576733833feacee8a56bf7878c919c6a` already includes immutable contact
history sharing after `1f360403`. Main is still
`f213a7b865536c5a87d68ae894424de8d2d071de`. The served HTML and cache-busted game
module each matched their Git blob on that main revision.

| ID | Severity | Reproduction and cause | Repair and verification status |
| --- | --- | --- | --- |
| R043 | P1 | Kill a swarmer or transport with 219–220 allocated enemies. Corpse slots prevent admission and refused children vanish. Transport telemetry increments by four before admission. | `90db748` queues refused descendants in birth order, drains available slots after compaction, prevents an early wave clear, and counts actual transport admissions. Detailed Node suite passes 294 tests. Chromium fixture records full-cap waiting and four later real live children. Exact integrated replay required. |
| R044 | P2 | Kill a transport child before any live paint, or a swarmer child after the old arbitrary 120 ms cutoff while it has never been painted. The original stagger is restricted to swarmer children and has no distinct impact beat. | `90db748` uses actual live-paint telemetry for both parents and renders emergence, impact at the actual contact, and collapse during the existing corpse lifetime. Combat positions and live draw counts remain untouched. Motion fixtures cover both parent types and reference layouts. |
| R045 | P2 | Dense visual capture asks for 96 actors in one entrance pulse; the current entry-row bound yields 60. | `90db748` stages three real formation pulses inside the frozen capture. The existing visible-crowd assertions remain in force. |
| R046 | P1 | Accelerated progression jumps past due elite events, waits for actors it never deliberately clears, and stalls by wave 13 on the baseline. | `90db748` stages completed ordinary encounters explicitly. Production update still chooses boss/armory and actual DOM visits advance exactly once. Separate elite-event regressions verify retention and delivery. |
| R047 | P1 | Under a wedged renderer the rAF-based sample can await a callback indefinitely, keeping later stress scenarios from running. | An independent runner watchdog fails a missing sample. Synthetic and legally purchased pressure each receive a separate context. No interval filters or cadence gates change. |
| R048 | P2 | A continuously struck boss repeatedly layers a 36% white mask over all red armor. | The same alpha mask now peaks at 13% and fades cubically. The existing localized sparks still follow actual impacts. Before/after pixel and natural-motion review remain open. |

Local baseline evidence is under
`/tmp/blastline-active/docs/visual-audit/recovery-2026-12-07/baseline-7f48e09-2026-12-08T04-15-45-902Z-7f48e0905767-dirty/`.
The sparse checkout lacked tracked source artwork at snapshot time and is
diagnostic. Chromium 156 on the i7-6700 software-Canvas/SwiftShader host recorded
short normal mobile/desktop raw rendered p95 of 16.7/16.8 ms, eight-second
ordinary stress p95 of 116.6 ms with 100% over 50 ms, and synthetic maxima p95 of
383.2 ms with 100% over 50 ms. The 15-second soak recorded 3.78% post-GC heap
growth. The later legal case and comparison boards were interrupted when the
stalled browser was closed. None of these durations certifies full acceptance.

## December 8 continuation and incremental main fixes

| ID | Severity | Reproduction and cause | Repair and verification status |
| --- | --- | --- | --- |
| R049 | P1 | A due surge at the enemy cap announces a wave even though the formation cannot enter. A normal refill can also consume cooldown while a dead actor occupies the last slot. | `b518c86` retains the due surge and announces it only after admission. `faf1029` keeps normal refill due until it creates actors. Focused runtime cases pass and Chromium functional validation passed on the recovery branch. The independently reproduced refill fix is on main in `5b14714`. |
| R050 | P1 | Lower a boss into the next phase shortly before its attack. The phase change resets the delay and postpones the earned warning. A queued callback can also rewind the clock immediately after a resume. | `913ee77` applies both timing fixes on main. Failing-before unit checks pass and Chromium confirmed the phase-change warning in portrait and landscape. |
| R051 | P1 | When a maximum stress renderer stops responding, requesting throttle reset or context teardown can block the following legal-build fixture. | `b89c2a4` records completed cadence before throttle reset and gives each advanced fixture a separately stoppable process. This does not change workload or performance thresholds. |
| R052 | P1 | When browser policy blocks the `localStorage` property getter itself, profile startup throws before its storage error handler runs. | `1fffa89` on main resolves the getter inside the error handler. The failing-before Node case now passes, and Chromium plays in portrait and landscape with the getter throwing a security error. The production meta module matches the merged revision. |


## December 8 revalidation

The complete exact `b89c2a4` full-duration result failed performance with
116.7/683.3/216.7 ms p95 for ordinary, synthetic and legally purchased 4×
stress respectively. Each completed 60 seconds with 100% of frames above
50 ms. The five-minute heap increase was 3.46%. On `2b96d10` the corresponding
short diagnostics measured 116.7/383.3/200.0 ms. The shorter scope and differing
source prevent a full-duration comparison. Normal portrait and desktop p95
were 16.7 ms in the newer short run. The restored vehicle art and geometry
underwent isolated pixel, exact collision and native comparison tests first.

| ID | Severity | Reproduction and cause | Repair and verification status |
| --- | --- | --- | --- |
| R053 | P2 | Switch render scale under dense pressure. The bridge surface is rebuilt even though only the combat backing changed. | Preserve the existing static surface and invalidate only for genuine projection/backing changes. Paired Chromium test at DPR 1 and 2 observed no quality-only cache rebuild and one correct rebuild on rotation. The tested main fix is `7168944`. |
| R054 | P1 | A shot can pass through the visible vehicle bounds in visually empty alpha and still damage it. | Original WebPs and size-aligned contours restored. Isolated checks found 333 empty-alpha damaging samples with the box control, zero with the contour. Equivalent optimized contour matched 500,000 seeded sweeps and eliminated the first native contour timing regression. The combined Chromium replay passed 42 checks with zero browser or request errors. |
| R055 | P1 | Dense shock fire repeatedly draws a lightning stroke for each logical hit connecting the same enemy pair. This produces thousands of overlapping visuals on an advanced synthetic workload. | `8634ea8` refreshes one visual per pair. Focused Node tests preserve per-hit damage and ordering. Chromium verified identical damage and stun while reducing a repeated-impact fixture from ten identical connections to one visible connection. Short native timing improved, with the full dense-combat gate still open. |
| R056 | P2 | In the same projected depth band, the first round's palette is applied to every ordinary-family round. Coexisting Shock, Frost and Taming rounds look identical. | Group by actual round palette as well as depth and physical Ordnance class. Real Chromium Canvas traces reproduced three incorrect colors before and verified all five correct colors with unchanged core positions/radii after, in both reference layouts. |
| R057 | P2 | Convert enemies with Taming and watch them expire. The burnout set a zero death lifetime, so the same update returned all four actor records to the pool before a paint. | `ba56b8f` retains each real dead actor for 0.28 seconds. Portrait and landscape Chromium reproduced the omission, then passed all 22 mechanics checks, including exact expiry, no second reward, collapse lifetime, and pool release. |
| R058 | P2 | Hold `a`, press Shift, then release `A`. The two event cases update separate flags and steering continues. | Normalize letter case before updating a steering flag. Chromium verified the exact target stops changing after release in both layouts. |
| R059 | P2 | With one steering finger down, place a second finger elsewhere on the bridge. The second contact can steal steering or stop the original drag when it lifts. | Keep drag ownership by pointer ID through move, release, cancellation and lost capture. Chromium verified that the second finger leaves the target alone and the first finger can still steer after the second lifts. Both layouts passed in the 30-check replay at `ff05da6`. |
