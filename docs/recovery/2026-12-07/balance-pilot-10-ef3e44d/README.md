# Actual-runtime tuning diagnostic — 10 seeds per difficulty

Game snapshot: `ef3e44d116c170436da1c700bdd10c34eb2ba30f`. This combines the
ordinary-body collision repair, full squad contribution, gradual late-enemy
pressure prototype, and 6,000-HP opening boss. The manifest records every served
runtime and image hash and confirms an exact Git tree match. The executable
harness and policy hashes are also recorded. This is accelerated production
`update()` policy evaluation, not natural gameplay, a frame-time test, or final
balance acceptance.

All 30 requested runs completed in 286.204 wall seconds, each ending in actual
Game Over. There were no JavaScript/network errors, nonfinite states, invalid
armory transitions, censored runs, or browser failures. The same-seed replay
after a different pooled run matched exactly. Only one Chromium worker ran;
per-run sampled JS heap ranged from about 10 to 49 MiB without forced collection.
These samples do not establish the separate five-minute soak or heap-growth
gate.

| Difficulty | Nonweak median combat time | Median final wave | Range |
|---|---:|---:|---:|
| Recruit | 738.050 s | 18 | 617.833–819.017 s |
| Veteran | 630.650 s | 14 | 497.317–657.067 s |
| Elite | 541.283 s | 12 | 443.667–633.150 s |

Each difficulty has one run for each of ten policies. Nine use observed threats
and gate choices; the deliberately weak centered policy died in wave one (36.167,
17.683 and 23.617 seconds, respectively) and is kept separately in the raw data.
Every focus policy therefore has only one seed in this diagnostic; it cannot
establish population-level build balance.

The ordering, three-viable-archetypes and 15%-dominance checks passed in this
small sample. The Veteran duration gate failed: balanced, power, ordnance and
elemental lasted 631.333, 630.650, 637.200 and 637.650 seconds. The other focused
Veteran runs lasted 497.317–566.950 seconds. The required 100 seeds per difficulty
and 200 matched random-policy runs were deliberately not requested, and their
coverage/dominance gates remain false. Overall `balancePass` is false.

All nine completed nonweak Veteran opening bosses launched actual damaging
shots. Median fight duration was 19.167 seconds, with at least two shots in every
fight, so the preliminary opening-boss gate passed. The raw `bossHistory` records
every phase transition, hit count, actual damage, first contact, warning and
shot. Elemental and economy still took 64.250 and 32.417 seconds at the opening
boss; their subjective pacing needs natural-play review, and subsequent bosses
can die much faster to specialized builds.

The high-cadence packet saturation defect was independently reproduced while
this diagnostic ran. Its repair and further gradual pressure calibration must
precede the next larger trial. Do not reuse this report as acceptance evidence
for that later candidate. All raw records and failed design checks are retained.
