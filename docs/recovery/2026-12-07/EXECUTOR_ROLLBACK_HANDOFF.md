# Recovery checkpoint after execution-host rollback

This is an unfinished development checkpoint, not release acceptance. The complete CODEX_BLASTLINE_RECOVERY_MANDATE.md remains the acceptance contract.

## Confirmed remote state

- Main remains f213a7b865536c5a87d68ae894424de8d2d071de.
- The recovery branch checkpoint c8ee8493b4d466b0c01b2fd699576534bce358db preserves source, tests and tools corresponding to formerly local 6b3e4ce81227ff9516f65310d26039532fa55ea0. The recorded unit result at that checkpoint was 174/174.
- That source includes ordered projectile packet resolution, queued-roster repairs, body-aligned ricochet aim, bounded saved records/readable counters, fixed simulation-clock admission and frame-rate-independent hit-stop.
- Large evidence binaries were not all included. Some large textual reports were also excluded from the source checkpoint. Do not infer that every linked evidence file is remotely present.

The host subsequently disconnected and restored an older filesystem snapshot. The last pre-disconnection root HEAD was 5cf8620; the restored root is d666e5581d8302188c7f341f71514c0954dd53dc. Later local commits and evidence directories listed below are now absent from the restored Git object database. Their source must be recovered or reconstructed, and rebuilt code must be tested again.

## Production artwork preserved separately

This checkpoint references the already-uploaded original asphalt runtime asset:

- assets/blastline/environment/asphalt-fine-v2.webp
- 1254 by 1254 RGB WebP, 477,788 bytes.
- Git blob efe96c321821288955f39c2b307f37f6993ee32c.
- SHA-256 038bc6b2291a96187653de07a6956d0898685a5956bb14c7f0828a871c686d69.
- Generated specifically for BLASTLINE, then inspected and optimized.
- The older checkpoint runtime does not yet consume this asset. The later material integration and its source master are absent locally after rollback.

The original material repair used a projected row-sampled texture inside the static environment cache, continuous warm road markings, wheel wear and curb contact shading. Actual paired images were inspected before the outage. An independent reviewer raised only the inspected material subset from 2.4 to approximately 3.4/5, still below acceptance. Later softening of a clipped elliptical muzzle-light overlay had not received browser review.

## Later work that must be restored and revalidated

### Boss staging and responsive layout

Historical baseline 0ca8cba reproduced first projectile damage while the boss was only about 30% opaque; three of four tested layouts also placed its body behind HUD. Repair 0f6269d staged the actual boss fully visible below measured HUD without immunity or HP changes. Its four-viewport native replay showed opaque, clear bodies at spawn and first hit, with zero script/request errors.

A separate layout baseline at b7132a0 completed 176 checks:164 passed, 12 failed. Initial spawns and 99 Reaper pose fixtures were clear, but early rotation and pause/rotate/resume hid the boss in six portrait-origin layouts. The first attempted layout run had a stale-resize fixture race; its pause subset was explicitly rejected.

Repair 3b659b0 reframed an existing boss forward only after resize/resume, preserved encounter state, reset current and previous depth together, and started the existing 1.05-second first-warning countdown from visible spawn on all layouts.179 units passed before a later render-only change. Browser verification of rotation and uniform warning timing had not completed. This staging changes pacing; prior balance outcomes cannot certify it.

Also pending: ground shadows while steering, fixed-ground enemy shadows, canvas announcement placement, and genuine motion inspection of the softened squad light.

### Ordinary enemies and gate interface

Missing source sequence 81f474b, fb16a54, 035edf8 added full collision-body/HUD visibility eligibility, full opacity at the existing engagement floor, full production gate effects in a compact read-only choice panel, and a conditional layout for the existing Frenzy/combo badges.

A historical four-viewport native replay recorded 361 lethal deaths at full opacity with HUD-clear collision-body bounds.359 had live render samples; two spawned descendants died between callbacks. This does not prove satisfactory birth/death presentation for those two or alpha-pixel visibility of every sprite.

The compact panel initially passed 36 checks. An expanded witness using real kills to activate combo reproduced two failures in 40 checks when Frenzy and combo were also active.035edf8 corrected the CSS, but its after replay never started. All later source objects and complete evidence are absent from the restored snapshot. The surviving earlier baseline directory is partial and must not be represented as complete.

### Progression and resumable runtime cohorts

The completed historical 30-run pilot at 36f7cc8 produced 30 real GameOvers and no technical errors, but failed duration/boss pacing criteria. Veteran Power lasted 622.5 seconds and an original-policy elemental boss fight lasted 66.367 seconds. The full 500-run matrix was not run.

Cleanup investigation found both deeply faded formation rows and a center-only test policy leaving a side Bulwark alive. Native steering killed the 42 HP Bulwark in 0.616667 combat seconds and opened the normal Armory; no homing change was warranted.

Missing formation prototype 6e37ac2/574330f capped fully faded approach time at six seconds while retaining every row/actor. One matched seed reduced wave-five clear 77.4 to 28.617 seconds but increased emitted and exposed pressure; later RNG diverged. This is not multi-seed balance acceptance. Keep the provisional 6,000 boss-HP control while testing the combined formation, visibility and visible-boss changes.

Missing resume implementation 02e9398 validated source/revision/policy/harness/parameters and preserved raw rows. Its historical six-job uninterrupted versus 2 + 4 fresh-browser resume proof matched all gameplay outcomes, excluding process-memory measurements. Short censored jobs deliberately did not pass balance acceptance. Reconstruct and repeat before relying on resume.

### Timing and performance

Historical native timing replay 19c1fea completed 42 checks with zero errors, including 10 Hz/30 Hz callback delivery, actual keyboard controls and pause/resume. Hit-stop subtracts 0.119 simulation seconds per complete effect independent of callback frequency. The surviving remote source contains the repaired clock; later complete native evidence must be regenerated.

Dense performance remains FAILING. A retained legal-pressure sample had approximately 83.2 ms p95 at 4x CPU slowdown and 70.3% of intervals over 50 ms. Other full-fidelity short samples were around 66-100 ms. The software Canvas raster/finalization cost is an observed bottleneck, not a waiver.

An isolated six-case moving-water experiment showed no persuasive benefit; no water degradation was accepted. Historical recorded canvas finalization was about 35-40 ms across controls/variants. Current complete 60-second stress fixtures and five-minute soak have not completed. Do not weaken the16.7ms normal,33.3ms4x,under1%over 50 ms,or15%heap-growth gates.

## Publication blocker

Automatic approval review rejected publishing this existing screenshot blob:

docs/visual-audit/recovery-2026-12-07/combat-2026-12-07T21-20-21-963Z-5ec8fa7be6fd/landscape-massive-motion-01.webp

Git blob a29b362f06fbb458f35d0585f6c128d1fdaf6302; 136,734 bytes.

The retained rejection said no end-user text authorized publishing this repository-derived evidence artifact to that destination. The user had broadly authorized repository evidence, but the automatic rejection was not bypassed. No alternate upload transport was attempted. The original wrapper described a SHA verification failure because no structured SHA was returned; no differing returned SHA was actually observed. The full first raw response was not retained.

94 unique original blobs had been verified before rollback; the restored local progress file contains 90. Do not blindly resume from the rolled-back counter or retry the rejected artifact. The blocker record itself was lost in rollback; this document preserves the substantive handoff.

## Remaining acceptance and repository work

- Reconstruct missing repairs, retain failures, and validate the exact combined source.
- Complete responsive, browser-engine, keyboard/mouse/touch and natural gameplay coverage.
- Inspect ordered projectile and descendant birth/death motion, and resolve hostile reflection capacity/fire-delivery latency.
- Complete the unchanged 30-run control, required 500-run balance matrix, stress and soak.
- Improve the failing visual scorecard; the critical floor is 4/5 and overall threshold 4.2/5. Animation and actual audio listening remain unverified.
- Preserve unique historical branch work, create verified remote archives, then remove obsolete branches. No original branch deletion or remote archive creation was completed.
- Integrate only useful validated work onto main and verify exact deployed bytes.
- Never substitute short smoke tests, frozen captures or unit passes for these release gates.
