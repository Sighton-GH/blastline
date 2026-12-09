# Exact opening-boss baseline

Source `1c19089` combines ordinary-body collision, gradual late-wave pressure
(which has no effect before wave 5), and bounded boss telemetry. Boss HP is still
the original 320. Three ordinary Veteran policies were observed for 150 combat
seconds each; no wave, currency, life, protection, or position advantages were
granted. These are accelerated diagnostics, not complete runs or natural play.

| Policy | Boss duration | Effective damage/s | Warning count | Actual shot count |
| --- | ---: | ---: | ---: | ---: |
| Balanced | 0.917 s | 349.1 | 0 | 0 |
| Power | 0.950 s | 336.8 | 0 | 0 |
| Ordnance | 1.450 s | 220.7 | 0 | 0 |

Every opening boss died before producing any warning or attack. Phase 3 lasted
only 0.050–0.117 seconds. The defect is a measured lack of meaningful boss combat,
not a geometry-invulnerability problem; the repair must retain damage from entry.
All three diagnostic executions and same-seed reproducibility passed technically.
Every run is censored at the observation limit, so full acceptance remains false.
