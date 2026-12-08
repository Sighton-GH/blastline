# Isolated encounter pacing candidate

This branch starts from the preserved control
`3ab0e4b017b677d72ce3743ebb3d91053d4b1dfd`. It is an unaccepted runtime candidate;
source availability does not establish balance, natural play or performance.
The original control and its evidence remain unchanged.

The intended pacing changes cover three mechanics:

1. The first boss has a 3,000-HP base. Later bosses retain an independent
   6,000-HP chapter base and 2.4 chapter growth. Existing difficulty multipliers,
   resistance counters, phase health thresholds and immediate valid damage stay
   the same.
2. At the existing visible 45-second enrage, a boss still in health phase one
   can use the existing phase-two suppression and escort patterns. Health phase,
   warning duration, safe lanes, attack damage and cadence calculations are
   unchanged. Escalation produces ordinary enemies and real warned attacks;
   it does not end an encounter automatically or alter boss HP.
3. Existing named-elite events occur no later than the first third of their
   normal wave. The scheduling function consumes the same RNG draws in the same
   order. It changes no event selection/count, non-elite event time, actor stat,
   lane, spawn position or speed. Actual later gameplay RNG outcomes can change
   because an event now happens earlier; complete run parity is not claimed.

A companion correctness change retains a due named-elite event when the physical
actor pool is full. It retries after a slot opens, including during cleanup,
and prevents the wave from clearing ahead of that pending event. An already-due
elite receives the next free actor slot before the regular formation refill;
future events reserve no capacity. Capacity refusal
happens before RNG or spawn feedback. A successful event is removed exactly once.
The existing actor cap and stats stay unchanged. Global seeded outcomes can
change because previously omitted elites now exist and refused attempts no longer
consume a lane draw; only scheduling-function draw parity is claimed.

The existing late ordinary-enemy growth remains .50/.65/.80 after wave four for
Recruit/Veteran/Elite. The original ten policies, 300–600-second focused Veteran
window, difficulty ordering, dominance checks, opening-boss gate, full 500-job
coverage requirement and natural-play requirements remain unchanged. Historical
proxy modules and their frozen baseline assertions are not acceptance evidence.

The candidate needs source regressions, all-difficulty actual-runtime checks,
the unchanged 30-job pilot, subsequent full coverage and natural play before
any production integration decision. This document contains intended source
semantics, not a report that those checks have passed.
