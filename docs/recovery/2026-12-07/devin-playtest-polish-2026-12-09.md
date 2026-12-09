# BLASTLINE playtest checkpoint

The local build and [draft PR #9](https://github.com/Sighton-GH/blastline/pull/9)
contain the playtest fixes. This is not a release approval. Pushing `main`
deploys the game, so the draft stays open while dense combat misses the
frame-time gate.

## Feedback fixes

| Issue | Change | Revision |
| --- | --- | --- |
| A round shadow lingered after a kill | The scorch mark follows the collapse instead of staying on the deck for nine seconds. | `6b6b4a8` |
| Lamp posts vanished before reaching the edge | A post continues through the near plane until its visible extent is outside the canvas. | `6b6b4a8` |
| Arrivals appeared on the road or water | Denser distance fog and an entry fade hide ordinary formations, incoming boats, and new lamp posts. Hidden enemies cannot take bullet damage or fire. Bosses retain their separate on-screen entrances. | `6b6b4a8` |
| Hostile rounds looked like they passed through the squad | A swept hit stops the round and shows troop loss, armor absorption, or protection at the contact point. A miss loses its core at the squad line and leaves only a fading trail. | `85a6470`, `8d925e9`, `4a5e6a3` |
| Boats and heavy hostile rounds looked flat | Generated boat sprites, animated impact frames, and distinct shell and reflection art replace the relevant procedural details. Shots still use their original damage radius and warnings. | `8d925e9`, `4a5e6a3` |
| Unrelated armory choices shared the same icon | Nine choices have their own images in the paid armory, pause shop, and free boss rewards. Their costs, effects, and layout are unchanged. | `ada8b0f` |

## Verified evidence

- Chromium mechanics: 51/51 checks
  passed at 390×844, 1365×768, and 844×390, with no browser errors. The
  exact runtime was `4a5e6a3c1c18e909fd172c783dbbe0d53d062802`, snapshot
  SHA-256 `28f713ddaf20a9732212a06c3def41f35cc5d29c67926cc665e1ba28e2f07dd5`.
  The captures show the same formation before and after it emerges, and
  separate the shot in flight from a hit, block, or miss.
- The 500-run balance matrix: all six design
  checks passed at `68e19b56fad3149f2e0c4dcad97515b36880dc0a`. The opening
  boss fired in all 90 Veteran fights and had a 10.81-second median fight.
  No purchase order won more than two of ten matched seeds. These were
  accelerated runs, not natural play or evidence for the later fog changes.
- The native legal-build A/B/B/A:
  deferring inverse projection (`35d32ff`) passed collision checks but
  did not improve frame time versus `9cb794b`. On software Chromium the
  4× p95 was about 167 ms in both variants. Reverted in `6c20ebf`.
- The armory art update (`ada8b0f8db59628d11043fa55dc21c03a172e873`)
  passed all 500 capture checks and 224 functional checks on Chromium.
  The browser requested all nine new icons without errors. The runtime
  matches the commit, and the snapshot SHA-256 is
  `b126a5c000eca0f048008aa8a9e6d210ac6af7a8cf95f969531217715f521e12`.
  These two runs do not include dense frame timing.

The exact `4a5e6a3` build passed 759 of 771 checks in `npm run validate:full`
on Chromium 159 with an Intel i7-6700 and SwiftShader software rendering.
It passed interactions, responsive checks, 60 accelerated waves with 20
bosses, and a five-minute soak with 2.54% post-GC heap growth. There were
no browser, HTTP, or failed-request errors. All 12 failed checks were
dense frame timing checks.

| Workload | Rendered p95 | Frames over 50 ms | Result |
| --- | ---: | ---: | --- |
| Normal desktop and phone viewport | 16.7 ms, refresh-normalized | 0% | Pass |
| Ordinary stress, 60 s at 4x CPU throttle | 100.0 ms | 99.6% | Fail |
| Legal late-game build, 60 s at 4x | 166.7 ms | 100% | Fail |
| Synthetic combined maxima, 60 s at 4x | 250.0 ms | 100% | Fail |
| Five-minute soak at 1x | 16.7 ms | 0% | Pass |

On the GTX 745, the eight-second native legal-build trials for `4a5e6a3`
recorded 16.7-16.8 ms raw p95 at 1x and 100.0-100.1 ms at 4x. The `9cb794b`
counterpart recorded 83.3-83.4 ms at 4x. The combat populations evolve
independently in each trial. This flags a possible regression, not an
isolated measurement of the two new textures. A second comparison tested
coalescing ordinary impact audio within a callback (`dd4a350`). Both
variants landed between 83 and 100 ms p95 at 4x. The change did not show
a repeatable gain and was reverted in `0d3117a`.

The full raw reports and captures remain in the original checkout:

- `docs/recovery/2026-12-07/devin-playtest-mechanics-4a5e6a3/report.json`
- `docs/recovery/2026-12-07/devin-runtime-balance-68e19b5/summary.json`
- `docs/visual-audit/recovery-2026-12-07/devin-playtest-full-2026-12-09T01-50-40-435Z-4a5e6a3c1c18/validation.json`
- `docs/visual-audit/recovery-2026-12-07/legal-native-abba-2026-12-09T01-38-44-275Z-35d32ffa5f37/report.json`
- `docs/visual-audit/recovery-2026-12-07/legal-native-abba-2026-12-09T02-00-43-885Z-4a5e6a3c1c18/report.json`
- `docs/visual-audit/recovery-2026-12-07/legal-native-abba-2026-12-09T02-08-04-281Z-dd4a350f6b00/report.json`
- `docs/visual-audit/recovery-2026-12-07/devin-armory-icons-2026-12-09T02-12-34-887Z-ada8b0f8db59/validation.json`
- `docs/visual-audit/recovery-2026-12-07/devin-armory-icons-functional-2026-12-09T02-13-27-948Z-ada8b0f8db59/validation.json`

The release gates still require dense p95 at or under 33.3 ms and under 1%
of intervals over 50 ms. Uninterrupted natural play across all difficulties
and physical phone testing are also outstanding.

## Asset provenance

The accepted WebPs are byte-for-byte copies of the original Codex-generated
candidates in `art-staging/codex-blastline/`. That local handoff contains the
generation briefs, PNG masters, and real-size comparison sheets. It is
excluded from deployment.

- `assets/blastline/environment/boat-*.webp`: hull, closed/deployed ramps,
  wake, shadow, and foam. The chassis uses the original water-channel
  position and beam; the ramp shares the hull's bow hinge. The fleet's
  timing, troop award, and active count did not change.
- `assets/blastline/characters/fx-{squad-hit,plate-block}.webp`: three
  64×64 frames per atlas, anchored at the swept interception. The fallback
  vector marker remains available; protection still uses a white arc.
- `assets/blastline/characters/shot-{hostile-shell,reflected-shot}-core.webp`:
  illustrations rotate inside the existing damaging disk. The outline
  remains visible, the demolition ring stays distinct, and friendly
  ammunition keeps its native colors and thickness. No generated trail
  enlarges the apparent damage area.
- `assets/blastline/ui/upgrade-{reserve,pierce,critical,taming,logistics,veteranize,ricochet,shock,frost}.webp`:
  dedicated 96×96 icons referenced by `SHOP_CATALOG`. The original
  shared icons remain for the cards that still use them.

The other candidates remain staged, not approved for runtime. Boss variants
still need rigging and compatible hit and muzzle geometry.

## Branches

`devin/release-polish` uses the original checkout. The only open GitHub PR
is draft #9, from `recovery/comprehensive-2026-12-07` to `main`. No new
worktrees were created for this pass. The older `/tmp/blastline-*` worktrees
belong to the separate recovery checkout; several still have unique commits
or untracked evidence. They were left in place.
