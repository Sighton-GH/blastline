# Candidate-three packet component diagnostic

`tools/profile-survivor-components.mjs` attributes the actual optimized packet loop at the immutable candidate-three runtime. It is deliberately intrusive diagnostic tooling. It does not produce a production frame-time, release or soak pass.

The production game is not edited. The local server serves instrumented copies of `src/game.js` and `src/fire-packets.mjs`, plus one observer module. It retains the exact original runtime manifest, hashes and actual bytes of every served override. Contact and collision function fingerprints refuse changes from the reviewed `44626c3` implementation. Legitimate future runtime edits require a new reviewed observer scope, not simply deleting that guard.

## Run

Use a committed worktree with the exact candidate-three runtime and the established Chromium binary. The runner acquires the shared browser lock itself.

The durable production counterpart is recovery checkpoint `578a9c9b9c2ad584f5976d166b74d175ecd67dfe`, corresponding to local runtime commit `44626c3e97d38d6b08fa65b967348e54ab7bd838`. Its runtime SHA-256 is `53655404b471c877359bd31b4bc77fcdf8babfed719c35d88ccf952649a1924d`. A later tool-only commit on that isolated source is also valid: the report separately identifies the Git revision and immutable runtime hash.

The current integration branch already contains a deliberate ordinary-reflector resolver change. Running this observer against that default root must fail its function guard. Use the isolated counterpart above; do not loosen the guard or substitute a later gameplay revision into this cost comparison.

```bash
BLASTLINE_PROFILE_ROOT=/absolute/path/to/candidate3-worktree \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/profile-survivor-components.mjs
```

The code uses three fresh browser contexts: counter-only, one-in-64 timers, then counter-only. All receive the same legal build, seed 909 and explicit stress-fixture overrides. Each warms for six actual native combat seconds, bounded by 90 wall seconds, then observes four wall seconds. A warmup timeout records failure and stops before producing a supposedly loaded sample. Nothing is frozen or manually advanced, and no independent frame probe is installed.

The contexts share their initial source and setup, but are not frozen replicas of one evolving state. Actual boundary clocks, entities, physical/logical rounds, debt, audio and heap observations are retained. Raw selected timing samples are kept, including zero-valued samples. An empty begin/end calibration is retained after all observation phases; it is never subtracted to manufacture an operation cost.

## Components

| Counter | Operation actually observed |
|---|---|
| `collision` | Entire real collision function, including diagnostic overhead |
| `logicalCopy` | Initial spread of an eligible carrier into its working logical record |
| `firstSurvivorCopy` / `divergentSurvivorCopy` | The two actual survivor-state spreads |
| `canReuse` | Eligibility check for guarded same-carrier reset |
| `reset` / `normalize` | Explicit mutable state reset and shared logical normalization |
| `unpack` / `assign` | Sparse fallback and its original full record copy |
| `sameRoute` | Fast sufficient route/history equality comparison |
| `key` | Original canonical string route key |
| `mapCreate` / `mapGet` / `mapSet` | Actual Map operations, with key creation outside their own timer |
| `group` | Complete survivor grouping block, including nested operations |
| `contacts` | Real contact resolution, after the diagnostic opportunity scan |
| `hitHistoryAppend` | Original `(history || []).concat(id)` operation |
| `pack` | Original survivor packing operation |
| `contactOpportunityScan` | Extra diagnostic reads/classification and counters |

Timers sample every 64th call independently in each category. Counter-only controls execute the same wrappers and classification scans without per-call timing clocks. Wrappers and `try/finally` can inhibit inlining and alter object allocation behavior. Nested times overlap. Quantized clocks and periodic call patterns can bias sparse measurements. These results must not be treated as precise uninstrumented cost accounting or compared directly to native frame intervals.

## Empty-contact tails

Before each original resolver call, a read-only scan follows the same `t > bossTime` break and the same enemy `dead`, `charmed` and `damageEligible === false` checks. HP is not a shortcut for `dead`. A boss contact is considered impossible only if there is no current boss or `bossTime` is exactly `Infinity`; NaN is not reclassified.

The observer separately records single-round calls, logical calls, the first empty index of each multi-round carrier, and the number of remaining rounds at that point. It still invokes the original resolver for every round. It checks that a classified empty tail never becomes nonempty and that the observed empty-call count matches the sum of remaining rounds. These are frequency measurements for a possible future optimization; no work is skipped and no damage, critical flag, RNG draw or effect is combined.

## Verification

The focused test file retains an exact original source fixture and compares its collision state, ordered RNG/effects and pending-trajectory behavior against the served instrumentation. Eight scenarios and three seeds run with counters only, all calls timed, and one-in-64 timing, giving 72 differential comparisons. Separate tests cover clock-free counters, zero-duration timing, exact eligibility/boss-time conditions, reused carrier tails and source-drift rejection. The runner also checks component-accounting identities and HTTP/console/request failures.

The original full-copy diagnostic remains separate in `tools/profile-legal-components.mjs` and intentionally refuses the optimized reset path. Its older evidence must not be described as attribution of this candidate.
