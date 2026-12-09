# Matched-seed opening-boss purchase-order comparison

Exact game snapshot: `4b83424e5d542209545aa2316669b48c90386770`. Both runs use
Veteran environment seed 7, the same observed-threat steering, the same real
60 Hz update and the same 6,000-HP opening Juggernaut. The game source,
resistance gate, health, currency, starting profile and controls are unchanged
between runs. Only the announced policy's legal purchase choices differ.

| Policy | Paid choices before boss 3 | Paid total | Opening boss duration | Real applied damage / hits | Actual shots |
|---|---|---:|---:|---:|---:|
| Original greedy elemental | Shock, Frost, Shock, Multishot | 3,409 | 64.250 s | 6,000 / 24,022 | 38 |
| Counter-aware elemental | Shock, Damage, Pierce, Damage | 2,660 | 17.283 s | 6,000 / 4,003 | 8 |

This comparison changes both sequencing and the selected support line (Pierce
instead of Multishot), while retaining the planned Shock/Frost identity. It is
not an isolated permutation of an identical four-line build.

The original order reproduces the prior 64.250-second failure exactly, including
hit count and phase transitions (27.783 and 47.033 seconds). It arrives at wave 3
with power 1, Shock 2, Frost 1, Multishot 1 and no anti-armor counter. The second
order plans to build Shock/Frost but first invests in Damage/Pierce against the
announced armored boss. It reaches wave 3 with power 3, Shock 1 and Pierce 1.
Frost remains an intended fourth line. Its phase transitions are 4.117 and
11.350 seconds; the first real warned shot fires at 6.000 seconds. Both bosses
spawn at exactly 80 combat seconds, so the comparison does not depend on an
altered wave schedule.

This is evidence that counter information and purchase order materially change
the fight. It supports the added advance boss guidance and the reward safeguard
that preserves an owned-line choice. It does not make the original long fight
acceptable by assertion, prove a human will understand the advice, or justify
silently dropping the original elemental policy. Both variants and all raw
phase/purchase records remain available. No boss gate/health nerf was used to
improve this result.

The two 180-combat-second observations completed in 7.901 wall seconds. Both are
censored at that diagnostic limit, explicitly failing full balance acceptance.
Exact runtime/assets match the recorded Git tree; pooled replay is deterministic
and no runtime/network/invalid-state errors occurred. This is accelerated policy
evidence, not human-rate gameplay or a frame-time measurement.
