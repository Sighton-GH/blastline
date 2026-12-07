# Actual-runtime pilot after queued-shot and ricochet repairs

## Scope and provenance

This is a complete 30-run diagnostic using production `update()` in Chromium
156.0.8078.114 at a fixed 60 Hz. It is accelerated policy simulation, not natural
play, a rendering benchmark, or evidence that the game is enjoyable. The ten
original policies are unchanged, one seed per policy in each difficulty. The
weak policy remains in the raw record and is excluded only from the existing
nonweak aggregate definition. No run was forced to a later wave, protected,
given currency or health, or otherwise strengthened by the harness.

The immutable served runtime matched Git revision
`36f7cc8fab7855947224c85d505592ae64a45d85` exactly. Its snapshot SHA-256 is
`83b74093c2adf6a1b3fe5d217a9379d19cbb1ebbd660b20e638495e384457b21`.
`manifest.json` preserves every served source/asset hash and the exact harness
and policy hashes. The snapshot was captured at 2026-12-07 22:16:05 UTC.

This candidate combines independently reviewed logical-shot ordering, queued
body cohorts, visible-body ricochet aim, and unaccepted tuning: 6,000 opening
boss HP, 2.4 times HP per subsequent boss, and post-wave-four health/contact
growth offsets .50/.65/.80 for Recruit/Veteran/Elite. Earlier waves and original
policy priorities are unchanged. The earlier `balance-pilot-10-ef3e44d/`
evidence remains intact; this is not an isolated attribution to one change.

All 157 unit regressions passed immediately before the browser run. That
stdout was in `/tmp` and did not survive the host restart, so it is not claimed
as a retained artifact. A fresh exact-revision rerun after restoration is
retained separately in `unit-after-restoration.txt`. The single worker completed
30/30 jobs in 326.197 wall seconds. That throughput is not a frame-time result.
The 90-second same-seed replay after an intervening different run was identical
in its complete returned timeline (`determinism.json`). No browser errors,
nonfinite values, invalid transitions, or 900-second censored runs occurred.

## Observed outcomes

| Policy / environment seed | Recruit seconds / wave | Veteran seconds / wave | Elite seconds / wave |
| --- | ---: | ---: | ---: |
| Balanced / 1 | 569.917 / 15 | 537.367 / 14 | 697.700 / 15 |
| Power / 2 | 592.950 / 16 | 622.500 / 15 | 562.133 / 13 |
| Ordnance / 3 | 675.850 / 16 | 573.067 / 14 | 646.667 / 13 |
| Spread / 4 | 683.017 / 17 | 546.083 / 13 | 534.383 / 13 |
| Crit/Pierce / 5 | 667.150 / 15 | 585.217 / 14 | 612.767 / 12 |
| Defense / 6 | 595.750 / 14 | 483.367 / 11 | 463.550 / 11 |
| Elemental / 7 | 769.783 / 15 | 465.267 / 11 | 443.983 / 11 |
| Economy / 8 | 570.150 / 14 | 444.317 / 11 | 424.950 / 9 |
| Random / 9 | 644.433 / 16 | 576.200 / 13 | 440.683 / 10 |
| Weak / 10 | 36.167 / 1 | 17.683 / 1 | 23.617 / 1 |
| Nonweak median | **644.433 / 15** | **546.083 / 13** | **534.383 / 12** |

The unchanged acceptance result is **false**. `veteranRunWindow` fails because
Power's single-run median is 622.500 seconds: the gate checks each focused
policy, not only the overall Veteran median. Difficulty ordering, three viable
archetypes, and no focused policy over 15% above the focused field median pass
this small sample. Ten seeds per difficulty are not the required 100; the
200-run matched random-order search has not been performed.

## Boss timing and outliers

The nine nonweak Veteran opening fights have a median of 19.483 seconds, a
minimum of four actual shots, and zero fights without an attack. This passes
the existing summary gate. It does not make every fight good.

| Veteran policy | Opening boss seconds | Actual shots |
| --- | ---: | ---: |
| Balanced | 9.317 | 4 |
| Power | 14.033 | 7 |
| Ordnance | 11.117 | 4 |
| Spread | 19.483 | 8 |
| Crit/Pierce | 14.617 | 6 |
| Defense | 23.433 | 11 |
| Elemental | **66.367** | **40** |
| Economy | 32.867 | 18 |
| Random | 31.433 | 16 |

The original greedy elemental build still produces an unsatisfactory prolonged
opening fight. Recruit is 77.950 seconds and Elite is 43.183 seconds for the same
policy/environment seed. The earlier 64.250-second witness and both explicit
counter-ordering comparisons are preserved. No failing original policy was
replaced with its more successful comparison in this pilot or the default plan.

Some individual Elite runs take longer despite reaching an equal or lower
wave. Balanced wave five lasts approximately 77.40 combat seconds between
recorded wave starts, against a configured duration of 28.6 seconds. That build
has no Frost or Shock then. Source can create long offscreen column tails
(84 actors in two columns start as deep as y=-1.197), but these wave-start
samples do not establish which remaining enemies caused the delay. Follow-up
must record remaining types, positions and last spawn intervals at and beyond
the configured duration before changing formation or pressure. No automatic
timeout or hidden cleanup exists in this candidate.

## Firing and memory observations

All final firing debt counts are zero, including runs using Reserve recovery.
Cancellation counts remain recorded and are not relabeled as delivered shots.
The largest observed volley delivery delay is 0.824 seconds in Spread/Elite;
that run reaches peak debt 11, packet multiplicity nine, and a 0.067-second
divergent-trajectory delay. Its maximum collision-resolution delay is zero.
These values expose latency to assess in real motion; they do not prove smooth
firing merely because logical damage is conserved.

Spread/Elite also records 1,333 Marshal returns due and 300 emitted. The active
hostile-projectile cap can suppress emissions. This remains an explicit review
question about intended cap behavior, not a claim of one visible return for
every scheduled return.

End-of-run heap and DOM/listener measurements are retained in each raw run.
They vary with allocations and ordinary collection; no forced collection or
retained-object analysis was performed. This pilot neither proves a leak nor
establishes long-session memory safety. The separate live soak is required.

## Next work and interrupted persistence

The full 500-run matrix is held for the independently measured enemy body/HUD
visibility repair and native rAF timing repair, which may affect gameplay.
Diagnose the long normal-wave cleanup, then repeat the pilot with unchanged
policies and gates. Natural-rate runs, motion review, final performance/soak
evidence and all final coverage remain open.

The raw report completed before the execution host disconnected. Its README
and checkpoint write failed at that time and were resumed after reconnection;
no raw result was reconstructed or substituted.
