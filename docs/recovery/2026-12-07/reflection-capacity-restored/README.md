# Reflections must not cancel accepted warnings

This investigation was reconstructed after the second workspace rollback. The
earlier local browser runs and captures did not survive and are **not** presented
here as retained evidence. New source-function evidence below is from the restored
committed base `5b0e084deea9051cf8b0b7637bb35f9fdfe0bad8`.

## Reproduced production failure

`unit-before.json` executes the actual production contact, hostile admission,
warning admission and warning update functions through the existing isolated
runtime harness. It does not copy these algorithms. One thousand Marshal contacts
make 200 returns due and fill all 150 hostile slots. Both orderings (warnings
accepted before saturation, or accepted afterward) record **two accepted warnings
and zero emitted warned shots**. Both warnings are marked fired and disappear.
The 50 unadmitted reflections were not separately recorded in that source.

`regression-before.txt` retains the fresh failing regression run: four failures
and two passes. The passing controls cover unsaturated every-fifth-hit cadence and
cancellation of a recycled warning source.

## Focused repair

The existing escape-lane rule permits at most two concurrent threatened lanes.
Unwarned projectiles now stop at 148 of the existing 150 physical slots, leaving
room to fulfil that pair of visible warnings. A new warning also reserves actual
available capacity before it is shown. Each warned projectile consumes its own
reservation while preserving the other accepted warning's slot.

An accepted warning is marked fired only after actual emission (or explicit
source invalidation). An unexpected full pool keeps it visible and retries;
separate counters report unique delayed warnings, admission attempts and maximum
delay. Its urgency rendering remains clamped while a retry is pending.

Marshal returns retain their existing fifth-hit cadence, damage, origin and
velocity. Refused returns receive an explicit capacity-rejection counter and no
false launch flash. The total physical hostile cap remains 150. **This is a
priority/admission repair, not a claim that every due reflection is delivered.**
The lower unwarned admission limit is a small real pressure change and must be
included in subsequent balance controls.

`burst()` uses the shared gameplay RNG and its draw count depends on available
particle capacity. Removing a refused return's false launch flash can therefore
also change later seeded outcomes. This repair makes **no RNG-parity claim**.
Retaining invisible particles or arbitrary dummy random draws would not establish
whole-run parity. Fresh matched controls must measure the complete repaired
behavior. Production compaction retains warnings solely while `!warning.fired`,
so an expired-but-unfired capacity retry remains allocated and visible.

## Verification status

The six new production-function regressions and the existing 27 projectile
runtime regressions pass (33 total). They cover both saturation orderings, a
deliberately injected reservation violation and exact retry, admission before a
visible promise, unchanged low-pressure reflection behavior, and source reuse.
`full-unit-after.txt` retains the full production-suite result: **200/200 pass**.
The unchanged probe's `unit-after.json`, from committed runtime `bdaa113`, records
200 returns due, 148 emitted, 52 explicitly rejected, and both accepted warnings
actually firing in each ordering. It reaches the same total physical cap of 150.

**Real-browser repetition and visual inspection remain pending for this restored
source.** No performance, natural gameplay or release-acceptance claim is made.
The existing failed original 30-run balance pilot remains failed; a fresh pilot
must use the repaired coherent runtime and preserve its original policies and
thresholds.
