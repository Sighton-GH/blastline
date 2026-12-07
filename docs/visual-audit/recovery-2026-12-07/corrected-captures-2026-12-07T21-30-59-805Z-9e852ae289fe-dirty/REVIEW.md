# Corrected visual fixture semantics — tooling evidence

This 32-state Chromium capture-only run uses a complete frozen runtime snapshot. Its SHA label is `9e852ae` plus recorded dirty runtime hashes containing the capture-fixture corrections. It predates the later generated-art/muzzle integration and is not final visual acceptance. The command reported no automated failures or browser errors; `automatedFullMatrixPassed` is correctly false.

The matrix now separately captures the actual pause dashboard, paid pause-shop, paid between-wave armory, and three-card free boss reward. It also records the literal boss spawn frame and the production delayed death beat, 0.2 simulation seconds after finishBoss. The dense fixture keeps its original actors but positions the formation at visible engagement depth. Both viewports contain 96 enemies below the HUD in the combat area, instead of merely counting offscreen/horizon enemies. No stress workload population or performance gate was weakened.

## Genuine pixel inspection and new findings

The landscape dense, portrait free boss reward, portrait paid armory, landscape boss-death and boss-entrance PNGs were opened and inspected. Dense combat now actually occupies the road. The paid armory shows its real 2,400-point balance and affordable cards. The free-reward view contains three selectable free choices and a disabled continue button until one is selected.

Actual pixels exposed defects that the earlier mislabeled fixtures had hidden:

- The free reward still shows a stale POINTS 0 chip even though its balance element has the hidden attribute. The author CSS display rule overrides the browser's hidden styling. This was reported to the stylesheet owner. A new visible-balance assertion was added after this run, so the existing automated pass is not a claim that the discovered defect passes that new check.
- The boss-death beat is visually underpowered: the large boss vanishes into only a small visible cluster of yellow sparks and a modest label. Its delayed armory transition works. The feedback/VFX owner was notified.
- The literal boss spawn frame shows the HUD but no readable central introduction. The boss begins beyond the visible playfield, and the configured WAVE … BOSS floater projects below the 10 px text threshold. This was reported for improvement.

The boss entrance/phase-one fixture has subsequently been moved from historical wave 8 to cadence-correct wave 9. The next integrated capture pass must verify that small correction and the new hidden-balance assertion. Original captures and this run's actual pass/failure report are preserved rather than retrospectively rewritten.

Earlier artifacts named reward and shop showed a paid wave armory and pause dashboard respectively. They remain historical evidence and must not be used as proof of the corrected free reward or paid-shop states.
