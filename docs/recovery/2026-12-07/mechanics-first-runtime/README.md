# Timed mechanics: 16 real-browser fixture checks passed

**Exact production source:** `911f618ea44b23892b9e20c8ef263f4c6cb8f4b6`.
**Browser:** Chromium `156.0.8078.114`.
**Viewports:** 390×844 and 1365×768, DPR 1.

All 16 checks passed without browser, console or network errors. The immutable
runtime snapshot matched that Git tree and no source changed during the run.
`report.json` retains every observed state, source/harness identity, assertion
result and the names of 22 genuine screenshots. `runtime-manifest.json` records
all served asset/source hashes. The earlier preparation document explains setup
and scope; this is explicit deterministic fixture evidence, not natural play,
balance, physical-device, subjective enjoyment or performance acceptance.

| Mechanic | Measured result on both layouts |
| --- | --- |
| Frost | Real hit removes 1 HP and applies .67 movement factor. Actual half-second travel is .0335 world units instead of .05. Pause advances neither position nor combat time; movement returns to .1 units/second after the 1.6-second effect. |
| Taming | Seeded first hits convert four allies, respecting the tier-three cap. They remain stationary and remove 32 HP from actual hostile targets in 1.5 seconds. They survive the paused interval, then expire 8.0167 combat seconds after conversion, within one fixed step of eight seconds, with no kill reward. |
| Ally wave clear | A living allied unit remains visible while the completed wave enters the armory in one update. |
| Warden | A 10-power hit deals 10 outside the aura, 6.5 inside the standard aura, and 5 inside the elite aura. Multiple standard wardens do not stack; wardens and targets beside a dead warden receive the full 10. |
| Death children | A real Swarmer kill produces two grunts; transport produces four at its actual death position. Later updates do not repeat children, kills or points. |
| Plating | Six damage consumes both plates while preserving 14 troops. There is no regeneration at 19.8 active seconds or during pause; one plate exists at 20.05 seconds. |
| Reserve | Lethal damage spends one reserve, clears nearby threats, protects the recovered squad and retains its build. Paused recovery remains frozen. After protection expires, another lethal hit reaches Game Over. DOM Retry starts a clean run; reload starts at home with the approved profile retained. |
| Logistics | A 1,000-point bank at tier three receives 120 at clear. The boss-wave fixture receives that clear payout, then one actual killing hit's 2 points, then 134 interest and the normal boss reward. The cumulative interest is 254; modal time and repeated updates add none. |

The reviewer inspected the saved portrait Frost active/expired pair, landscape
Tamed allies, landscape transport spill, portrait reserve countdown and landscape
boss reward. Frost's tint disappears with the slow; the recovery countdown and
reward cards are readable and unobscured in those captures. The Taming fixture
intentionally stacks targets in a narrow column to exercise seeded first-hit
attempts, so its crowd layout is not a natural-combat readability assessment.
The remaining captures are retained for independent review and later candidate
comparison. No overall visual score is inferred from these fixtures.

Command, from the progression tooling checkout:

```sh
BLASTLINE_ROOT=/workspace/scratch/d24462a695cd/blastline \
BLASTLINE_CHROMIUM_PATH=/workspace/scratch/d24462a695cd/apt-state/chromium-runtime/usr/lib/chromium/chromium-headless-shell \
node tools/mechanics-browser-validation.mjs --output docs/recovery/2026-12-07/mechanics-first-runtime
```

Use a new output directory when repeating. This result predates the later queued
cohort correction and pending balance calibration; final integration still needs
its own regression replay.
