# Restored boss entry, rotation and initial warning rule

The execution-host rollback removed the prior boss-entry prototype and its browser artifacts. This repair is rebuilt from recovered source `6770033cc14841563d5e989c01ed922362085eb9`. Historical browser findings remain historical observations until fresh inspectable evidence is collected.

## Source changes

The whole marching hull is staged at full opacity below the actual visible HUD rectangles. Its conservative bounds include maximum lean, bob, sway and boot movement. Staging changes position only: existing boss health, resistance, phase and immediate damage eligibility remain unchanged; no invulnerability period is added.

A resize reframes an existing boss, including while paused. Resume re-evaluates the now-visible boss HUD after a shop or modal closes. The search cannot move the encounter backward. Current and previous depth are set together so a camera correction cannot produce a swept movement collision. HP, phase, attack timer, attack serial and resistance are preserved. An impossible layout retains an explicit `bodyClear:false` result rather than pretending a clipped endpoint is visible.

The existing 1.05-second first-warning timer now runs from visible spawn in every viewport. It no longer waits for world depth 0.725, because responsive staging otherwise gives different initial readiness on different layouts. Telegraph durations, projectile travel, later cadence, health and damage rules are unchanged. This is an intentional encounter pacing change and requires fresh balance controls; old hidden-approach balance outcomes cannot certify it.

## Verification and outstanding work

Six new regression tests exercise actual production boss pose and drawing rectangles, representative projected HUD geometry, actual reframe state preservation, non-monotonic clearance, impossible layouts and the real update function's first-warning time. Together with the existing scheduler/hit-stop tests, 17 focused checks pass.

Fresh locked Chromium runs remain required for all 11 viewports, their rotations, native pause/rotate/resume, rotated Reaper extrema, immediate damage and real warning/shot timing. The combat-banner rendering repair is separate and must be integrated before claiming unobscured presentation: the restored base still draws an entry card over the combat field. Browser evidence must include that actual canvas banner as an occluder.

No performance, natural-play, full-soak, or release acceptance claim follows from these unit checks. The full-duration performance matrix and fresh balance controls remain open.
