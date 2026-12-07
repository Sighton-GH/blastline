# Cohort integration check

The isolated tuning worktree combined root `01ad58f` with the two roster
corrections (`101af73`, `2f46a70`) as `e90b0da`. The first full unit run produced
153 passes and three fixture errors. The actual event-hook regressions reached
root's newer `damageSquad` presentation call, but the candidate branch's
isolated world/FX harness did not define `addCombatFloater`.

`missing-fx-stub-before.txt` preserves a focused reproduction of all three
ReferenceErrors. Adding the missing presentation-only no-op made all 156 tests
pass, including actual training/damage/boat event hooks, converted-veteran
casualties, partial volleys and fresh debt after a roster is rebuilt.
`unit-after.txt` is that complete output. No production behavior, test assertion
or acceptance threshold changed for this harness compatibility fix.

The projectile reviewer independently committed the same stub as `0e0570b`;
that commit was used instead of creating a duplicate implementation. The
subsequent visible-body ricochet correction (`1d92dad`) is also incorporated
before the next balance pilot; its distinct browser evidence is maintained by
the projectile workstream. The 156-test output above specifically precedes that
additional ricochet change and is not mislabeled as its final test count.
