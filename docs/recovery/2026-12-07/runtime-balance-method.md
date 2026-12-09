# Actual-runtime policy validation

`tools/runtime-balance-validation.mjs` launches the production game's unchanged
JavaScript in Chromium. Its own local server snapshots all executable files and
image assets at startup so concurrent edits cannot mix revisions between runs. Each
evidence directory records the revision, tracked working-tree status, source
hashes, harness hash, browser, hardware, parameters, incremental per-run results,
and the final summary. Existing evidence is never overwritten.

Run after a clean install and Chromium installation:

```sh
node tools/runtime-balance-validation.mjs
```

For this recovery environment, `BLASTLINE_ROOT` can select an integration
checkout and `BLASTLINE_CHROMIUM_PATH` can select the installed Chromium binary.
Those overrides do not modify game code. The default command performs 500 runs:

1. One hundred distinct environment seeds on each of Recruit, Veteran, and
   Elite. Ten policies cycle through those seeds: balanced, damage-focused,
   ordnance, spread/ricochet, critical/pierce, defensive, elemental, economy,
   random, and deliberately weak. These are deterministic strategy heuristics;
   their performance should be compared with natural play.
2. Two hundred random-order searches: twenty fixed purchase orders play the
   same ten additional Veteran environment seeds. Every run records both the
   environment seed and purchase-order seed. This supports matched-seed
   comparisons instead of attributing an easy random wave to a strong build.

Before the main matrix, the harness repeats a seed with a different pooled run
between repeats and compares the complete outcome/timeline. Any changed result
fails the technical gate. The main runs step the real game update at 60 Hz;
steering decisions occur every 0.5 combat seconds. Steering changes only the
ordinary movement target, preserving live interpolation. Purchases and free
rewards click current enabled DOM cards and continue buttons. The harness never
sets combat stats, wave, protection, currency, reserves, or player position. New
browser contexts start without profile upgrades; banked salvage is not spent.
An entire run executes inside one browser evaluation, including all 0.5-second
decisions and modal transitions; it does not make an IPC call for each update.
When available, the final read-only projectile audit retains due/completed/
cancelled logical volleys, remaining debt, peak work and delivery lag. Earlier
snapshots without packet telemetry report `firing: null`; they are not assigned
invented zero-debt results. This read occurs once at run end and does not change
firing, movement or test speed.

Each run ends at actual Game Over or at the 900-combat-second observation limit.
A limit finish is recorded as censored, never as a death or success. Full
acceptance requires at least 100 seeds per difficulty and 200 search runs, no
runtime errors or invalid state, and the current design gates:

- Every focused Veteran policy has median survival of 300–600 combat seconds,
  at median waves 9–18, without censored runs.
- Recruit median survival is at least Veteran, which is at least Elite.
- At least three focused archetypes are within 20% of the focused-policy median.
- No focused archetype exceeds that median by more than 15%.
- No searched purchase order wins more than 30% of the matched environment
  seeds. Longest survival determines the winner; exact ties split one win.
- The sampled Veteran opening-boss median is 10–20 combat seconds, and every
  completed sampled opening boss fired at least one real telegraphed shot.

The boss aggregate is a screening gate, not permission to dismiss individual
overlong or trivial encounters. Every retained fight includes phase durations,
actual applied damage, hit totals, warnings and real shots. Outliers still need
root-cause and natural-play review even if the median is in range.

Current medians use the conventional average of the two middle values for an
even sample count. Earlier preserved diagnostic files used the upper middle
value; those files have not been overwritten or presented as full acceptance.
Technical success additionally requires all snapshotted runtime bytes to match
the recorded Git tree. Full balance success requires technical success as well
as coverage and every design gate.

The default command fails when either technical or balance gates fail. A
`--pilot` command permits reduced diagnostic coverage to finish with a successful
process exit when its technical checks pass, while still recording failed or
unmet balance gates. Pilot output is never release acceptance.

Useful diagnostic parameters include `--seeds 10 --random-search 0 --pilot`,
`--difficulties veteran`, `--workers 1`, `--seconds 900`, and `--output <new-path>`.
For a direct matched-seed policy comparison, `--seed-start 7 --seeds 1
--policies elemental,elementalCounter --cross-policies --difficulties veteran
--random-search 0 --seconds 180 --pilot` runs both policies on seed 7.
`elementalCounter` retains Shock/Frost as its intended identity but invests in
Damage/Pierce before the announced first armored boss; the original greedy
elemental policy and its failure evidence remain unchanged. Custom-policy
diagnostics cannot satisfy full coverage unless all ten standard policies are
included. Policy and game hashes distinguish every comparison.
The additional `elementalPrepared` diagnostic preserves the original four-line
plan (Shock, Frost, Multishot, Damage) and only changes the first two armory
visits to invest in Damage before the first boss. This separates purchase timing
within that identity from the counter-aware policy's Pierce substitution.
Do not reduce duration, required seed coverage, or thresholds in order to turn a
failure into a pass. Worker concurrency must not overlap isolated performance
measurement. Even a passing full matrix is accelerated policy evidence only;
natural human-rate gameplay, real inputs, screenshot/motion review, frame pacing,
stress, soak, and subjective quality remain independent recovery gates.

Long matrices support a cooperative performance window: atomically replace the
output directory's `control.json` with `{"paused":true}`. Workers finish their
current measured run, freeze the page lifecycle so rendering also stops, and
report `paused` in `status.json`. Wait until all workers are paused or complete
before taking an isolated measurement. Restore `{"paused":false}` to continue.
The next run still begins with a fresh ordinary run reset and receives no added
game time or resources from the pause.

## Live human-rate browser runs

`tools/human-rate-gameplay-validation.mjs` exercises the complementary live path:

```sh
node tools/human-rate-gameplay-validation.mjs
```

The default is nine complete runs: three builds per difficulty, using keyboard,
mouse, and mobile touch respectively. Each run gets a fresh browser context and
starts by clicking the real difficulty and Deploy buttons. It uses live
`requestAnimationFrame` without clock acceleration, protection, stat changes,
forced waves, or pause injection. The QA API is read only in this runner. Keyboard
uses actual keydown/up, mouse uses browser pointer motion, and touch uses Chromium
native touch gestures. Shops and rewards use real Playwright DOM clicks with
short reading delays. Game Over is followed by a real Retry, pause, and return to
home check. Shared `runtime-policy.mjs` keeps the decision rules consistent with
the accelerated simulation while preserving the differences between input modes.

Results distinguish real wall time from combat time and retain each control
decision, state transition, legal purchase, screenshot, error, and final state.
A 1,200-wall-second limit records an unfinished run as censored. Native touch is
browser emulation on this host, not evidence from a physical mobile device.
Scripted human-rate play is not a claim that a human reviewer played the game.

CDP records genuine game frames throughout each run. A local `ffmpeg` installation
encodes them with their actual observed intervals into `full-run.mp4`, retaining
the frame timestamp ledger. One-pixel padding may be added for the encoder's even
dimension requirement. No frames are generated, repainted, or substituted.
Successfully encoded raw JPEG intermediates are removed; unencoded frames remain
available when encoding fails. The video is silent: this is motion evidence, not
an audio-quality assertion. Screenshot and video overhead also means its frame
observations must not replace isolated performance acceptance.

For harness checks, use a new evidence path with, for example,
`--difficulties veteran --policies balanced --inputs touch --seconds 35 --smoke`.
The explicit smoke flag permits incomplete coverage in the process exit status;
the output continues to mark the run censored and acceptance incomplete. Default
full coverage requires at least three completed runs per difficulty and all three
input methods. Every saved video and representative screenshot still needs an
independent visual and gameplay review before being accepted.
