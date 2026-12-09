# Independent queued roster review

Candidate `101af73b600e23d114bd10a10fa9f906f5a7f444` fixes the first
reinforcement/representation clamp, but a second review found that a real paid
Veteranize transition still cancels already-due ordinary work even when nobody
died. The source/probe hashes and full observations are retained here.

`tools/queued-roster-probe.mjs` executes the actual `fireBurst` and
`drainPlayerVolley` functions through the existing isolated runtime helper. It
uses production `purchaseUpgrade` for successful legal purchases and
`applyTroopDamage` for casualty changes. World/FX dependencies are stubbed; this
is not browser, natural-play or performance evidence.

Each case runs with a completely blocked physical pool, a partly emitted volley,
and a stat snapshot whose delivery starts after the change. The corrected
fixture reports 9 of 15 cases passing:

| Transition | Expected old output | Observed candidate output |
| --- | --- | --- |
| 71 total / 69 veterans → +8 reinforcement | 140 body-rounds, 146.9 damage | Preserved in all three modes |
| 120 total / 40 veterans, density 4 → 0 | 160 body-rounds, 164 damage | Preserved in all three modes |
| 20 total / 10 veterans → 8 ordinary casualties | Surviving output plus rounds already emitted before the loss | Correct in all three modes; partly emitted prefix remains unchanged |
| 20 ordinary → paid Veteranize → 19 total / 1 veteran | 20 old ordinary body-rounds and damage | 19 when blocked/deferred; 19.15 after three rounds already emitted |
| 6 total / 4 veterans → paid Veteranize → 5 total / 5 veterans | 10 old body-rounds, 10.4 old damage | 9 body-rounds, 9.4 damage in all three modes |

Training combines the two soldiers' weapon capacity; it is not a casualty. New
veteran damage and additional barrel behavior must apply only to newly due work,
while the already-due ordinary rounds retain their old stats. Existing rounds
must never be reset or credited twice. Reinforcements must also not restore
work retired by an earlier real casualty. The projectile reviewer is preparing
event-aware cohort accounting for those transitions; `101af73` is not accepted
on its own.

## Fixture correction retained openly

`before-101af73.json` and `initial-probe.mjs.fixture` preserve the first probe.
Its muzzle check incorrectly compared rounds emitted *before* a transition to
the roster *after* it, causing two extra false muzzle flags. The corrected probe
checks each origin against the roster at its own emission time;
`before-101af73-corrected-fixture.json` records that correction. The six actual
training-output failures are unchanged. No measured output or expected training
strength was adjusted to remove those failures.

When event hooks are added to production, an extended probe must execute those
actual hooks. Assigning a new fixture player object without the event is no
longer sufficient to test an event-aware model. Keep this original witness and
identify the revised harness separately.

## Corrected cohort candidate

The unchanged corrected-muzzle probe passes all 15 cases at
`2f46a704438aebc59d7dbe97aae86109571c2d8f`, following `101af73`.
`after-2f46a70.json` retains its exact source and probe hashes. The ordinary
20-round and final-pair 10-round volleys now retain their old output through a
real Veteranize purchase, including previously emitted prefixes. Boat, density
and casualty cases remain correct, with coherent muzzles at each emission.

Source review confirms that ordinary output transferred by training is retained
in a separate converted-veteran share. Real ordinary/veteran losses reduce the
corresponding outstanding shares; additions cannot restore them. Production
purchase, free reward, damage, gate and boat paths notify the queue immediately.
A roster revision separates newly due work after a loss/addition sequence from
the damaged older cohort even when the current totals happen to match again.
Each pending volley receives its own body-state copy, while immutable old weapon
stats remain separate.

The integration unit run also executes the candidate's actual purchase, damage
and boat hooks, including later losses of converted veterans and partly emitted
volleys. Its missing presentation-stub failure and subsequent all-156-pass
result are preserved separately in `queued-roster-integration/`; no assertion or
production behavior was changed for that compatibility fix. Those checks close
the reproduced local roster failures. A combined actual-runtime policy pilot is
still required before accepting the proposed balance calibration.
