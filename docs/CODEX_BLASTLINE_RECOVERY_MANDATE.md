# BLASTLINE — Comprehensive recovery, gameplay excellence and release mandate

**Owner direction: December 7, 2026.** Repository: `Sighton-GH/blastline`. Integration target: `main`. Production: https://blastline.sighton.ca/.

This is the current Codex assignment for the comprehensive recovery. It supersedes the historical Codex task prompt for this assignment. Read this entire document before beginning and maintain it as your acceptance contract.

## 1. Mission and authority

Act as the autonomous lead game developer, gameplay designer, technical artist, UI/UX designer, performance engineer, QA lead and release integrator. Use the strongest available reasoning. The owner reports that the game is badly broken and wants brilliant results, an amazing gaming experience, beautiful graphics, consistently working UI, correctly moving and meaningful projectiles, no lag, and no known reproducible defects.

You are here to IMPLEMENT, PLAY, AUDIT, FIX, REVIEW, ITERATE and SHIP the actual game. A plan, critique, mockup, isolated patch or green unit-test result is not the deliverable. Do not stop at the first improvement or first passing test. Discover problems independently. Make routine technical and design decisions autonomously, preserve owner intent and record decisions. Work on independent tasks when blocked; escalate only material unresolved authority conflicts or genuine external blockers.

The target is a premium, cohesive, instantly playable endless bridge shooter: satisfying blue-squad volleys visibly melt approaching red formations; precise responsive movement, interesting lane choices, escalating pressure, meaningful builds, compelling bosses, great pacing and satisfying feedback make players want another run. The bridge, water, characters, effects and interface should feel professionally designed, not generic, fake or unfinished. Preserve the established BLASTLINE identity while significantly raising the quality bar.

The owner authorizes source, tests, configuration, docs, gameplay, graphics, sound and UI improvements; original image generation when beneficial and available; repeated self-review; and consolidating validated useful work onto main with safe branch cleanup. No paid resource consumption, force-push, history rewrite, destructive unrelated changes or credential exposure.

## 2. Establish a trustworthy baseline

- Confirm remote `https://github.com/Sighton-GH/blastline.git`; fetch refs, inspect status, current main SHA, existing branches, PRs, active writers, tool/browser versions and environment. Preserve unrelated user changes. Use a clean worktree if appropriate.
- Read root instructions, README, package manifest and lockfile, current issues/PRs, all relevant source modules, HTML/CSS, tests, tools, runtime assets and deployment configuration. Read `docs/BLASTLINE_GAME_SPECIFICATION.md`, `docs/REDESIGN_PROGRESSION.md`, `docs/GAMEPLAY_VISUAL_IMPROVEMENT_PLAN.md`, `docs/VALIDATION.md` and the production-asset documentation. Inspect actual reference image pixels, especially `docs/art-reference/high-quality/`, not merely filenames.
- Resolve historical contradictions explicitly. The old `docs/blastline-codex-package/CODEX_PROMPT.md` references the wrong repo and six-wave Victory gameplay. It is historical. August docs predate the September owner-directed progression redesign. Current README/runtime indicate endless play, boss every third wave, armory after waves, off-run profile/salvage and personal records. Verify the latest owner decisions and source; do not accidentally revive six-wave Victory or erase approved progression. Reconcile and update the maintained spec and stale tests without reverting intentional newer behavior.
- Obtain clean install, reproducible local preview and real browser automation. Establish actual failing tests, natural play baseline, genuine screenshots, frame timing, network/console output and a baseline revision before major edits. Inspect production separately if reachable; distinguish it from local/main and verify its served revision. Never trust historical screenshots or passing reports as current evidence.
- Do not spend the whole session documenting. Begin repairs immediately after establishing sufficient baseline evidence.

### Prior recovery candidate

Earlier main baseline: `f6f020da91924d748967152258ac7e048b198484`.
Candidate branch: `audit/stability-2026-12-07`, commit `efb7d9f127c6899f9b6201567e7dfead709d8c97`.
Read its `docs/RECOVERY_AUDIT_2026-12-07.md` and full diff. It addresses save sanitation, pooled enemy/particle state, keyboard/pointer state, simulation time, projectile spatial targeting/swept collisions, ricochet ordering, volley capacity, and reward safeguards. Eleven isolated JS regression cases passed including 1,000 seeded targeting comparisons; changed modules parsed. **Full Node tests, actual browser behavior, balance, visual results and performance were not verified.** No open PR existed at handoff. Independently review, test, fix or replace candidate changes before integrating. Do not discard correct work or assume it is correct because it exists. Pay particular attention to gameplay balance, collision order, stale pooled fields, targeting, timer transitions and potential volley starvation.

## 3. Mandatory autonomous improvement loop

Maintain a dated recovery register in the repo: issue ID, severity, exact reproduction, expected vs actual behavior, root cause, affected systems, baseline SHA, fix, regression coverage, before/after evidence, fix SHA, and status. Record improvement opportunities separately. Prioritize P0 crashes/softlocks/data loss, P1 broken mechanics/UI/performance, P2 quality/usability, P3 polish. Never close a defect without supporting evidence.

For EVERY meaningful batch: reproduce and audit -> design acceptance criteria -> implement -> run real tests -> inspect gameplay and visuals -> independently self-review the diff and neighboring systems -> fix any newly discovered failures -> repeat -> integrate verified changes. Use separate reviewer/subagent perspectives when available (gameplay, performance, visual design, adversarial QA); do not invent agents. Lead owns integration. After major repairs, conduct a fresh skeptical end-to-end audit from a clean install/new browser context and reopen weak results. Keep improving even if automated tests pass but the game is awkward, dull, ugly, misleading, inconsistent or slow.

Maintain concise progress notes, test outputs, evidence paths, commits, blockers and remaining work in the repo; update before context compaction/handoff. Continue execution rather than repeatedly asking for routine permission. No fabricated results, hidden failed checks, fake screenshots, skipped tests reported as passed, artificial test-only advantages or threshold manipulation.

## 4. Exhaustive feature and mechanic inventory — everything must do something

Create a feature-to-behavior-to-evidence matrix covering **every** visible control, HUD stat, upgrade, upgrade tier, projectile variant, troop role, enemy, vehicle, boss, gate, ability, effect, warning, menu item, reward, sound cue, setting, and progression path. Trace each from its UI/art/description to actual runtime code and state change, then observe and test it in the running game. Include combinations and edge cases. Verify that promised effects actually occur, are correctly communicated, and are enjoyable. No placeholder mechanics, dead buttons, misleading stats, useless purchases, cosmetic-only "gameplay" objects, or hidden half-implemented features. Intentionally decorative particles are fine only when clearly distinguishable from damage-dealing gameplay objects. Repair or complete broken systems; avoid removing meaningful features simply to pass an audit.

**Large/massive bullets are a specific owner concern.** Find every large projectile or oversized tracer/weapon effect in the actual game. Determine its intended identity, source, damage, collision footprint, trajectory, speed, lifetime, penetration, splash or other effect from code and design; distinguish harmless VFX from actual projectiles. Ensure any gameplay projectile visibly behaves as promised: correct muzzle, travel direction, visually credible size, matching hit area, appropriate impact, damage/armor handling, and actual gameplay consequence. Do not invent an intended explosive mechanic just because a sprite is large; verify the existing role and make it coherent. If an effect is supposed to be a massive damaging round, it must actually deal meaningful damage or other intended effect, not pass through enemies, miss despite visible overlap, or silently behave like a tiny ordinary round. Test normal and massive rounds, boss shots, special ammunition and upgrade combinations with natural play, deterministic fixtures, state/damage assertions, and frame-by-frame evidence. Make their visual language distinguishable and proportional, avoid misleading oversized hitboxes and screen clutter, and retain smooth performance at peak loads.

## 5. Gameplay correctness and feel

### Controls and state
- Verify keyboard A/D/arrows, mouse hover/drag, touch drag/hold, compact formation, pause/resume, reward/shop/back, difficulty, mute, home/restart/retry. Ensure native focused buttons work, no stuck keys/capture, ghost taps, accidental background actions, unwanted scrolling or competing inputs.
- Movement must be precise, responsive, smooth, continuous, road-bounded and independent of refresh rate. Screen/world mapping must agree at all aspect ratios.
- Test resize/rotation, DPR changes, visibility/blur, bfcache, tab suspension, context loss/recovery, long inactivity, repeated inputs, pause/recovery and restart. Separate visual wall time from fixed simulation time. No combat or meaningful cooldown progression while paused; no catch-up death on returning; clean runs reset all intended session state.
- Verify legal state transitions, correct HUD and overlay visibility, no dead ends, duplicate rewards, repeated purchases, hidden focus traps or softlocks.

### Projectile workstream
- Audit muzzle alignment, launch origin, direction, speed, straight vs assisted aiming, spread, cadence, interpolation, perspective, tracer length, color/scale, expiry and impact. Inspect real frame sequences at normal and low/high refresh rates. Bullets must move naturally and consistently; render positions must match collision math.
- Reconcile original straight-fire rule and later aim assist with intended player agency and boss reachability. Keep assist deliberate and bounded; no arbitrary homing, snapping or unfair off-screen hits.
- Test swept relative-motion hits, fast/slow shots, moving targets, lane edges, adjacent buckets, diagonal paths, near misses, simultaneous contacts, ordering, reverse ricochets, bosses, shields, armor, crits, piercing, multishot, Frenzy, veteran barrels, shock/frost/taming and reflections. No unintended repeated hits, tunneling, ghost damage, or incorrect impact position.
- Confirm every volley/cap policy supports meaningful firing for all legitimate builds. No deceptive partial volleys, silent shot starvation or unbounded backlog. Validate normal, high-tier and stress scenarios. Separate gameplay collision from decorative VFX appropriately.
- Verify hostile shots originate plausibly, follow intended paths, respect speed and actual collision area, hit the warned lane at the expected time, leave real safe gaps, and expire. Test dead/recycled sources, boss movement, overlapping telegraphs and revival.

### Enemies, waves, gates, bosses and boats
- Exercise every current enemy/elite/vehicle type and formation, spawn schedule, elite events, abilities, contact damage, shields, wardens, sappers, transport/swarmer splits and any newer systems. Reinitialize all pooled state on reuse; test normal->elite->normal, charmed->fresh, reflector reuse, particle debris->spark, and dangling source references.
- Ensure enemies are visible before they die. The owner specifically wants to SEE enemies being melted, not have them disappear beyond the horizon. Measure on-screen kill proportion and visible lifetime; make kills rewarding without artificial mass deletion, impossible overlaps or sponge health.
- Gates: readable accurate labels/effects, legal lane containment, safe neutral option, correct choice timing, single resolution, no unavoidable conflicts or placement errors.
- Bosses: clear distinct archetypes, readable phase transitions, telegraphs, movement, attacks/resistances, fairness, health feedback, death payoff, reward selection and endless progression. No arbitrary invulnerability, missed hits, softlocks, duplicate rewards or uninteresting dead time.
- Boats: physically sensible approach/docking/unloading, correct troop awards and limits, world alignment and resets.
- Reserve recovery: correct consumption, protected countdown, threat clearing, phase return and Game Over semantics. Confirm limits and exploit resistance.

### Economy and fun
- Audit September redesign, progression, all armory cards/tiers, prices, caps, build lines, synergies, score vs spendable points vs salvage, permanent tracks, offline cache, records, and persistence. Every advertised effect must change real gameplay correctly. No NaN/Infinity, overspending, unintended free purchases, capped-stat loopholes, stale descriptions or profile corruption.
- Validate approved persistence only, legacy/malformed/unavailable storage, valid profile migration, settings, and fresh run semantics. Do not delete legitimate progression.
- Use runtime-consistent deterministic simulations: >=100 seeds per difficulty, varied skill/build archetypes, random-policy and dominant-strategy search, extreme legal values/high waves. Compare against actual play; tune using evidence. Preserve meaningful Recruit/Veteran/Elite ordering and the September direction of escalating finite runs, roughly 5–10 minutes for well-played ordinary runs, unless newer owner decisions supersede it.
- Conduct several uninterrupted natural human-rate runs per difficulty with different builds, early failure, late-run pressure, shop choices, boss counters, reserve recovery, retry and restart. Evaluate onboarding, challenge curve, excitement, pacing, readability, meaningful choice, balance, replayability, responsiveness and satisfying combat. Correct boredom, arbitrary loss, immortal builds, dead upgrades, overlong fights and cheap damage. Do not use accelerated QA fixtures as the sole proof of playability.

## 6. Professional UI and UX audit

Inspect every actual screen: loading, home, difficulty selection, profile/records, combat HUD, pause, pause-shop, armory and its final card, upgrade details, reward, boss health/intro/phase, recovery, game over, settings, errors/fallbacks, and any new interface. Check functional clicks, hover/pressed/disabled/focus states, keyboard/touch, scroll discovery, modal dismissal/focus restoration, accessible names, and correct labels/transactions. Hidden panels must not receive input. Dynamic stats must remain legible at extreme values.

Fix clipping, overlap, wrapping, overflow, missing assets, tiny text/touch targets, low contrast, awkward spacing, excessive empty space, inconsistent alignment, inaccessible controls, bad scroll behavior, inconsistent styling and unclear feedback. Give the game a coherent professional design system, elegant typography, appropriate visual density, and useful concise player-facing instructions. Ensure reduced-motion support, mute, non-color-only warnings and visible focus. No generic template-like UI.

Required reference viewports: 390x844 portrait, 1365x768 landscape. Also audit 320x568, 360x800, 390x664, 430x932, 768x1024, 1024x768, 1280x720, 1440x900, 1920x1080 and representative high-DPR conditions, resize and rotation during play. Use meaningful coverage of all states across representative sizes and targeted edge cases. Test real Chromium, plus Firefox/WebKit if available; distinguish emulation from real-device results.

## 7. Visual quality and image generation

Review current-game screenshots against approved high-quality concept references. Preserve BLASTLINE's identity: blue vs red, suspension bridge over a coherent ocean, dramatic but readable perspective, convincing 2.5D arcade combat, distinct silhouettes and coherent lighting. Improve camera/composition, ground geometry, bridge rails/cables/towers/occlusion, horizon, water continuity, shadows, materials, sprite scale, foot placement, weapon alignment, enemy/vehicle identity, gate geometry, animation continuity, telegraphs, impact, effects, branding, and interface. The deck must be straight, rigid, flat and planar (only suspension cables curve). No fake perspective, floating troops, clipping, jarring motion, warped sprites, incorrect scale, visual seams, conflicting shadows or clutter masking real threats.

The owner authorizes **original image generation as needed**. If the tool is available, actively use it to address genuine art deficiencies: cohesive environment details, character/role/enemy/boss sprite frames, vehicles, upgrade art, icons, home artwork, VFX textures. Specify consistent viewpoint, palette, light, materials, silhouette, pivot/ground contact, proportions, transparency and muzzle positions. Inspect every output, reject/regenerate flawed images, crop/repack and optimize; verify actual animation and rendering inside the game. No inconsistent character frames or misleading art. Prefer original or rights-cleared work; document provenance.

Use approved production masters when present, never assume missing files exist. Preserve original art sources appropriately and put optimized runtime assets under `assets/blastline/`. Follow project budgets (ordinary image <500KB, atlas <1.5MB, major layer <2MB, exceptional <4MB where practical). Keep source masters out of runtime requests/deployment payload; avoid duplicate enormous files and unnecessary repository bloat. If generation is unavailable, improve independently with existing/procedural original art and clearly report the limitation.

Never substitute a generated image for an actual running game, bake dynamic HUD values into imagery, replace genuine individual sprites with a painted crowd, or mislabel a mockup as a current screenshot. Visual improvement must appear in the real game. Review audio, rhythm, volume, warning cues, firing/impact sound and feedback, autoplay/mute handling and sound performance.

## 8. Performance: prove the player sees smooth motion

Profile before optimization with real browser instrumentation: raw rAF intervals, actual draw/presented-frame intervals, simulation advancement, input-to-motion latency, CPU/GPU work, memory, allocations, canvas DPR, asset/network costs, and cold/warm startup. Compare identical before/after workloads, seeds, builds, viewports and device profiles. Repeat noisy measurements and disclose hardware.

Known issues to verify:
- Playwright is imported by `tools/final-browser-validation.mjs` but absent from the package manifest/lockfile at the earlier baseline. Fix reproducible clean install and browser install; do not rely on global modules.
- Old fixtures/docs may disagree with actual armory states, persistence allowlist including profile/mute, projectile caps, and redesigned progression. Resolve deliberately; do not weaken real correctness requirements to get green.
- Prior synthetic stress renderer drew every third rAF. rAF callbacks alone do not prove actual displayed smoothness. Measure actual rendered frames and simulation progression. Remove misleading test-only rendering shortcuts or separate clearly labeled diagnostic fixtures from release-equivalent acceptance.
- Prior audit found per-bullet enemy scans, narrow collision buckets and pooled optional-state leakage. Profile and validate the repair candidate, then seek remaining root causes.

Maintain or exceed existing hard acceptance thresholds:
- Normal representative mobile and desktop p95 frame interval <=16.7ms (document raw and refresh-normalized measurements; never hide missed frames). Smooth 60fps target, responsive inputs, no sustained stalls. 4x CPU-throttled dense stress p95 <=33.3ms; <1% frames strictly over 50ms.
- Full 60-second throttled stress and five-minute soak; <=15% measured heap growth, bounded entity counts/caches/pools/listeners/surfaces. Keep real individual gameplay sprites.
- Stress workload includes >=60 visible squad sprites, >=180 active enemies, phase-three boss, telegraphs and practical maximum projectile pressure. Also test actual natural worst-case builds and all legitimate projectile types, including massive rounds.
- Historical limits include 220 enemies, 720 player projectiles in stress, 150 hostile projectiles, 100 stress particles. Reconcile intentional runtime changes, validate established workload AND supported real maximum, preserve bounded budgets. No arbitrary relaxed thresholds to claim success.
- Record raw frame intervals including long stalls; do not cap measurements or discard failures. Validate actual normal and stress rendered cadence, collision correctness and visual quality together.

Optimize measured causes: spatial indexes, bounded work, object reuse with complete resets, draw batching/caches, sensible LOD and DPR, static layer caching, fewer allocations/layout passes, efficient assets, controlled audio/VFX. Do not hide lag by removing meaningful gameplay, skipping most rendered frames in a benchmark, lowering fidelity without justification, or faking damage/animation.

## 9. Evidence, regression coverage and release gate

Run `npm test`, syntax/type/lint checks where relevant, all appropriate existing tools, `npm run validate`, and `npm run validate:full` with genuine current evidence. Strengthen weak validators. Add tests for every confirmed defect, including massive projectile mechanics, near misses, actual damage, rendering/collision agreement, pool resets, inputs, transitions, numeric bounds, purchases, persistence, timer freeze, and high-tier stress. Record commands, exact SHA, output, skips and failures.

Browser coverage must use genuine DOM pointer/keyboard/touch interaction for natural flows, not only debug setters. Label fixtures used for expensive rare states. Run at least 20 accelerated boss/progression cycles, plus full natural runs. Inspect real screenshot pixels for home, early horde, gate, dense combat, frenzy, boss entrance/phase one/three/death, armory, boss reward, pause/shop, revive, late chaos and Game Over in portrait/landscape, with targeted extra responsive captures. Review video or ordered frames for actual projectile and character motion. Store reproducible evidence, raw timing, state measurements, asset manifest, console/network errors, before/after comparisons and a visual scorecard tied to exact SHA. Do not overwrite prior historical evidence with unlabeled files.

Use existing visual scorecard floor (critical categories >=4/5; average >=4.2/5), aim for >=4.6/5 overall and no major unresolved defects. Score camera, geometry, water, lighting/materials, sprites, animation, projectile motion, readability, feedback, UI, responsiveness and polish based on actual evidence; self-score alone is not proof. Seek independent review when available. Repeat independent final audit, including clean install, new browser context, adversarial edge cases and full play. Reopen anything that fails or feels poor.

## 10. Integration and repository cleanup

Main is the final canonical integration branch. Recheck branches/PRs/writers and compare ancestry AND unique content. Observed earlier (counts against old main; verify now):

Already integrated ancestors: `agent/gameplay-visual-fidelity` (124 behind), `oc/blastline-identity` (31), `oc/enemy-pressure` (27), `oc/reinforcement-boats` (25), `oc/seo-pass` (29), `worktree-visual-overhaul` (115). Delete these inactive obsolete remote/local branch refs only after verifying they remain fully integrated and no writer depends on them.

Divergent branches: `agent/fog-and-bridge-depth` (3 ahead/122 behind), `agent/match-reference-perspective` (2/123), `agent/top-down-bridge-projection` (6/121). Inspect unique commits and compare against current renderer/projection/tests. Integrate genuinely useful missing work as tested changes, or document why superseded; preserve unmerged historical commits with verified archive tags/refs before deleting obsolete branches. Never blindly merge very old rendering code or discard unique unreviewed work. Include the audit candidate in integration. Previous chat connector could not delete branch refs.

Use scoped temporary branches/worktrees, merge validated coherent batches into main with normal permitted git/PR operations, check actual integrated SHA, and remove finished temporary branches. Close obsolete PRs with factual disposition. No force-push or history rewriting. Avoid merging known-broken changes or losing others' work. Keep main clean and all useful completed work present; account for any necessary remaining refs.

Maintain current gameplay contract, setup, tests, asset provenance, deployment and evidence docs; mark old conflicting instructions historical. Keep static browser deployment unless measured need warrants scoped changes. Avoid giant redundant audit binaries, secrets, caches, node_modules, and unnecessary dependencies. Do not delete valuable existing assets/history to shrink repo. README says main push triggers Cloudflare deployment; verify current configuration and authorization, minimize unnecessary deploys, and verify exact served build/cache state when possible. Do not claim live success if inaccessible.

## 11. Definition of Done — do not declare completion prematurely

Complete only when the actual running game has been independently audited, repaired, replayed and re-audited; all known reproducible defects in tested scope are resolved; every feature in the matrix is working as described and visually correct; large and ordinary bullets have demonstrated meaningful correct gameplay, motion, collision and feedback; UI is functional, attractive and responsive; the game is genuinely enjoyable, visually excellent and performs smoothly under representative real and stress workloads; all relevant unit, browser, balance, stress, soak and visual gates pass for the exact integration candidate; and all useful verified work is on main with safe branch cleanup complete or explicitly blocked.

Final report: exact main SHA and changes, defects closed/open, feature matrix, before/after screenshots and motion evidence, measured performance/heap/load, actual playtest findings, test commands/results, branch dispositions, deployment verification, decisions and limitations. Explicitly distinguish measured facts, subjective design assessments and untested scope. Do not claim literal perfection or absence of every possible bug. If capabilities, time, deployment, browser, image generation, permissions or hardware prevent completion, preserve useful validated work and an actionable handoff, list precise outstanding gaps and never report them as passed.

Start NOW: inspect current main and the existing repair candidate; establish baseline; prioritize real defects; implement and test the first batch; continue the audit-fix-review-play loop until the release gate is met. Do not merely restate this mandate.
