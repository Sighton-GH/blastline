# Opening-boss durability trial

Clean immutable source `ef3e44d` uses 6,000 opening HP and ×2.4 HP per following
boss chapter. The same three Veteran seeds/policies from the 320-HP baseline were
observed for 180 combat seconds. All runtime files and image assets were captured
and match that Git revision. This is an accelerated, censored diagnostic, not
whole-run balance acceptance or natural play.

| Policy | Duration | Effective damage/s | Phase 2 starts | Phase 3 starts | Actual shots |
| --- | ---: | ---: | ---: | ---: | ---: |
| Balanced | 9.317 s | 644.0 | 1.867 s | 5.817 s | 4 |
| Power | 14.033 s | 427.6 | 2.417 s | 8.467 s | 7 |
| Ordnance | 11.117 s | 539.7 | 4.150 s | 7.983 s | 4 |

The median fight lasts 11.117 seconds. First projectiles hit at 0.65–0.88 seconds,
confirming the boss is damageable during entrance. Every fight admits readable
warnings and launches actual shots; first shots launch at 6.0 seconds. No
invulnerability, minimum-duration rule, or scripted loss was added. The first
boss now has measurable combat, while the complete ten-policy/difficulty pilot
and final 500-run balance gate remain required before accepting these values.
