# Timed mechanic browser fixtures

`tools/mechanics-browser-validation.mjs` contains 16 explicit fixture checks:
eight mechanics at both 390×844 and 1365×768. It snapshots unchanged production
code and assets before launching Chromium, records source/harness hashes and
whether those bytes match the Git revision, retains raw observations even when
an assertion fails, and saves genuine screenshots. A result can pass only when
all 16 checks pass without browser/network errors on an exact source snapshot.

The fixture setup deliberately controls enemy positions, health, firing and
wave time to isolate rare transitions. Combat runs through the real fixed-step
update and collision code. Pause, resume, armory Continue and Retry use actual
browser DOM controls. This evidence must remain labeled as mechanic fixtures;
it cannot replace natural human-rate play, the 500-run balance matrix, a visual
quality assessment, or a performance benchmark.

Coverage:

- Frost: a real hit applies tier-three slow; measure actual enemy travel before
  and after its 1.6 combat-second lifetime, including a real paused interval.
- Taming: seeded hits perform actual conversion, with at most four allies at
  tier three; allies hold position and deal actual damage, then expire after
  eight combat seconds without a kill reward. A separate setup verifies that a
  living ally does not block wave clear. The long sweep used to trigger several
  first-hit attempts is an explicit collision fixture, not a legal weapon build.
- Warden: actual hit damage inside/outside the aura, multiple wardens, a dead
  source, a Warden target, and the stronger elite aura.
- Swarmer/transport: an actual lethal hit produces exactly two/four live grunt
  children at the death location, without repeated spawns or rewards.
- Plating: real damage consumes plates, which regenerate after twenty active
  seconds; pause cannot advance the timer.
- Reserves: actual lethal damage consumes one reserve, clears near threats,
  preserves the build, protects through the paused recovery countdown, and then
  permits Game Over. Real Retry and reload verify clean run state while the
  approved profile survives.
- Logistics: actual wave clear and a real projectile boss kill award the
  correct interest once per event; modal time and later update calls cannot
  repeat either payout.

Run only after coordinating the shared browser/CPU window:

```sh
BLASTLINE_ROOT=/absolute/path/to/candidate \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium \
node tools/mechanics-browser-validation.mjs --output /new/evidence/directory
```

Preparation checkpoint: syntax and whitespace checks passed; browser execution
is still pending. No mechanic is marked browser-verified by this document.
