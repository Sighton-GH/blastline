# Independent visual and motion review — December 7, 2026

Reviewer: projectile/collision workstream, independently reviewing the integrated
renderer and UI work. These are subjective design ratings supported by inspected
reference and runtime pixels. They do not replace the mechanical, browser,
natural-play, balance, or performance acceptance gates.

## Verdict and scope

**The inspected candidate does not meet the mandate's visual acceptance floor.**
The normal-value interface is appreciably more polished than the battlefield.
Early enemy visibility, landscape composition, materials and lighting need
further work. The static ratings below average approximately **3.2/5**, below the
required 4.2 average and 4.0 critical-category floor. No release claim is made.

The broad state set is the genuine `bfeb18825478` capture directory:
`docs/visual-audit/recovery-2026-12-07/2026-12-07T21-38-35-413Z-bfeb18825478/`.
I inspected the original landscape home, horde, gate, dense and phase-three boss
images; portrait home, gate, Frenzy, boss death, armory, free reward, recovery and
game-over images. I also inspected the exact-source numeric UI baseline at
`0a6236df61d5`, but do not score the later numeric repair before its after-images
are inspected. Source comparison through `4bd234d` found no change to production
sprite files from the broad set; later source changes include projectile
semantics, startup, combat-banner placement and numeric UI. Consequently the broad
images must not be relabelled as screenshots of `4bd234d` or a later candidate.

Actual high-resolution target pixels inspected:

- `docs/art-reference/high-quality/01-home-screen.png`.
- `docs/art-reference/high-quality/02-gameplay-lane-choice.png`.
- `docs/art-reference/high-quality/06-boss-battle.png`.

These are generated concept targets, not gameplay evidence. Their superseded
six-wave labels, extra currencies and buttons are not implementation requests.
The current endless design, approved blue/red identity and camera direction
remain authoritative.

## Provisional static scorecard

| Category | Rating / 5 | Evidence and assessment |
| --- | ---: | --- |
| Camera and composition | 2.5 | Landscape horde has a long empty deck between the large blue squad and distant enemies near or behind the top HUD. The dense scene is more convincing. Preserve the current camera and improve entry/engagement staging before contemplating a camera change. |
| Planar bridge geometry | 4.0 | Deck and markings are straight and coherent, with consistent road-bounded formations and rails. No warped deck is evident in the inspected frames. Structural richness is below the references, but that does not justify undoing the approved camera. |
| Water | 3.5 | The cyan ocean is coherent and continuous across the bridge. Repetitive high-frequency highlights and limited depth variation reduce atmosphere compared with the targets. |
| Lighting and materials | 2.4 | The large gray deck appears flat, with little material variation or shared directional lighting. Small contact ellipses anchor troops, but the scene lacks the reference's stronger ground contact, cast shadows and material depth. |
| Sprite cohesion | 3.8 | Individual blue and red combatants read clearly; the dense crowd is made of distinct bodies. Armor styling is coherent. This is not a request to replace the approved armored identity with the reference's different soldier design. Vehicle surfaces and role distinctions merit closer in-motion review. |
| Combat readability | 2.2 | The natural visibility observer subsequently reproduced HUD-obscured early deaths. The full production gate labels are very small and extend beyond the narrow panels at mid-approach. Threat visibility takes priority over cosmetic improvements. |
| Feedback | 3.5 | Boss-down, recovery, Frenzy and reward messages have clear hierarchy. The inspected effects communicate state, but do not yet have the convincing impact and weight shown in the targets. Single stills cannot establish rhythm or duration. |
| Interface hierarchy | 4.1 | Branding, modal cards, primary actions, focus outlines, card icons and normal-value status displays are strong. This rating does not certify extreme numeric values or the later fix, whose browser replay is pending here. |
| Overall finish | 3.0 | The interface looks deliberate; the battlefield remains materially flatter and less readable than the approved target. |

The approximately 3.2 static mean excludes the unverified motion categories below.
It is not an average inflated by assigning passing values to unreviewed work.

## Motion, responsiveness and performance

| Category | Status | Evidence limit |
| --- | --- | --- |
| Character animation | Unrated | The inspected stills show multiple genuine poses. They do not prove continuity, foot placement through a complete run cycle, or transition quality for every enemy/vehicle type. Ordered normal-speed cycles are still required. |
| Projectile motion and collision | Narrow cases supported | Actual before/after ricochet frames at `af05ca878066` / `5130e7360acc` show the original lateral body miss and corrected straight body hit. The after proof maintains scalar speed and records HP 100→94. The broader muzzle fixture supplies 26 checks. Neither is a substitute for prolonged natural mixed combat or every projectile at every refresh rate. |
| Responsiveness and frame pacing | Release gate still open | Functional keyboard/pointer/touch coverage is documented separately. The `df211be27b0d` native legal-pressure sample reported p95 16.8 ms, and its 4× sample reported p95 83.2 ms with 70.3125% of intervals strictly above 50 ms. The latter is a clear failure. Those measurements cannot certify a later source, and the required final full stress/soak remains necessary. |

Ricochet evidence commits are `fa115df` (before) and `baa057e` (after). Packet
pressure proof is retained by `af05ca8`; its README explicitly retains the
performance failure and separates logical from physical firing output.

## Corrected fixture interpretation

The old broad gate fixture supplies abbreviated labels such as `+16 / −12%`.
Production `GATE_LIBRARY` already includes units such as SQUAD and FIRE RATE.
Therefore absent units in that fixture are **not** evidence that the production
gate definition lacks them. The capture setup should select real definitions.

After the host was restored, I inspected the genuine full-label fixture image
`visibility-before-2026-12-07T22-22-08-806Z-1e207c08c84d/390-real-gates-y0.55.webp`.
It confirms a different issue: the long text extends outside the narrow panels
and is too small for comfortable mid-approach reading. The nearby native desktop
4-second image visibly places red upper bodies behind the top HUD.

The first visibility run was interrupted by an executor disconnect. It retains
16 raw images and an exact runtime manifest, but no final per-enemy report. Its
README records the three completed stdout summaries and the missing fourth
viewport without claiming a pass. A separate complete rerun is required.

## Repair priorities and acceptance evidence

1. Replace feet-only damage eligibility with body-aware HUD/opacity visibility,
   preserving the current camera. Compare matched-seed natural entry and kills
   across portrait, desktop landscape and rotated phones. Distinguish geometric
   visible lifetime from actually drawn frames; remove the misleading
   `y >= -.005` interpretation of on-screen kills.
2. Use actual gate definitions in visual fixtures and measure the full labels
   through approach, before the choice resolves. Retain the neutral lane and
   lane-contained physical geometry. Avoid fixing readability by silently
   dropping the tradeoff or its units.
3. Inspect whether the approved asphalt/material assets and static environment
   cache can improve the empty-looking deck without adding per-frame work. Keep
   changes subordinate to the already-failing performance gate.
4. Validate shared lighting, body contact and complete animation cycles using
   genuine ordered frames at normal speed. Do not score a generated scene or a
   composited screenshot as runtime quality.
5. Re-capture the broad state set on the integrated fixes, inspect actual pixels,
   and re-score. Numeric UI, natural play, performance, balance, long stress and
   soak evidence must be tied to that exact candidate before acceptance.

Formation-tail staging belongs to the progression workstream. It must preserve
the actual enemies, formation identity and lanes rather than delete unseen
actors. A separate hostile-return capacity concern remains open: one legal pilot
reported 1,333 logical returns due and 300 emitted. That observation requires
independent cap-policy review and is not closed by the friendly packet fix.
