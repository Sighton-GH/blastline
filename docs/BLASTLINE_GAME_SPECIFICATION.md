# BLASTLINE — Current gameplay and presentation contract

**Reconciled:** December 7, 2026. **Platform:** static HTML/CSS/Canvas browser game.
**Primary viewports:** 390 × 844 and 1365 × 768. **Release contract:** `CODEX_BLASTLINE_RECOVERY_MANDATE.md`.

## 1. Authority and identity

BLASTLINE is an endless bridge shooter: steer a blue firing line continuously across a three-lane suspension bridge, melt visible red formations, choose meaningful gate trades, develop a distinct build and survive escalating pressure. A boss appears after every third wave. Every cleared wave opens the armory; bosses first offer one free upgrade. There is no final wave or Victory state.

The December recovery mandate supersedes historical acceptance claims. September 19–20 owner-directed progression and subsequent implemented gameplay decisions supersede the August specification. `REDESIGN_PROGRESSION.md` preserves that design history and provisional simulation results; its earliest proposed numbers are not current constants. The old `blastline-codex-package/CODEX_PROMPT.md` is historical and names an obsolete repository/campaign. Visual references direct style, never serve as current browser evidence.

This document describes the maintained contract. `RECOVERY_FEATURE_MATRIX_2026-12-07.md` distinguishes implemented behavior, deterministic test evidence and browser evidence still required. Nothing here declares the current recovery release accepted.

## 2. Run state and allowed persistence

Each deployment/retry starts a new in-memory run: wave 1, zero score/points/kills, zero reserves, zero purchases/upgrades, clean transient entities and fresh timers. The selected difficulty and permanent starting bonuses are applied. An abandoned run is not restored on reload.

The only persistent gameplay records are local-device personal bests/run count, mute preference and the approved meta profile. The profile stores salvage, permanent track tiers, total earned salvage, best score/wave, last-seen timestamp, run count, and the squad looks bought and worn. The daily run keeps its best of the day on the device. There is no account/backend. Legacy, malformed or unavailable storage must not crash startup, introduce invalid numeric state or erase valid known tracks.

Score measures performance and cannot be spent. Points buy current-run upgrades. Salvage buys permanent field upgrades on the home screen. Combo multiplies score only, never spendable points. The multiplier rises from ×2 at 5 kills to ×5 at 20, then ×6 at 40, ×7 at 75, ×8 at 120, ×9 at 200 and ×10 at 300 (`src/momentum.mjs`).

## 3. States and transitions

| State | Meaning and legal exits |
| --- | --- |
| `home` | Choose difficulty, inspect records, buy permanent tracks; Deploy → `playing` |
| `playing` | Ordinary wave; clear → `armory`, or → `boss` every third wave; pause/recovery/game over as appropriate |
| `boss` | Boss encounter and escorts; defeat → visible death payoff → `armory` free-reward phase |
| `armory` | Simulation frozen; choose one free boss reward when offered, then at most two paid picks; Continue → next wave |
| `paused` | Frozen run dashboard; Resume → interrupted active state; Shop → `paused-shop`; Restart/Home |
| `paused-shop` | Same purchase rules and remaining visit picks, while frozen; Back → `paused` |
| `recovery` | Consume reserve once, clear threats and run a protected three-second countdown; then resume interrupted phase |
| `game-over` | Bank salvage/records once; Redeploy or Change Mode |

`BOSS_REWARD` is a compatibility enum alias for `armory`, not an extra runtime state. Every new cleared-wave/boss armory grants two paid picks; reopening the pause shop does not refresh them. Pause, armory and game over freeze combat time and cooldowns. Resuming after suspension never catches up a long absence as damage.

## 4. Difficulty and endless escalation

| Mode | Formation density | Incoming pressure | Cadence factor | Enemy health | Boss health | Reserve brings back | Reserve squad floor | Salvage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Recruit | 0.50 | 0.78 | 0.76 | ×0.80 | ×0.70 | 60% | 16 | ×1 |
| Veteran (default) | 1.00 | 1.00 | 1.00 | ×1.00 | ×1.00 | 50% | 13 | ×1 |
| Elite | 1.25 | 1.25 | 1.20 | ×1.20 | ×1.25 | 40% | 10 | ×1.4 |

`getWaveConfig()` carries all these relevant live factors, including density for normalized kill income. Wave duration starts at 26 seconds and increases to 38 seconds; clearing surviving hostiles can extend a wave. Density approaches the 220-enemy safety limit; speed remains bounded. Ordinary enemy health scales exponentially (grunt ×1.62 per wave; other types ×1.5) and climbs in three stretches: a gentle opening to Wave 3, a steeper middle to Wave 6 set by `midGrowth`, and a tail set by `lateGrowth` that still outgrows any squad, at roughly ×1.6 a wave. Contact grows ×1.08 a wave, so a leak hurts without ending a run by itself. Numeric rails preserve finite values at extreme wave indices without changing ordinary-run values. Boss health scales by boss index and all bosses have three phases.

The design target remains finite well-played runs around 5–10 minutes with meaningful Recruit/Veteran/Elite ordering. Existing aggregate policy simulations are historical modeling evidence; actual fixed-step runtime simulations and natural gameplay must validate this target after repairs. Passing proxy simulations alone is insufficient.

## 5. Steering, lanes and camera

Canonical lane centers are −0.58, 0, +0.58 with logical half-width 0.255. Continuous steering is bounded to ±0.86; it does not snap to lanes. A/D, arrows, mouse and touch on upright phones use one screen/world mapping. Where the road is wider than a resting thumb can cross, touch drags are relative and a quick tap still goes to that spot (`src/touch-steer.mjs`). Hold-to-compact tightens the formation while allowing steering; ordinary touch drags must not accidentally trigger the hold gesture. Keyboard activation of focused buttons must retain native behavior.

Lane-bound enemies, gates and warnings keep legal placement, with reachable safe space. Enemies do not laterally chase the player after choosing a formation lane. Hostile aimed volleys may target the squad's lane with a readable warning.

The camera uses one pinhole 1/Z projection for deck, footpoints, sprites, gates, shots and shadows. World y=0 is a finite-width far gameplay plane below the horizon. Landscape and portrait have distinct camera profiles. The far gameplay plane must stand clear below the HUD on every layout, so the horde is seen before it is shot. A painted sky, headlands and haze fill the area above it and change after each boss chapter (`src/sky.mjs`); they are cached, never painted per frame. The sea dissolves into the mist before the deck does, and the bridge narrows and thins out inside it, so neither ends at an edge. The flat deck has straight edges and leaves ocean visible at foreground corners. There are no suspension towers or cables. Rails frame the corridor with correct foreground occlusion.

## 6. Squad, firing and meaningful projectiles

Troops determine combat strength; individual visible sprites represent the squad up to a bounded display budget (maximum 60). Additional troops must retain a meaningful contribution instead of becoming an ineffective purchase after the visual cap. Build roles are weighted by owned upgrade tiers and use recognizable silhouettes. Veterans combine two ordinary soldiers into one body, fire two slightly stronger rounds and are last to fall. A conversion needs at least six squad and two ordinary soldiers.

Ordinary firing, multishot, critical rounds, Ordnance, veteran barrels, Frenzy bonus rounds, pierce, ricochet, shock, frost, taming, reflected shots and hostile shells must each have a traceable damage/effect path. Every real projectile needs a matching visible size, collision footprint, muzzle origin, lifetime and impact. Decorative bloom is visually subordinate to the real damaging core. Large art alone does not imply an undocumented explosion.

Aim assistance must be bounded and deliberate; there is no arbitrary off-screen damage. Ordinary enemies fade in through the haze and can take hits once they are solid, even when partly behind the HUD. Enemies still fading in, or hidden by the HUD or the screen edge, cannot take hits. Ordinary ranged attacks wait until the shooter is fully visible and clear of the HUD. Bosses remain reachable at spawn by the current bounded assist/range behavior. Swept relative-motion collision must handle fast shots, moving targets, near misses, reverse ricochets and contact order. A projectile cannot repeatedly hit one enemy unintentionally. Piercing is consumed before ricochet; ricochet transfers 60% damage per bounce. Whole-volley capacity policy must preserve complete visible firing and avoid starvation at supported legal builds.

Frenzy is earned from kills, shown on a charge meter, and does not charge while it is active. Its cost grows with the wave so that it stays a spike (about 20% of a simulated run). It temporarily increases cadence/speed/damage and adds two softer fan rounds per firing source. It opens with a shockwave and title, runs with blue tracers, light rushing past the rails and a pulse on the music's beat, and drains away at the end (`src/frenzy-fx.mjs`). Its light stays off the lanes, and flashes stay under three a second. Every friendly/hostile projectile type needs actual motion and damage evidence under normal and dense workloads.

## 7. Armory, build structure and currency

The Armory starts small and adds options as you clear waves in the current run. The paid shop and free boss rewards use the same unlocks. Pausing does not unlock the options for the wave still in progress. The Armory shows the next unlock without displaying a grid of locked upgrades.

| After clearing | New options |
| --- | --- |
| Wave 1 | Squad, Damage, Ordnance, Fire Rate, Plating (available in the first shop) |
| Wave 2 | Pierce, Critical, Reserve |
| Wave 3 | Multishot, Velocity, Logistics |
| Wave 4 | Veteranize, Ricochet |
| Wave 5 | Shock Rounds, Frost Rounds |
| Wave 6 | Taming Rounds |

The Armory is centered and leaves the bridge visible around the panel. Only the upgrade list scrolls when the panel fills; the next-unlock note and continue control stay visible. `SHOP_CATALOG`, `applyUpgrade`, `purchaseUpgrade` and the feature matrix define exact values.

Ordinary purchases respect four distinct non-utility build lines, two paid picks per visit and a six-item base limit plus four items per defeated boss. Squad/Reserve are utility exemptions. Free boss rewards can bypass breadth/item purchase limits, but never Damage/Ordnance exclusivity or a real stat limit. Price increases polynomially with paid purchase count; free rewards increase tiers without pretending they were paid purchases.

Logistics earns 4% of banked points per tier at a true wave/boss clear, up to 20%. Banked interest can buy beyond the item limit at full price, while other limits still apply. The supply ledger cannot exceed the current point bank or reuse already-spent interest.

Damage and Ordnance are mutually exclusive weapon forms. Ordnance adds two power and slows cadence 6% per tier (eight tiers); Damage adds one power with more gradual scaling. Velocity, power, cadence, troop count and piercing have finite runtime safety limits. Purchases at a real limit must be disabled and cannot consume points/picks for no effect. Labels must describe actual effects and limits, including gate/permanent bonuses.

### Missions and the daily run

Each run deals three different missions from its own seed (`src/missions.mjs`): one a step easier, two at the step the player's best wave calls for. Progress shows as real numbers at the start, on pause, in the Armory and on the results. A finished mission pays its salvage when the run ends, and missions survive a resumed run.

The daily run uses one seed per UTC date and always plays Veteran. Every wave starts its own random stream, and permanent starting bonuses are left out, so everyone meets the same fronts, events and missions from the same start. The device keeps the day's best. Missing a day costs nothing and is never mentioned.

## 8. Plating, gates and reserves

The live defense resource is `plates`; `armor` is a compatibility display alias. The starting squad has two plates. Each absorbs up to four incoming damage and breaks; a heavier hit can consume several plates and cause casualties. One plate regenerates every 20 active combat seconds up to `platesMax`. Plating purchases add two current plates and two capacity, to a 40-plate limit.

Gates resolve once from the squad's lane and expose all benefits/costs. The first wave teaches +10 squad versus −6 squad and a neutral lane. Later choices include +16 squad/−12% rate, +1 power/wider formation, +6 plates/−2 squad, +22% rate/−3 plates and +25% shot speed/−4 squad. Plate gates alter real defense and regenerating capacity. Wider formation must visibly widen from the default; minimum density is −3. Gate generation avoids a capped benefit or a cost the current build cannot pay. Standard encounters offer two choices and a neutral lane; at an extreme exhausted build fewer honest choices leave additional neutral space rather than advertise a fake trade.

Two multiplier gates are placed by rule, not drawn from that mix. ×2 squad is offered at most once a chapter, only to a squad that is thin for the wave, as a way back. ×3 squad comes once a chapter from Wave 5 and says THIS WAVE ONLY: the extra soldiers fall first, and those still standing march off when the wave is cleared.

Two reserves can be acquired in total during a run, including free rewards, following the September locked finite-run design. Used reserves cannot be bought indefinitely. A reserve brings back the mode's share of the squad that started the wave, never less than the mode's floor, plus any retained Recovery bonus. It preserves upgrades/score/wave, clears nearby threats, and protects the full countdown. Game Over occurs only after the squad reaches zero without a reserve.

## 9. Enemies, events and boats

The 13 ordinary enemy/vehicle types are grunt, gunner, shield, heavy, demolition, sprinter, reflector, swarmer, warden, bulwark, sapper, technical and transport. Their base stats, scaling, introduction waves and behavior must agree with the matrix and runtime. Wardens protect nearby allies; bulwarks cap damage per hit, at 2 or a fortieth of their health, whichever is more; sappers explode on death and breach for full contact damage; reflectors return the first hit; swarmers split into two grunts; transports spill four; technicals fire while approaching.

From Wave 7, Heavies fire warned rifle shots. From Wave 10, Bulwarks fire slower, harder-hitting shells. Both aim at the squad's lane when the warning starts. They share one warning limit with other ranged enemies, so at least one lane stays free of warned attacks.

From wave 4, deterministic wave events add a surge, strafe or elite. The rotating elite roster is Warden Prime, Bulwark Prime and the Demolisher, each with about 30% of the chapter boss's health. Boss waves do not also schedule an elite. Fresh pooled enemies/particles must reset every optional field; a recycled/dead source cannot emit another object's queued attack.

Reinforcement boats first launch after nine combat seconds, then every 24 seconds, alternating channels with at most two active. They approach in the ocean, hold beside the bridge, deliver once, unload and leave. The award is 3–8 troops depending on the launch wave. Boats, arrival awards and timing reset correctly between runs. A boat comes alongside the rail to unload, and its soldiers are seen crossing to the squad.

Fronts (`src/wave-fronts.mjs`) give each run its own order of themed horde waves from Wave 4: one per chapter, then both horde waves from Wave 10. A front raises the share of one enemy kind and lowers the crowd so that the total fight stays level. Boss waves and the first chapter never carry one. The Armory names the next front and tags cards that suit it.

## 10. Bosses and rewards

Bosses rotate Redline Juggernaut, Bridge Reaper, Iron Marshal and Scarlet Engine. Each has a distinct named build counter and visible phase response. Shared attack vocabulary includes aimed volleys, safe-gap volleys, suppression, escorts and cascading warnings. Telegraphs preserve a real safe lane. Phases change attack behavior without artificial damage-delay invulnerability. After 45 boss seconds, enrage ramps cadence over 60 seconds to end stalled fights.

Each boss also has one attack of its own, second in its order and then every fourth (`src/boss-moves.mjs`): Barrel Sweep, Claw Lunge, Shield Slam and Furnace Barrage. Its strikes never mark all three lanes at once. After the last one a weak spot opens for about three and a half seconds. A glowing ring on the boss closes as the time runs out, and a blue strip on the road shows where to stand. Soldiers standing in the strip shoot at the weak spot instead of at escorts behind the boss, though an enemy in front of the boss still comes first, and those rounds deal 60% more. Dealing 13% of the boss's full health to it in one opening staggers the boss, which delays its next attack and pays a quarter of the boss's own reward on the spot. Rounds into Marshal's open vent are not reflected, and only half as many of the others are, or none once Marshal is staggered.

The preceding armory previews the upcoming boss and its actual counter before
the player spends their picks: Pierce/Critical for Juggernaut, Fire Rate/Velocity
for Reaper, Multishot for Marshal, and current intact Plates for Engine. These
stats improve the boss's damage-resistance gate. Marshal still returns
every fifth landed hit, but never more than a set number a second (2.2, 2.8 and
3.4 by phase, times the mode's pressure), so a big, fast squad is not cut down by
its own fire. Multishot does not remove that return fire. Engine snapshots
current plates on arrival, so capacity alone does not grant that resistance bonus.

Hits on a boss pay score. Supply follows the damage done: 60% of the boss's reward on the way down, then the whole reward for beating it. A boss death pays its reward once, clears dangerous transients and allows the visible death payoff before opening a free selection. An ordinary cleared wave holds for about one second, with a score bonus when no soldier was lost, before the Armory opens. Normally show three unique applicable upgrades. If fewer than three meaningful upgrades remain, show only valid choices; if none remain, open the paid armory directly with a clear continuation. A free choice cannot be collected twice, be capped, or unlock the mutually exclusive weapon partner. After the reward, paid picks are available for the new armory visit. Continue advances the wave once.

When an owned non-utility line has an eligible tier, include one such line in
the reward choices. If all owned lines are capped, include an eligible utility
reward when available. This gives players an option that preserves a planned
fourth line, while the other random choices can still widen their build.

## 11. Permanent tracks and offline cache

| Track | Effect | Maximum tiers |
| --- | --- | ---: |
| Veteran Rifles | +1 starting power every four tiers | 20 |
| Standing Reserve | +4 starting squad per tier | 20 |
| Scavengers | +4% run-end salvage per tier | 25 |
| Supply Lines | +6% offline cache rate per tier | 25 |
| Riot Shields | +1 starting plate every two tiers | 12 |
| Quartermaster | +50 starting points per tier | 12 |
| Adrenaline | +0.1 seconds of Frenzy per tier | 15 |
| Contracts | +8% mission pay per tier | 20 |

Squad looks (`src/squad-looks.mjs`) recolour the squad and change nothing else. Jade and Violet cost salvage; Arctic and Night watch are earned by reaching Waves 9 and 12.

The base offline rate is 10 salvage/hour, capped at eight hours away; the home screen explains a collected cache. Profiles are validated on load/save and arithmetic remains finite. Run-end salvage scales from score, bosses and wave; records update once. These are approved permanent bonuses, not persistence of a failed run's purchases/currency/entities.

## 12. Interface, presentation and acceptance

Home, meta cards, all difficulty choices, combat HUD, pause dashboard, pause shop, complete armory, upgrade details, boss reward, boss hints/health, recovery and Run Over must fit the mandate's viewport matrix and remain keyboard/touch usable. Hidden panels cannot receive input. Stats remain accurate and legible. Mute, reduced motion, visible focus, meaningful disabled explanations and recoverable loading failures are required.

The picture has to make sense as a place. The sun or moon stands upper left, where the artwork is lit from, and shadows fall lower right and touch every foot. Street lamps burn from sunset. Veterans carry twin rifles whose two barrels sit where their rounds leave. Shots leave a visible muzzle, then fly chest high straight up the squad's lane, so they reach enemies at arm's length. Marks on the road move with it. Soldiers fall, enemies go over backwards, and nothing appears or vanishes in place. Shadows are baked without canvas filters, which Safari ignores.

The home screen is one page without scrolling at every size. It has three arrangements: a column beside the hero, one column on upright screens, and two columns on a phone held sideways. `fitHome()` then scales the page to the window (`src/home-fit.mjs`), and the hero steps out where there is no room to stand. On wide screens the name stands over the open scene with the hero under it (`titleSpace()` and `heroSpace()`), so the column holds only things to press; everywhere else the name tops the page.

The pause dashboard keeps the battlefield visible and unblurred around a centered panel. On short screens, the stats scroll without moving the action buttons.

Blue/red visual identity, coherent turquoise ocean, rigid bridge geometry, convincing lighting, individual sprites, readable shadows/weapon alignment and controlled impact effects remain central. Original artwork is permitted when it solves an actual deficiency; source masters are excluded from runtime requests and screenshots must come from the real game. Audio must convey firing, impacts, warnings and reward feedback without clipping or excessive work. The score stays in A minor and pitched effects are tuned to the chord that is sounding. Warnings and damage must stand clear of the music, constant small sounds give way to them, and music and effects can be switched off separately.

Release requires fresh unit and runtime regressions, natural browser gameplay across all difficulties, 100-seed runtime-consistent balance evaluation, at least 20 accelerated boss cycles, responsive visual/motion review, and exact-candidate performance evidence. Normal mobile/desktop p95 ≤16.7 ms; 4× throttled dense stress p95 ≤33.3 ms and <1% frames over 50 ms; full stress 60 seconds and soak five minutes with ≤15% measured heap growth. Both rAF and actual render/simulation cadence matter. No benchmark-only frame skipping, masked failures or claims based solely on historical passing reports.
