# Native legal advanced-build attribution

`tools/profile-legal-combat.mjs` profiles the actual unmodified production
runtime. It is a diagnostic following the failed full legal-build stress gate,
not an alternate acceptance gate. It imports the runtime's production core and
`makeLegalAdvancedBuild`, purchases the four lines through their real rules,
and applies the same explicit stress-population/protection/Frenzy overrides as
the full validator. This is a funded QA workload, not a naturally acquired run.

The runner acquires the shared browser lock, verifies exact committed runtime
bytes, serves an immutable snapshot, and records source/tool/fixture hashes.
It opens the ordinary Play control so audio follows the real path. Chromium
uses the same launch configuration; no GPU or rendering flags change.

Fresh 1× and 4× CPU cases each warm through **six actual combat seconds using
the native loop**, with a visible failure if a 90-second wall bound expires.
The warmup's clocks are retained. No `advance`, `freeze`, hidden scene update,
draw suppression or source replacement is used. An unloaded timeout may not
be described as a successful loaded profile.

For each case, separate segments collect eight seconds of external rAF/full
background-draw cadence, five seconds of 1 ms CPU sampling, and four seconds
of Chrome main/raster/compositor trace. CPU and trace collection are excluded
from the cadence sample. Actual durations and simulation progression remain
available at every phase boundary. The two rate cases can reach different
combat states during their later segments; this is attribution in a running
game, not a paired frozen-state speed comparison.

The existing QA audit is read only at phase boundaries, outside timed/profiled
segments. Compact snapshots retain physical packet multiplicities, due/started/
completed volley counts, outstanding debt, pending trajectories, logical round
and collision-work peaks, all recorded delivery delays, hostile capacity and
entity/build/audio counts. Original raw CPU/trace evidence is saved alongside
self/inclusive functions and full call-stack analyses. Inclusive durations
overlap and may not be summed; CPU sample weights under throttling are not
unthrottled function costs.

```sh
BLASTLINE_PROFILE_ROOT=/absolute/path/to/committed/checkout \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/profile-legal-combat.mjs
```

Reports are checkpointed before and after each phase. Final actual screenshots
are taken after measurements, with throttling reset, and are labelled as the
post-profile state. Collection success means source/fixture/instrumentation
checks succeeded; it does not imply frame-time, gameplay, balance, memory or
release acceptance.

For a short attribution-only follow-up, use `--cpu-only --rates=1` (or select
`--rates=4` / `--rates=1,4`). CPU-only mode retains the real six-combat-second
warmup and five-second native CPU sample but installs no frame probe and runs
neither cadence nor trace phases. It makes no frame-time claim. Mode/rates,
actual profile start/end times and all phase-boundary counters remain recorded.

## Paired candidate follow-up

`tools/profile-legal-pair.mjs` compares two explicit committed refs through fresh
immutable Git archives. The baseline defaults to `7d6e27a`; the candidate must
be supplied. The runner records every runtime file's identity, both fixture
hashes and the complete runtime diff, and rejects differing legal-build fixture
bytes. It runs separate baseline/candidate/candidate/baseline blocks at 1× and
4×, with six actual combat seconds of native warmup and an eight-second sample
in every fresh context. All layers, audio, simulation and logical rounds remain
enabled. Counterpart revisions, raw callback/draw times, actual clock progress,
physical packet multiplicities, pending debt and delay counts are retained.

```sh
BLASTLINE_PROFILE_ROOT=/absolute/path/to/repository \
BLASTLINE_BASELINE_REF=7d6e27a \
BLASTLINE_CANDIDATE_REF=COMMITTED_CANDIDATE \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/profile-legal-pair.mjs
```

This deliberately follows actual native progression; counterpart samples can
evolve to different states as their callback timing differs. It is neither a
frozen-state comparison nor a substitute for exact logical-outcome tests or the
full 60-second stress/five-minute soak gate. A warmup that exceeds its wall bound
remains an explicit collection failure. The shared flock serializes all browser
work; allow roughly three to four minutes for the complete two-rate comparison.
