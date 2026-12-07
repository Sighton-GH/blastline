# Projectile recovery — December 7, 2026

Scope: independent review of `audit/stability-2026-12-07`, followed by runtime projectile repair and regression evidence. The earlier candidate was integrated locally at `3caf6fe`; the first projectile repair commit is `b02c556`. This record is not a complete release-acceptance claim.

## Defects and decisions

| ID | Severity | Reproduction and root cause | Repair and regression evidence |
| --- | --- | --- | --- |
| PRJ-01 | P1 | A near-vertical reverse ricochet loses its intended target, travels beyond the squad and remains in the projectile pool forever. The previous keep predicate had no upper depth or age bound. | Shared finite bounds and five-second lifetime, with complete initialization on pooled reuse. Unit test advances a missed downward shot beyond the field; both browser viewports confirm the live runtime releases it. |
| PRJ-02 | P1 | A centred boss at depth `.725` warns the left lane, but the old constant `.45` convergence divisor makes its shot cross near `x=-.268` instead of `-.58`. Speed and muzzle depth changed the error. | Scalar-speed straight trajectory solved from the actual muzzle to the warned lane at the common squad interception plane. Unit matrix covers 324 source/target/speed combinations; real browser assertions inspect the emitted hazard and its projected crossing. |
| PRJ-03 | P1 | Hostile collision was repeatedly eligible from depth `.855` through `1.04`, allowing late hits after a missile had already passed the line. Fast shots and moving players were tested at frame endpoints only. | One swept crossing against the interpolated player position at `.885`. Near misses remain misses; each shot resolves once. A real large-shell fixture reduces an unarmoured squad from 14 to 12, matching its two-damage definition. |
| PRJ-04 | P1 | The prior candidate refuses an entire legal 960-round volley whenever fewer than 960 pool slots are free. A few unrelated rounds can prevent every squad member from firing. | One bounded deferred volley, complete per-soldier fans and veteran barrel pairs, persistent cursor, rotating first shooter and no queued backlog. Runtime-function test accounts for all 960 rounds exactly once. Browser fixture emits two complete 960-round volleys while never exceeding 1,000 active rounds. |
| PRJ-05 | P1 | Player bullets start at the squad's ground position and boss missiles at the feet, while weapon effects are elevated on the sprites. Historical boss glow coordinates were also wrong for the actual approved asset. | `squadMuzzle`, `bossPose` and `bossMuzzle` inverse-project inspected sprite weapon tips. Player frame selection is shared with the renderer. Projection round-trips are tested at five viewport sizes. Actual sprite dimensions and anchors are recorded in `SQUAD_MUZZLE_ANCHORS` and `BOSS_MUZZLE_ANCHORS`. |
| PRJ-06 | P1 | A shot can overlap the visible boss body above its feet without ever crossing the old zero-thickness feet plane. | A swept ellipse follows the visible boss hull and its movement. Both forward and reverse shots can hit. The screen intersection is converted back to simulation time before ordering it against enemy contacts. Browser fixtures start above the feet and demonstrate a real ten-point HP loss. |
| PRJ-07 | P1 | Heavy Ordnance shares a tiny ordinary round's collision footprint and has no explicit projectile identity despite promising stronger kinetic shots. | Ordnance remains the existing stronger/slower kinetic sidegrade; it gains an explicit `.010` world-radius core versus `.004` for rifles. Both core radii participate in collision. No explosive splash mechanic was invented. Tests prove a grazing Ordnance hit, a rifle miss at that same location, and a miss outside the wider core. |
| PRJ-08 | P2 | Visible projectile paths continually re-aim and bend after launch, contrary to the straight-fire expectation; collision ordering did not represent the visible boss body. | Target assistance is fixed at launch. Ordinary acquisition remains within the narrow corridor; the boss uses a deliberate broad forward acquisition cone. Velocity stays constant until an explicit ricochet. |
| PRJ-09 | P2 | Two bright escort missiles accompany each hazard but deliberately have zero damage and zero radius, visually implying additional gameplay threats. | Replaced with short fading muzzle sparks. The main hazard remains a real damaging projectile with its intended damage and collision radius. Browser assertions require a single meaningful hazard rather than harmless missile lookalikes. |
| PRJ-10 | P1 | Telegraph admission counts only warnings, so a third lane can become warned while earlier missiles are still approaching in the other two lanes. | In-flight lane and hazard missiles also occupy their threatened lanes until their line crossing resolves. Runtime regression proves the third warning is rejected while both prior lanes remain threatened. |
| PRJ-11 | P1 | The 60-sprite display limit discards the firepower of larger logical squads and can classify every visible body as a veteran. Resetting the shot timer also quantizes adjacent Rate upgrades to the same fixed-step cadence. | Shared proportional ordinary/veteran body representation preserves aggregate power and applies armour caps per represented body. The shot timer carries its remainder. Integrated Chromium fixtures deliver 52, 56, 60 and 64 volleys over ten simulated seconds at rates 5.2, 5.6, 6.0 and 6.4. |
| PRJ-12 | P2 | Per-column edge clamps collapse several squad columns onto the same position. A packed mobile formation can also stop short of the target of an aimed lane-centre attack. | One constrained group centre and uniformly compressed spacing preserve distinct columns and the actual player collider. Aimed warnings lock the current group centre; fixed lane patterns retain their lane targets. Runtime tests cover 320×568, 390×844, 1365×768 and 844×390, including outside gate reachability. |
| PRJ-13 | P1 | Ordinary enemies retain a tiny feet circle after their visible sprites extend far above it. A rifle core born inside a grunt's torso travels through its body without damage. | Chromium reproduced 100→100 HP at both viewports on `8f343b3`. Cached body ellipses follow the approved grunt/special/heavy silhouettes; vehicle hulls use rectangles. Their full swept bounds enter the grid, and each round is projected once for body and boss checks. All contacts retain one deterministic simulation-time order. Impact sparks, shield effects and reflected rounds start at the actual contact. The browser fixture now requires torso and vehicle hits plus a genuine miss outside the complete body bounds. |
| PRJ-14 | P1 | Every non-boss warning used the same generic launch offset, despite the gun truck's real barrel ending in front of its hull. Its renderer drew two muzzle glows. Charmed allies fired from their feet and diagonal shots changed scalar speed. | Shared `enemyMuzzle` follows each actual source frame and bob, including the four cleaned recovery frames. Hostile shots, allied shots and the one visible flash use that transform. Converted technicals reverse their visible barrel; converted carriers gain a visible roof blaster. Ally velocity is solved once at constant scalar speed, and pooled barrel/source state resets. Marshal returns also start at the actual boss contact. |

The prior candidate's spatial index, relative-motion collision sweep, hit history, killed-reflector completion, complete pool resets, simulation-time status effects and source generation checks were retained. The existing isolated tests were supplemented with tests that execute the actual `game.js` firing, collision and telegraph functions. No model of those functions is substituted for the runtime integration tests.

## Firing capacity contract

The cap remains 1,000 player projectile entities. Large volleys may continue over several simulation steps as old rounds leave the field. Every emitting soldier fires a complete fan and, when veteranized, both barrels; the next soldier resumes from the saved cursor. New volleys cannot create an unbounded queue. Casualties cancel that body's not-yet-emitted burst. Pause preserves the queued volley; new runs, wave/boss boundaries, recovery and Game Over clear it.

`projectileAudit()` records actual emitted rounds, completed volleys, the current queue cursor and the last volley's drain duration. At extreme legal firing pressure, actual sustained cadence is limited by finite projectile occupancy; this must remain visible in validation and must not be reported as full requested cadence. The nominal fire-rate statistic alone is not proof of actual delivered fire rate. Natural-build balance and responsiveness remain integration acceptance tasks.

## Evidence and commands

The first real browser pass used Chromium `156.0.8078.114`, desktop headless, viewport emulation at `390×844` and `1365×768`, DPR 1. All 18 checks passed, with no reported console or request errors. Checks include genuine keyboard, mouse and DOM pause/resume interactions plus explicitly labelled deterministic fixtures. Ordered massive-shell screenshots are real canvas captures. They are not natural full-run or performance acceptance.

Evidence directory:

`docs/visual-audit/recovery-2026-12-07/combat-2026-12-07T20-54-48-671Z-b02c5567df50/`

The report records exact source SHA-256 values and the candidate Git revision. Inspecting these first captures exposed the historical boss muzzle misalignment; `7974327` corrects the anchors using the actual asset pixels. The later tracer pixel check requires the integrated `projectile-render.mjs` renderer and tests visible trail pixels at interpolation 0, .5 and 1. A rerun against the integrated renderer is necessary before treating those first images as final visual evidence.

Commands:

```sh
npm test
node --check src/game.js
node --test tests/projectiles.test.mjs tests/runtime-projectiles.test.mjs
node tools/recovery-combat-browser.mjs
```

The browser tool accepts `BLASTLINE_CHROMIUM_PATH`, `BLASTLINE_PLAYWRIGHT_MODULE` and `BLASTLINE_TEST_ROOT` for explicitly supplied validation runtimes. It starts its local server and browser in the same process, writes a unique evidence directory, preserves failures, and exits nonzero on any failed assertion or browser error.

### Integrated renderer and formation rerun

The integrated source at `7dfe1ed133f5` passed **22/22** actual Chromium checks at both reference viewports, with zero reported console or request errors. The report and genuine screenshots are in `combat-2026-12-07T21-05-51-176Z-7dfe1ed133f5/` under the same evidence root. Visible trail pixels were detected at all three interpolation fractions; source SHA-256 values are in the report. Inspected portrait pixels place the large shell at the left weapon tip, and ordered landscape frames show a clear constant-velocity core. The landscape fixture also exposes the tall boss sprite extending behind the boss HUD bar, which needs final natural-boss visual review. This run does not establish full gameplay balance or stress performance.

### Measured collision bottleneck

The integration CPU profile identified `collectProjectileHits` as the largest JavaScript sample group. The new broad phase uses a 12-column × 16-depth spatial grid, indexed by actual enemy position rather than its gameplay lane label. Queries remain conservatively expanded for enemy radius, projectile radius and target movement. Exact swept-circle intersections, hit history and deterministic contact order are unchanged. Contact result records and the warden list reuse bounded scratch storage.

Regression coverage compares 2,000 random fast, reverse, diagonal and moving-target sweeps against all 220 enemies across nine grid sizes (18,000 ordered comparisons), plus 1,000 aim queries against an exhaustive oracle. Separate edge tests cover column boundaries, positions beyond either rail, stale lane labels, retained contact storage and cleared dead targets. A local Node diagnostic over batches of 30,000 queries had lower minimum times with 12×16 cells (8.36 ms versus 11.19 ms for the previous three-lane index), but concurrent validation work made timings noisy. This is algorithm-selection evidence only; browser frame pacing must be remeasured after integration, and the previous failing stress gate remains a failure until a faithful run proves otherwise.

### Ordinary body collision follow-up

The real before-repair fixture is saved in `enemy-body-before-2026-12-07T21-12-58-228Z-8f343b3b5b49/`. A grunt at feet depth `.75` retained all 100 HP while a ten-damage core travelled through its torso from `.685355` in portrait and `.706266` in landscape. The new `enemy-hit-geometry.mjs` precomputes current/previous screen hulls and inverse-projected conservative world bounds once per enemy. Multi-cell grid records carry reusable query stamps, so wide shields and vehicles cannot receive duplicate hits. Body-aware aim uses the same torso centre. Collision excludes decorative smoke, auras, shadows and weapon glow.

The new tests cover every enemy/vehicle shape at four viewport sizes; torso-born, horizontal and diagonal shots; true side misses; rectangular vehicle corners; shield/cap/frost semantics and impact position; 4,800 projected sweeps against an exhaustive 220-target oracle; and 1,000 body-aware aim comparisons. The earlier `.06`-offset "near miss" fixture was inside the newly recognized visible body: it has been replaced by a ray explicitly outside the complete inverse-projected hull plus core radius. This changes the correct expected geometry, not an acceptance tolerance. The browser harness now serves immutable runtime bytes from the shared validation snapshot helper and records their manifest and Git-tree match.

Integrated body checks passed **24/24** in Chromium at `5ec8fa7be6fd`, with zero errors, exact Git-tree snapshot match and no changed runtime files. Evidence is in `combat-2026-12-07T21-20-21-963Z-5ec8fa7be6fd/`. All five tested grunt/shield/heavy/carrier/technical torso fixtures changed 100→90 HP in portrait and landscape; inspected portrait impact pixels show the body flash and real health loss. This evidence predates the four cleaned sprites and final enemy-muzzle integration.

### Verified firing-pressure limit still open

The funded legal-purchase fixture at `2a2e5d1e97ba` uses 102 squad, six projectiles, only Multishot/Fire Rate combat lines and utility Squad. It records the exact boss-earned tier allowances needed by each build, rather than pretending those purchases fit the initial item budget. At Rate 33.2 and 33.6, both ten-second windows delivered exactly 238 physical volleys, 74,064 rounds and 76,809.354 damage to a stationary durable boss, with a peak of 1,000 active projectiles. Lower adjacent rates were effective. This reproduces a paid no-op at extreme legitimate pressure. See `fire-pressure-2026-12-07T21-25-49-042Z-2a2e5d1e97ba/`; it is explicitly an accelerated mechanics fixture with synthetic funding, not a naturally acquired run. The next repair must preserve logical firing work, caps, shields and on-hit expectations while keeping physical entities bounded, and report pending work separately.

## Remaining integration work

- Rerun the final source after collision integration and any later changes. Inspect the real pixels and ordered frames at that exact revision.
- Validate natural uninterrupted runs, ordinary and extreme build balance, effective cadence, boss reachability and difficulty ordering. These fixtures do not establish the game's final pacing or enjoyment.
- Measure legally attainable high-spread firing pressure: the finite projectile pool can still make additional Rate tiers ineffective while a long pending volley drains. Preserve aggregate logical firepower if this is reproduced; do not label capped physical output as full nominal cadence.
- Rerun shared ordinary/technical/charmed muzzle fixtures after the cleaned asset and anchor commits are integrated; inspect real pixels at all source frames.
- Run the required normal, throttled stress and soak performance gates with production-equivalent drawing and audio paths.
- Verify large-squad containment during natural movement and viewport rotation, including a resize while paused, and inspect natural boss/HUD clearance.
- Complete the full mechanic/UI/touch/responsive matrix, independent final review, integration and safe repository cleanup under the main recovery mandate.
