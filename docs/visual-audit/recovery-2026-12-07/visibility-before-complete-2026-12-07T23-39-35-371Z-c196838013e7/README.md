# Complete visibility/readability baseline

Exact source: `c196838013e7` (production runtime identical to `4bd234d`).
Runtime manifest SHA-256:
`b74bb4abeccb75f5127cde85b31fa5f24aaaa845cf595494e45846a6806ac5c0`.
The snapshot matches the Git tree and no runtime files changed during capture.
All four viewport observations completed with zero page errors and zero failed
requests. This is a successful reproduction of defects, **not an acceptance pass**.

The tool is `tools/recovery-visibility-browser.mjs`. Native Deploy starts the
unmodified combat loop at a reproducible seed (`Date.now` fixed only). There is
no accelerated stepping, steering advantage, health/damage override, or upgrade
fixture in the natural observation. Each viewport has approximately ten seconds
of real-time play, not a complete natural run. The observer adds read-only work,
so these are not performance measurements.

## Enemy entry and kills

Filtering the recorded dead enemies to HP ≤ 0 exactly matches the runtime's kill
counter in every viewport; nonlethal-HP breach cleanup is excluded below.

| Viewport | HP ≤ 0 deaths | Death body bounds intersect HUD | Median horizon alpha at observed death | Median fully clear geometric life | Median fully opaque and clear life |
| --- | ---: | ---: | ---: | ---: | ---: |
| 390 × 844 | 152 | 0 | .253896 | 1.5167 s | 0 s |
| 1365 × 768 | 38 | 38 | .942766 | 0 s | 0 s |
| 844 × 390 | 44 | 0 | .252130 | 1.5167 s | 0 s |
| 320 × 568 | 128 | 0 | .253564 | 1.5500 s | 0 s |

The lifetime observer reports clear body bounds independently of opacity; a
clear but completely transparent actor can therefore have a long geometric
life. The separate opaque column prevents that value from being mistaken for
readable exposure. It samples after actual animation callbacks and does not
claim a per-pixel alpha-silhouette measurement. The first observed death may be
one callback after the simulation kill, during the corpse's slight retreat;
exact kill-time telemetry is part of the repair.

Desktop `engageWorldY` is .150232. The main HUD occupies x302.5–1062.5,
y10–66. The first killed sprinter's body bounds are y59.36–83.84: its feet are
past the old threshold, but its upper body is still covered. All 38 lethal deaths
in this native ten-second observation intersect that HUD.

Portrait and compact landscape use .04. The renderer fades enemies over .16
world depth, so most die at only about one-quarter opacity. Genuine screenshots
show this washed-out entry. The repair should make the existing .04 floor fully
opaque and apply the HUD margin to the body, preserving camera and boss rules.

## Production gate labels

These separate stationary fixtures use actual `GATE_LIBRARY` labels/effects,
not the old shortened capture titles. Actual Canvas fillText calls, fonts and
measured widths are in `visibility-report.json`.

At 390 × 844 and y=.55, a gate's visible frame is 35.22 px wide. The compound
label uses a 7.5083 px font; `−12% FIRE RATE` measures 57.84 px. At y=.75 the
frame is 43.97 px while `+22% FIRE RATE` is 64.48 px at an 8.37243 px font.
The text both escapes its panel and is too small for comfortable decisions.
Desktop .55 uses about 8.33 px text and still overflows a 53.13 px frame with
the 64.10 px FIRE RATE line. Do not remove the units/tradeoffs to hide this.

The original interrupted run remains in its own directory with its incomplete
status. No old result or screenshot has been overwritten.
