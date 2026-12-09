# Ricochet visible-body repair — paired real browser evidence

The before capture at `af05ca878066` and this after capture at `5130e7360acc` both serve immutable runtime bytes that exactly match their Git trees. Neither capture saw a page error, failed request or changed runtime file. Each includes seven ordered genuine screenshots at simulation steps 0, 1, 8, 16, 24, 36 and 78, plus exact projectile/enemy state for every frame. These are labelled deterministic mechanics fixtures, not natural gameplay or a frame-pacing benchmark.

The first grunt sits at `(0,.6)`. A ten-power rifle core is born within its torso, scores that first hit and spends one Ricochet tier to redirect at six power. The neighbouring grunt begins at requested `x=.3`; production lane containment sets its `lineX` to approximately `.343` on the first update in both versions. Its depth and its subsequent x remain fixed; the complete state record makes that initial fixture settling explicit. Animation bob phase is 2. The fixture therefore tests the same live target/animation after that first update, rather than comparing different target movement.

| Viewport | Old launch velocity | Corrected launch velocity | Old target HP after 1.3 s | Corrected target HP |
| --- | --- | --- | --- | --- |
| 390×844 | (0.999894, −0.014576) | (0.981556, −0.191176) | 100 | 94 |
| 1365×768 | (0.999894, −0.014576) | (0.989310, −0.145830) | 100 | 94 |

Every listed velocity has scalar magnitude 1. The original direction heads toward the ground/feet and misses beneath the animated body. The corrected direction uses the already cached visible-body aim point; no in-flight steering was added. Acquisition range/order, one-bounce budget, 60% damage falloff and lifetime remain intact. The portrait target visibly flashes at step 16; the landscape target is hit by step 24. The paired step-8 and step-16 pixels were inspected, along with the recorded unchanged launch speed and final health. At the distant landscape scale the fine rifle tracer is subtle; the state trace and actual impact flash establish the contact without adding an exaggerated fake projectile effect.

The production repair is `1d92dad`, following packet/roster work. The after source also includes the real-training cohort fix and root's earlier rendering/UI. All 150 tests in this detached integration pass. This evidence does not satisfy the open stress/soak or natural-play acceptance requirements.
