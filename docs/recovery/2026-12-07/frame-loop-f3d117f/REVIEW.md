# Fixed-step loop loses combat time below 60 Hz

## Reproduction and root cause

The actual production `loop()`, `update()`, `advancePlayerFire()` and projectile movement functions were executed with deterministic callback timestamps, hit-stop disabled, one harmless moving enemy, one harmless moving projectile and a held right key. Rendering, spawning, audio and collision responses were isolated. The held-input fixture uses movement speed 0.1 so reaching the rail cannot conceal a timing difference. This is actual scheduler/movement/cadence evidence, not a browser frame-rate benchmark or natural playtest.

Baseline runtime revision: `f3d117f8f43708a8996deae7a39aec7d26c1bbbf`. Source and harness hashes are retained in each JSON report. `before.json` is the original four-rate reproduction; `before-expanded.json` adds 144/120 Hz and input-to-motion observations. The baseline game source is identical in both. `after.json` records the local repair on that baseline, identified by its changed `src/game.js` SHA-256 rather than falsely claiming the unchanged Git revision contains it.

| Callback rate | Before: simulation seconds per 3 wall seconds | Before: due volleys | After: simulation seconds | After: due volleys |
| --- | ---: | ---: | ---: | ---: |
| 144 Hz | 2.983333 | 29 | 3.000000 | 29 |
| 120 Hz | 2.983333 | 29 | 3.000000 | 29 |
| 60 Hz | 2.983333 | 29 | 3.000000 | 29 |
| 30 Hz | 2.650000 | 26 | 3.000000 | 29 |
| 20 Hz | 2.000000 | 19 | 3.000000 | 29 |
| 10 Hz | 1.000000 | 9 | 3.000000 | 29 |

The old loop admitted at most two 1/60-second updates per callback and discarded any further whole-step backlog. This mathematically limited progression to one-third speed at 10 Hz. At 30 Hz, fractional round-off sometimes left a near-whole step; the next callback reached the two-step cap with another step pending and discarded it. The loss affected enemy movement, projectile trajectories, held-input steering, wave clocks and due fire cadence together. A positive `simulationAdvances` check alone did not establish real-time behavior.

For example, three seconds of right input moved the target to 0.298333 at 60 Hz, 0.265 at 30 Hz, 0.2 at 20 Hz and 0.1 at 10 Hz. After repair every rate sets it to 0.3 and moves the actual eased squad centre to 0.290556. The real projectile moves to x=0.12, y=0.68 and the enemy to y=0.13 at all six rates. The firing clock retains its existing exact-boundary convention; 29 volleys are due in every repaired sample. Projectile delivery/collision geometry is covered separately and was not changed here.

## Repair and fair return behavior

The existing 100 ms elapsed-time allowance now has the corresponding six fixed-step budget. Fractional time is preserved instead of clipping the total accumulator to 100 ms, and a one-nanosecond comparison tolerance absorbs binary round-off at a step boundary. Every callback still draws the complete scene. Hit-stop continues to scale elapsed game time; the physics step itself remains 1/60 second.

This is deliberately bounded. A foreground one-second blocking stall admits 100 ms of simulation, not a one-second teleport or a growing debt that bursts later. Intervals longer than 100 ms therefore still cannot sustain real-time combat; such performance remains a failure to fix and report. The normal visibility handler still clears held input and pauses immediately, returning to the tab does not auto-resume, and explicit Resume resets the wall-clock anchor. Away time is never charged to the player. A menu or Game Over transition stops the remaining catch-up updates immediately.

## Verification

Seven focused tests execute the actual production functions:

1. Equal real movement, input response and due-volley cadence at 144/120/60/30/20/10 Hz.
2. Irregular intervals between 7 and 100 ms, preserving fractions and the six-step ceiling.
3. A prior 8 ms remainder survives a subsequent six-step frame.
4. A one-second foreground stall has bounded catch-up and no later burst.
5. The actual visibility handler clears input, remains paused on return, and resumes without away-time advancement.
6. A state transition stops the current catch-up immediately.
7. Hit-stop retains fractional scaled time and the same fixed physics step.

Command: `node --test tests/runtime-loop.test.mjs` — seven pass. `node --check src/game.js` passes. The fixture does not replace the actual browser requirement; native browser confirmation and fresh full-duration stress/soak are pending at this source commit. The additional correct updates must be included in all subsequent performance samples, even if cadence becomes worse. No frame or entity threshold was relaxed.

Replay: `node tools/frame-loop-validation.mjs --output <new-report-path>` records current source hashes and whether they match the checkout revision. Never overwrite the historical before/after reports with a later source.
