# BLASTLINE recovery audit — 2026-12-07, batch 01

Baseline: `f6f020da91924d748967152258ac7e048b198484`. Main has no open PRs at intake. Current branch is a **candidate**, not release acceptance. Owner requested comprehensive UI, gameplay, projectile, performance and visual audits, repeated self-review, and consolidation onto main.

## Implemented in this candidate

- Profile loading/writing survives inaccessible storage and sanitizes valid-but-malformed JSON; preserve legitimate meta tiers and currency.
- Reinitialize pooled enemies' optional elite, split, reflector, frost, shock and taming fields; reset ordinary particle physics after reuse.
- Use lane/depth spatial index for aim assist; use continuous swept relative-motion projectile collisions, including adjacent lanes, fastest shots and reverse ricochets. Resolve hits in order, prevent repeated hits on the same target, stop old trajectory on a ricochet, correctly finish a killed reflector. Boss crossings use interpolated horizontal position.
- Account for every veteran barrel, multishot round and Frenzy round before emitting a volley; never emit a partial volley under saturation.
- Remove stuck input after blur, lost capture and phase change; preserve native focused button activation; clean run timing on restart/home; use simulation rather than ambient time for gameplay status effects.
- Avoid repeated game-over salvage and premature duplicate boss interest; reject telegraphs from dead, charmed or recycled sources.

Evidence: isolated JavaScript regression execution of the new geometry cases (including 1,000 seeded indexed-aim comparisons) and the existing/expanded meta cases, plus syntax parsing of changed modules. **Not** a complete Node test run or real-browser result. No browser screenshots or performance results were fabricated.

## Required next audits and release gates

1. Install/declare Playwright and lock it; verify clean npm ci and npm test. Current browser validator imports Playwright although package.json and package-lock.json omit it. Check validation fixtures against the September redesign: README, August specification, September redesign, actual code and validation expectations conflict. Keep latest owner decisions; don't revert the game to the old spec.
2. Natural browser input: home/three difficulties, keyboard/touch/pointer, mute, pause, shop, reward, recovery, game over, restart, home, focus, visibility, resize/rotation, storage blocked, malformed storage and asset/network failures.
3. Audit actual bullet paths, near/far misses, hit ordering, piercing/ricochet, boss crossings, reflection, fan and veteran muzzle paths, hostile warning-lane impacts, collision and sprite alignment. Validate meaningful hit rates, economy and all three difficulties after geometry changes.
4. Reproduce mobile and desktop frame timing with real Chromium and inspect raw rAF and rendered-frame intervals, including 4x CPU 60s stress and five-minute soak. Existing stress mode draws only every third frame; passing rAF alone does not prove smooth displayed gameplay. No lowering hard performance gates to claim success. Profile actual heavy natural play and check heap, pooling, canvas DPR, asset loading, and VFX.
5. Fresh 390x844 and 1365x768 captures plus 320x568, 768x1024, 1920x1080 and high DPR. Inspect all required screen states, text clipping, overlay scroll/focus, contrast, perspective, horizon, ocean continuity, bridge rails, projectile readability, soldier/enemy animation and density. Compare genuine current captures against approved reference art; score critical categories per VALIDATION.md. Never label concept art as gameplay evidence.
6. Branch inventory: six branches are ancestors of main (agent/gameplay-visual-fidelity, oc/blastline-identity, oc/enemy-pressure, oc/reinforcement-boats, oc/seo-pass, worktree-visual-overhaul). Three diverged branches have unique commits: agent/fog-and-bridge-depth (3), agent/match-reference-perspective (2), agent/top-down-bridge-projection (6). All three touch superseded renderer/projection code and are more than 120 commits behind main. Review individual changes against current renderer before integration or archival; do not blindly merge old renderer changes. Available connector has no branch-delete operation.
7. Fix reproducible defects in prioritized batches, add regression evidence, re-review after each change, and merge validated changes to main. No release-ready claim until current exact candidate passes all required functional, performance, visual and natural-play checks.
