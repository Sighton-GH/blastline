# Callback-independent hit-stop integration

The six-step catch-up repair exposed a separate timing inconsistency in hit-stop. A single identical production `triggerHitStop(.08)` event still slowed game time more on slower callback schedules. This commit repairs that integration; it does not reduce rendered content or game work.

## Actual reproduction

`before.json` uses the clean runtime from `87067334fc940c69d1755d747cf8e14f685ca5d6`. The harness runs the actual trigger, loop, update, movement and fire-clock functions in a Node VM. Rendering, audio, spawning and collision responses are isolated. The event begins at the same time on every schedule. The reported integral includes both completed fixed physics steps and the retained sub-step fraction, so quantization cannot conceal the discrepancy.

The existing design is an 80 ms hold at 0.15 speed followed by a 120 ms linear recovery from 0.15 to 1. Over one wall second, the intended game-time integral is:

`0.08 × 0.15 + 0.12 × (0.15 + 1) / 2 + 0.8 = 0.881 seconds`.

| Callback rate | Before: integrated game seconds | After: integrated game seconds |
| --- | ---: | ---: |
| 144 Hz | 0.875181 | 0.881000 |
| 120 Hz | 0.874566 | 0.881000 |
| 60 Hz | 0.870926 | 0.881000 |
| 30 Hz | 0.848889 | 0.881000 |
| 20 Hz | 0.840625 | 0.881000 |
| 10 Hz | 0.815833 | 0.881000 |

The prior implementation applied one sampled scale to the whole callback, even when the hold ended inside it, and then left-sampled the recovery ramp. It could also make hold/ease timers negative. This prolonged the effect by a callback-dependent amount and changed actual enemy travel, projectile travel, held-key response and due volleys.

`after.json` records the repair's exact source hashes and explicitly marks `runtimeMatchesRevision: false` because the recorded Git parent is the pre-repair commit. Every callback rate now has the same movement and due-volley results, the intended 0.881-second integral, and hold/ease timers ending at zero.

## Repair

`consumeHitStopTime()` accepts the loop's already bounded, finite elapsed seconds. It consumes the remaining hold, integrates the linear recovery using the exact trapezoid area, and returns any remaining time at normal speed. It returns a number and allocates no per-frame arrays or objects. The existing hold durations, 0.15 scale, 0.12-second linear recovery, reduced-motion opt-out, six-step catch-up budget and 100 ms foreground-stall allowance remain in effect.

An event triggered inside a physics update still begins affecting the next callback, as before. This change establishes equal integration for equal externally timed events; it does not claim that different coarse callback schedules expose every in-frame gameplay event at an identical presentation instant.

## Tests and remaining verification

`node --test tests/runtime-loop.test.mjs` passes all eleven focused tests: the seven scheduler regressions plus equal hit-stop integration at six callback rates, crossing hold/recovery/ordinary boundaries, irregular intervals with a retrigger during recovery, and the existing reduced-motion behavior. `node --check src/game.js` passes.

The boundary tests verify that a callback can finish the hold and enter recovery without losing or duplicating time, and that a callback finishing recovery includes its ordinary-time remainder. Retriggering deliberately restarts the specified hold and full recovery according to the existing production trigger. The reduced-motion preference admits ordinary time without starting either timer.

Native browser confirmation and the complete stress/soak matrix remain pending at this commit. These VM results are not frame-performance evidence or a substitute for natural gameplay. The corrected amount of simulation work must remain in subsequent measurements.

Replay: `node tools/hit-stop-validation.mjs --output <new-report-path>`. Keep the historical reports intact and retain the new candidate's source hashes.
