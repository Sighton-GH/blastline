# Thirty-run actual-runtime pilot at `36f7cc8`

**This pilot failed the balance acceptance gate.** It completed all 30 intended
diagnostic runs without a recorded runtime error, invalid numeric state, or
censored run. It does not satisfy the required 500-run coverage, natural play,
visual review, or performance acceptance.

## Provenance and recovery

The six original machine-written files in this directory survived an executor
rollback: `manifest.json`, `runs.ndjson`, `summary.json`, `determinism.json`,
`status.json`, and `control.json`. This README was reconstructed from those
surviving files after the rollback. The raw files were not rewritten. The later
cleanup observer, native Bulwark captures, formation-pressure comparison, and
resume proof are absent from this restored local snapshot and must be recovered
or rerun before their evidence can be used.

- Exact gameplay revision: `36f7cc8fab7855947224c85d505592ae64a45d85`.
- Immutable source snapshot captured at `2026-12-07T22:16:05.107Z`; its executable
  files and assets matched the Git tree.
- Snapshot SHA-256:
  `83b74093c2adf6a1b3fe5d217a9379d19cbb1ebbd660b20e638495e384457b21`.
- Raw `runs.ndjson` SHA-256:
  `8952a59d2f18a8ec8e2aff402dd59adef38d782c84374e328da281ee07c29935`.
- Harness SHA-256:
  `e3356079344c92641af51432586f05eb3c6e7fd74df6521ad3ad12ee21d32fc5`.
- Policy SHA-256:
  `990a25a049a805c0a4904205f9c138408d3ecc24bab3ea032ecd2a9f1942ed7a`.

This source included the still-unaccepted tuning candidate: opening boss health
6,000, later boss health multiplier 2.4, and post-wave-four health/contact growth
offsets Recruit .50, Veteran .65, Elite .80. It predates the later body-visibility,
formation-entry, visible boss staging, and attack-countdown changes. These
results cannot certify those later implementations.

The earlier checkpoint stated that 157 unit tests passed before launch. The
original command output and the subsequently generated restoration unit log did
not survive this rollback; no replacement log is presented as the original run.

## Method

One Chromium worker ran seeds 1–10 on each of Recruit, Veteran, and Elite. The
original ten policies remained unchanged. The policy selected only a steering
target, used displayed legal purchases and rewards, and advanced the actual
production update at 60 Hz with a decision every 0.5 simulated seconds. Runs
started with a clean profile and were limited to 900 simulated seconds. There
were no stat buffs, forced waves, protection, or player teleports.

The complete 90-second same-seed result matched after an intervening different
run (`determinism.json`). All 30 unique rows ended in `game-over`. This is an
accelerated deterministic policy simulation, not natural gameplay or a frame
performance measurement. The recorded 326.197 seconds of execution wall time
does not establish a rendering frame rate.

## Complete duration results

Each cell is simulated seconds / final wave.

| Policy / seed | Recruit | Veteran | Elite |
|---|---:|---:|---:|
| Balanced / 1 | 569.917 / 15 | 537.367 / 14 | 697.700 / 15 |
| Power / 2 | 592.950 / 16 | **622.500 / 15** | 562.133 / 13 |
| Ordnance / 3 | 675.850 / 16 | 573.067 / 14 | 646.667 / 13 |
| Spread / 4 | 683.017 / 17 | 546.083 / 13 | 534.383 / 13 |
| Crit/Pierce / 5 | 667.150 / 15 | 585.217 / 14 | 612.767 / 12 |
| Defense / 6 | 595.750 / 14 | 483.367 / 11 | 463.550 / 11 |
| Elemental / 7 | 769.783 / 15 | 465.267 / 11 | 443.983 / 11 |
| Economy / 8 | 570.150 / 14 | 444.317 / 11 | 424.950 / 9 |
| Random / 9 | 644.433 / 16 | 576.200 / 13 | 440.683 / 10 |
| Weak / 10 | 36.167 / 1 | 17.683 / 1 | 23.617 / 1 |
| Nonweak median | **644.433 / 15** | **546.083 / 13** | **534.383 / 12** |

The Veteran focused-policy gate requires every focused policy median to fall
within 300–600 seconds and waves 9–18 without censoring. Power's 622.5 seconds
misses that gate. The overall Veteran median does not erase that failure. This
small pilot has only one sample per policy and difficulty; it does not estimate
the full distribution.

## Opening boss

| Veteran policy | Fight duration | Hostile shots |
|---|---:|---:|
| Balanced | 9.317 s | 4 |
| Power | 14.033 s | 7 |
| Ordnance | 11.117 s | 4 |
| Spread | 19.483 s | 8 |
| Crit/Pierce | 14.617 s | 6 |
| Defense | 23.433 s | 11 |
| Elemental | **66.367 s** | **40** |
| Economy | 32.867 s | 18 |
| Random | 31.433 s | 16 |

The aggregate opening-boss gate passed with a 19.483-second median and no
attack-free defeated fights. The greedy Elemental result remains a pacing
failure requiring investigation; it is retained without changing that original
policy. Its Recruit and Elite opening fights lasted 77.950 and 43.183 seconds.
Per-hit, phase, warning, and shot timestamps remain in the raw records.

## Recorded acceptance

| Gate | Recorded result |
|---|---|
| Technical execution | Pass |
| Required full coverage | **Fail / incomplete** |
| Veteran focused-policy duration window | **Fail** |
| Difficulty ordering | Pass |
| Three viable archetypes | Pass in this pilot |
| No focused policy over 15% above the field median | Pass in this pilot |
| Matched random-order dominance | **Not run; gate false** |
| Aggregate opening-boss combat | Pass, with the outliers above retained |
| Overall balance | **Fail** |

No acceptance threshold was changed. The required next evaluation still consists
of 100 seeds per difficulty plus 200 matched random-policy runs on a coherent
integrated source. Real input, screenshots/motion, stress, soak, and frame pacing
remain separate acceptance requirements.

## Preserved firing and memory observations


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

