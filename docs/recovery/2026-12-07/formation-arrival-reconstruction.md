# Formation entry candidate after executor rollback

This source is reconstructed from the retained design on restored base
`6770033cc14841563d5e989c01ed922362085eb9`. The earlier before/after browser
evidence and exact old commits were absent locally after rollback. Historical
numbers from that lost comparison are not presented as new test results.

## Cause and proposed behavior

`spawnFormation` previously admitted up to 84 actors into a two-file column with
0.029 world-depth row spacing. Its tail could start almost 1.2 world units behind
the horizon. Those actors occupied the active cap while fully transparent and
could keep a nominally finished wave open long after its spawn schedule ended.

The candidate bounds the number of rows in each newly emitted pulse by six
seconds of the slowest possible unimpeded approach in that pulse. The bound uses
the actual wave speed, all eligible enemy speed variants, the 0.97 minimum speed
roll, demolition's 0.85 lurch factor, and the existing swarm multiplier. It
retains the formation's lanes, columns, spacing, and lane stagger. Existing and
already emitted actors are never moved, removed, or killed to clear a wave.

Six seconds is an entry budget, not a complete-visibility or wave-clear promise.
Regular refill stops five seconds before the scheduled boundary, so an ordinary
last pulse's tail reaches world Y=0 no later than approximately boundary+1 under
unimpeded marching. Full opacity occurs farther onto the field, and body/HUD
clearance, status effects, steering, HP, and actual kills still matter. Scripted
surges retain their existing event schedule. No invulnerability or forced clear
is added.

Fewer actors can be emitted in an individual long pulse. Existing active-target
refill may compensate with later pulses, but equal total pressure is **not**
assumed. This is a pacing and balance candidate requiring a fresh original-policy
pilot after the visibility and boss-entry changes are combined. Boss health and
the production difficulty curves are unchanged in this branch.

## Optional measurement

Call QA `auditWaves(true)` before `reset()`, then read `waveMetrics()`. It consumes
no RNG and changes no steering, timers, damage, or actor state. Ordinary gameplay
leaves it disabled. Each wave records its exact formation pulse times/counts,
requested count, lanes, columns, row gap, enemy ID range, and active population
before emission. A separate exact total includes other real spawns such as
split children. The normal-wave total and clear timestamp are captured before
the boss or Armory transition.

Peak counts observe live uncharmed enemies during the existing collision-index
loop: active, positive depth, fully opaque, whole collision hull clear of the
HUD/viewport edges, and eligible for damage. Eligibility uses the visibility
reviewer's `damageEligible` flag when available. Geometric body clearance does
not prove that every actor is readable through other actors or effects; genuine
screenshots and motion still require review. Pulse history is bounded to 128
entries with an explicit truncation counter. Boss escort pulses are retained in
raw history and can be separated by the normal-wave clear timestamp.

## Regression method

`tests/runtime-formations.test.mjs` executes the actual production spawning
functions and `TYPE_STATS`, using the actual core wave configuration. It checks
the long column, three difficulties and four wave ages across all formations,
unchanged actor/RNG output with telemetry enabled, and a full 220-actor pool.
The old revision can be reproduced with
`BLASTLINE_FORMATION_REVISION=6770033 node --test tests/runtime-formations.test.mjs`.
The restored candidate's execution output is retained alongside this document.
