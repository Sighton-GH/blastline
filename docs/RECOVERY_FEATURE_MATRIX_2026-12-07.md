# BLASTLINE recovery feature → behavior → evidence matrix

**Started:** 2026-12-07. **Baseline:** `f213a7b865536c5a87d68ae894424de8d2d071de`.
**Scope:** current static runtime, September owner progression, December recovery mandate.
**This is an audit inventory, not a declaration that every row passed.**

Evidence vocabulary: **unit** means deterministic Node regression coverage; **source** means behavior traced but still needs gameplay observation; **browser pending** means it has not yet received final-candidate browser evidence in this matrix. The integration register and dated browser report may add stronger evidence, with exact source hashes. Existing historical screenshots and the old aggregate balance simulators are not proof of current gameplay.

### Recovery evidence index

Evidence below is scoped to its recorded revision. A previous-candidate pass is
useful regression evidence, but does not close final integration, motion, balance
or performance acceptance for a later candidate.

| Key | Evidence | Proven scope and explicit limit |
| --- | --- | --- |
| E-INPUT | `docs/recovery/2026-12-07/human-rate-input-smoke-7dfe1ed/` | Real keyboard, mouse and native touch gestures, DOM Deploy/shop controls and live rAF; three 35-second videos and screenshots without errors. All runs intentionally censored; no full-run acceptance. |
| E-COMBAT | `docs/visual-audit/recovery-2026-12-07/combat-2026-12-07T21-20-21-963Z-5ec8fa7be6fd/combat-report.json` | Immutable exact-source Chromium fixture: 24/24 checks, portrait/landscape torso/vehicle/boss hull damage, shield/near miss, real hostile shells, swept reverse lifetime, 1,920-round drain and low-rate cadence. Fixture setup is explicit; not natural balance or stress proof. |
| E-UI | `docs/visual-audit/recovery-2026-12-07/ui-integrated-2026-12-07T21-06-39-523Z-7dfe1ed133f5/validation.json` | Earlier integration functional report covers shop/rewards/recovery/retry, 20 forced boss cycles, 11 responsive sizes and requests without errors. Later source/visual changes require an exact-candidate replay; forced cycles do not replace natural runs. |
| E-BOSS | `docs/recovery/2026-12-07/boss-baseline-1c19089/` and `boss-6000-ef3e44d/` | Actual-update baseline finds 0.917–1.450-second opening bosses with zero attacks. Isolated 6,000-HP prototype produces real phase timing and 4–7 shots in the three paired builds. Prototype tuning is not yet accepted production balance. |
| E-BALANCE | `docs/recovery/2026-12-07/balance-pilot-10-ef3e44d/` | All 30 exact-source actual-update runs end normally; no errors/nonfinite states and deterministic pooled replay. Veteran median 630.650 seconds fails duration target; 100 seeds/difficulty and 200-search coverage remain unrun. A 64.250-second elemental opening fight is an open pacing issue despite the aggregate boss median passing. |
| E-RATE-CAP | `docs/recovery/2026-12-07/rate-cap/before-after.json`; `tests/fire-rate-cap.test.mjs` | Validator's legal cap case independently reproduced: an 88th purchase spent 948,834 points for 7.8e−14 cadence. Exact-cap normalization and eligibility reject it; later real gate reductions still permit meaningful purchases. |
| E-REWARD | `docs/recovery/2026-12-07/reward-choice/before-after.json`; `tests/boss-reward-choice.test.mjs` | Reproduced three offered new lines all locking a planned fourth line. Guarantee one eligible owned line (or useful utility fallback), retaining unique choices, meaningful effects, caps and exclusivity. Final browser choice screen pending. |
| E-MECHANICS | `docs/recovery/2026-12-07/mechanics-first-runtime/report.json` | Exact `911f618` Chromium fixture, 16/16 checks across both reference layouts, zero errors: timed Frost/Taming/plates, Warden limits, real death children, reserve protection/pause/retry/reload and one-time Logistics payouts. 22 genuine captures retained; explicit fixtures do not replace natural runs or later-candidate acceptance. |

## Controls, screens and HUD

| ID | Visible feature | Expected live behavior / source path | Evidence and remaining check |
| --- | --- | --- | --- |
| UI-01 | Deploy | `playBtn → startRun`: fresh run, selected mode, only approved permanent bonuses | Source; browser pending: fresh context and repeated starts |
| UI-02 | Recruit/Veteran/Elite | Radio selection changes actual density, pressure, cadence, recovery and normalized income | `core.test` + `progression-recovery` density regression; browser radio and ordering pending |
| UI-03 | A/D and arrows | Continuously changes target within road; no stuck keys after blur, pause or restart | E-INPUT live keyboard and E-COMBAT movement/pause checks; final key/focus/suspension audit pending |
| UI-04 | Mouse steering | Screen/world mapping matches perspective, hover/drag responsive | E-INPUT live mouse and E-COMBAT pointer checks; final corners/midpoint and mixed-input check pending |
| UI-05 | Touch drag | No scroll/ghost taps, correct pointer capture and smooth steering | E-INPUT native touch smoke and E-UI emulated responsive rotation; full live run and physical-device coverage pending |
| UI-06 | Hold compact | Mouse held or stationary touch hold tightens visible formation; normal touch drag remains steering | `run.compact`/`squadSlotWorldX`; motion/collision exposure pending |
| UI-07 | Pause / Space / P | Freezes simulation and timers; opens a centered dashboard with the battlefield visible around it | Clock and responsive browser checks |
| UI-08 | Resume | Returns to interrupted playing/boss/recovery phase without catch-up damage | Source `resumeGame`; suspension/visibility pending |
| UI-09 | Pause Shop / Back | Frozen purchases with same remaining visit limit; Back preserves phase/build | Source; repeat-entry exploit and focus pending |
| UI-10 | Restart / Home | Clear transients and reset state; no salvage double credit or old inputs | `createCleanRun` unit; browser pending |
| UI-11 | Redeploy / Change Mode | Game-over controls restart or return to selector; records remain | `core/meta` unit; browser pending |
| UI-12 | Mute | Actual audio disabled, aria state and persisted preference agree | Source mute handler; listening/browser pending |
| UI-13 | Field upgrade cards | Spend salvage atomically; disable insufficient/max tier; start bonuses apply | `meta.test` + numeric sanitation; browser refresh/purchase pending |
| UI-14 | Supply cache banner | Explains earned offline salvage once; at most 8 hours | `meta.test` accrual; browser returning session pending |
| UI-15 | Personal records | Best score/wave/combo survive reload; no run state restored | Source + record test; malformed/unavailable storage browser pending |
| UI-16 | Score | Performance score including combo; never a shop balance | `defeatEnemy` score/points split; browser consistency pending |
| UI-17 | Points | Current run spendable balance, prices/remaining change correctly | Atomic purchase and density unit regressions; browser extreme layout pending |
| UI-18 | Wave / Mode / Phase / progress | Match actual config/state; no six-wave victory | `getWaveConfig`, snapshot and state unit tests; browser all phases pending |
| UI-19 | Reserves | Current lives, maximum two acquired per run; decrements once at recovery | Finite-reserve unit; E-MECHANICS confirms countdown/pause/protected double hit; natural recovery still pending |
| UI-20 | Squad / Power / Rate / Plates | Actual stats including permanent/gate bonuses; armor alias equals plates | New plating alias/cap regressions; browser labels/extreme digits pending |
| UI-21 | Frenzy / Combo | Only show active time/multiplier; timer freezes correctly | Source clock path; browser real-time badge behavior pending |
| UI-22 | Boss HUD | Actual health/phase/name/counter hint, hides after death | Source; phase-one/three/death screenshots pending |
| UI-23 | Armory options | Five starting options expand to all 16 after Wave 6; only earned options appear, with two paid picks per visit | Unlock and purchase unit checks; browser progression, final option, and scroll checks |
| UI-24 | Upgrade `?` / close / Escape / backdrop | Correct item explanation, no accidental purchase, restored focus | Source info dialog; keyboard/touch/modal browser pending |
| UI-25 | Free reward / Continue | Normally 3 unique meaningful choices including an eligible owned line when possible; one free claim, then paid armory; next wave once | E-REWARD regressions, E-UI earlier normal flow; final owned-choice/exhausted-pool flow pending |
| UI-26 | Recovery | Three protected seconds, meaningful countdown, no combat progression except protected recovery effects | `reviveSession` unit; threat clearing/browser pending |
| UI-27 | Run Over | Score/wave/kills/mode/combo/salvage match completed run, record once | `recordRunEnd` unit; browser labels and repeat click pending |
| UI-28 | Loading / missing asset / context recovery | Usable fallback, honest error, no black/stuck surface | Source inspection; browser fault/context-loss test pending |
| UI-29 | Focus / reduced motion / safe-area layout | Visible focus, hidden panels inert, controls accessible at mandated sizes | Browser pending all responsive states |

## Every armory line and tier

Costs use `shopPrice(id, paidCount)`, a polynomial increase; free tiers do not pretend to be paid purchases. The live cap check also checks resulting stats, so gate/permanent bonuses cannot create a paid no-op. Rows describe every tier through their repeated increment or explicit finite range.

| ID | Line / tiers | Exact effect and meaningful tradeoff | Runtime integration / evidence |
| --- | --- | --- | --- |
| UP-01 | Squad, repeat until 9,999 troop rail | +8 squad; utility line; cost exponent 1.35; visible slots represent all ordinary/veteran bodies | `squadRepresentation` sampled count/veteran/density unit coverage through 9,999 bodies plus actual `runtime-combat` grouped damage/cap regressions; E-COMBAT volley drain. Final natural high-population balance remains open. |
| UP-02 | Damage, +1 to 99 power | Raises every round's base power; exclusive with Ordnance; cost exponent 2 | `applyUpgrade → fireBurst.power`; unit + exclusivity; browser damage pending |
| UP-03 | Ordnance, tiers 1–8 | +2 power and ×0.94 cadence/tier (1.2 lower rail), exclusive with Damage; massive round identity must reflect true hit/effect | Unit tradeoff/exclusivity; projectile reviewer owns muzzle/collision/damage/motion evidence |
| UP-04 | Fire Rate, +0.4 to 40 volleys/s | More firing opportunities and faster earned pressure, cost exponent 1.8; capacity must not negate upgrade | E-COMBAT delivers 52/56/60/64 volleys in 10 seconds at 5.2/5.6/6/6.4. E-RATE-CAP fixes the fractional extra tier. **High-rate saturation still reproduced a real no-op; packet repair and regression pending.** |
| UP-05 | Multishot, tiers 1–5 | 2–6 rounds/source; damage/round ×0.88^(rounds−1), widening fan | Unit tiers/factor; multi-target and boss round-count evidence pending |
| UP-06 | Plating, +2 current/max to 40 | Each plate absorbs ≤4 damage, breaks; one regenerates/20 combat s | Unit absorption+alias+cap; E-MECHANICS confirms actual absorption and timed regeneration/pause |
| UP-07 | Reserve, acquisitions 1–2 total | One protected redeploy per reserve; utility; no rebuy after both used | New unit regression; natural mid-run recovery pending |
| UP-08 | Pierce, +1 to 24 extra targets | +1 additional distinct target before stop/bounce; cost exponent 1.9 | Unit stat/cap; swept ordering/re-hit/browser pending |
| UP-09 | Critical, tiers 1–17 | +3 percentage points/tier to 50%; real critical impact doubles damage | Unit cap; deterministic hit/ricochet crit behavior pending |
| UP-10 | Velocity, +15% to 2.4× base | Earlier arrival and higher speed with swept collision; gates share cap | New no-op regression; speed/muzzle/motion pending |
| UP-11 | Taming, tiers 1–3 | First hit only: 6/12/18% convert chance; 2/3/4 ally cap; 8 s on-field ally; −6% round damage/tier; bosses/elites resist | Unit tiers; E-MECHANICS confirms tier-three real conversion/cap/ally damage/expiry/pause; full tier/pool/natural use pending |
| UP-12 | Logistics, tiers 1–5 | 4/8/12/16/20% wave-clear bank interest; takes build line; banked supply can break item cap at full price | Unit tiers/supply; E-MECHANICS confirms real clear and boss interest with no repeated modal award |
| UP-13 | Veteranize, valid repeated conversions | Two ordinary bodies → one veteran; squad −1, veteran +1; two 1.05× barrels; last casualties; ≥6 squad and ≥2 ordinary | New invalid-body unit; render/count/muzzle/full-volley browser pending |
| UP-14 | Ricochet, tiers 1–3 | 1–3 bounces, each 60% of previous hit; pierce consumed first; target within allowed nearby range | Unit cap, candidate spatial geometry; actual ordering/crit/hit identity pending |
| UP-15 | Shock, tiers 1–3 | 12/24/36% arc chance; nearest visible second enemy receives60% and brief halt; −7% round damage/tier | Unit tiers; `updateBullets` arc/warden/cap and halt-clock tests pending |
| UP-16 | Frost, tiers 1–3 | Every hit chills by11/22/33% for1.6 combat seconds, refresh; −5% round damage/tier | Unit tiers; E-MECHANICS confirms tier-three actual march/timer/pause; refresh/pool/natural use pending |

Common controls: four ordinary build lines, two paid picks/visit, six base items +2/boss, utility exemptions, free boss reward bypass of breadth/item purchase limits, mutual-exclusive weapon forms retained. Unit evidence covers atomic insufficient funds, rising prices, item/line/pick limits, supply break and invalid numbers. Browser evidence must verify truthful disabled copy and current data, not only static DOM counts.

## Troop roles and combat effects

| ID | Feature | Actual role | Evidence / remaining work |
| --- | --- | --- | --- |
| SQ-01 | Rifleman | Default individual unit when no mapped build line owned | `squadRoleForSlot` unit; actual sprite/muzzle review pending |
| SQ-02 | Heavy | Damage/Ordnance visual role weighted by tier; same squad-wide purchased stats | Role unit; distinct silhouette and correct ordnance source pending |
| SQ-03 | Gunner / Scatter / Bulwark | Fire Rate / Multishot / Plating role silhouettes | Role mapping unit; visual identity pending |
| SQ-04 | Lancer / Marksman / Runner / Trick | Pierce / Critical / Velocity / Ricochet role silhouettes | Source role map; browser all variants pending |
| SQ-05 | Veteran | Larger readable individual, two barrels, latest-body casualty priority | Core conversion unit; no oversized distortion or barrel misalignment pending |
| FX-01 | Ordinary player round | Base auto-fire: real travel and damage, no arbitrary lane miss | E-COMBAT torso/hull damage, actual miss boundary and interpolation checks; final candidate motion and combination replay pending |
| FX-02 | Large player round / tracer bloom | Ordnance/veteran/critical visual must distinguish projectile core from harmless glow | Owner-specific audit workstream; **not closed by this matrix** |
| FX-03 | Frenzy core and bonus rounds | Core ×1.25 power; 2 extra55%-power fan rounds; rate ×1.42 and velocity ×1.18 | Source; real cadence/cap/motion pending |
| FX-04 | Critical hit | Double damage at emission; show corresponding impact; no phantom visual damage | Source; deterministic collision assertions pending |
| FX-05 | Pierce / ricochet | Multiple distinct hits with physical path and ordered impact | Geometry unit baseline; runtime fixtures pending |
| FX-06 | Shock arc / frost chill | Actual secondary damage/halt / slowed march, clearly legible effect | Source; actual target-state comparison pending |
| FX-07 | Tamed ally shot | Converted unit stays/fights in-world for8s; does not block end-of-wave clear | E-MECHANICS confirms actual damage, holding position, expiry and immediate wave clear; natural use pending |
| FX-08 | Hostile lane missile / demolition shell | Telegraph → muzzle → warned lane → squad damage, actual radius matches core | E-COMBAT real large shell damages squad and crosses warned lane, with genuine ordered motion frames; later muzzle changes/final fairness replay pending |
| FX-09 | Reflected round | Enemy reflector and Marshal return a real damaging shot toward squad | Source; reverse/collision/danger readability pending |
| FX-10 | Hostile muzzle sparks | Former zero-damage escort missiles removed; brief decorative particles accompany the one real damaging shell | `099620a`; combat motion fixtures verify the damaging core; final combined-source replay pending |
| FX-11 | Muzzle flash / ground wash / tracer bloom | Decorative firing feedback tied to emitted rounds | Source; frame alignment and no flash on skipped volley pending |
| FX-12 | Hit flash / blood/sparks / corpses / debris / scorch | Decorative impacts/death, bounded life/caches/pool reuse | Candidate particle reset; pixel/motion/pool stress pending |
| FX-13 | Floaters / combo / frenzy cue | Correct values and timer; combo score-only, no duplicate economic payout | Unit reward claims; real visual clutter/overkill count pending |
| FX-14 | Camera shake / hit stop | Impact feel respecting reduced motion; no hidden time debt | Source; frame pacing and reduced motion pending |

## Enemies, formations and waves

| ID | Type / behavior | Gameplay effect | Evidence / remaining work |
| --- | --- | --- | --- |
| EN-01 | Grunt | Base1HP/contact1, steeper1.62^wave curve; reward13/density | Core scaling and restored density regression; visible melt pending |
| EN-02 | Gunner | Base1HP, warned shot targeted at current lane, locks warning | Source attack path; telegraph/muzzle crossing pending |
| EN-03 | Shield | Base3HP plus shield behavior, distinct silhouette | Source damage layers; shield/body critical/pierce evidence pending |
| EN-04 | Heavy | Base4HP/contact3, slow approach, higher reward39/density; warned rifle fire from Wave 7 | Core scaling; rifle origin, hit and dodge browser checks |
| EN-05 | Demolition | Base2HP, delayed larger lane hazard | Source warning; real safe escape/time pending |
| EN-06 | Sprinter | Base1HP, faster movement; appears wave2+ | Composition/scaling units; visible motion and sweep pending |
| EN-07 | Reflector | Base3HP, reflects first hit then behaves normally; wave6+ | Source `reflected` state; reuse/reflection tests pending |
| EN-08 | Swarmer | Base2HP, splits into2 grunts on death; wave8+ | E-MECHANICS confirms two real children/one reward; saturated capacity/pooling pending |
| EN-09 | Warden | Base2HP; nearby allied damage factor0.65, never protects wardens | Unit + E-MECHANICS confirms actual range/damage/nonstacking/dead-source limits; natural marking review pending |
| EN-10 | Bulwark | Base6HP; per-hit damage cap2; counter is rate/coverage; warned shells from Wave 10 | `encounters.test`; shell origin, hit and dodge browser checks |
| EN-11 | Sapper | Base1HP/contact4; death blast harms nearby enemies; full breach damage | `encounters.test`; chain/contact/double-kill browser pending |
| EN-12 | Technical | Base6HP/contact3, moving warned ranged fire; wave7+; reward46/density | Core vehicle/reward regression; collision/visual scale pending |
| EN-13 | Transport | Base14HP/contact6, spills4 grunts on destruction; wave9+; reward80/density | Core reward regression + E-MECHANICS four children/placement/no duplicate reward; saturated budget pending |
| EN-14 | Warden Prime | Elite, stronger/wider aura, own ranged cadence and reward | Elite roster unit; normal→elite→normal pool regression pending |
| EN-15 | Bulwark Prime | Elite, larger hp, hit cap3, ranged pressure | Elite roster unit; per-hit cap/visual warning pending |
| EN-16 | Demolisher | Elite sapper, demolition volleys and blast | Elite roster unit; chain and death reward pending |
| EN-17 | Formation vocabulary | wall, wedge, column, staggered, protected-core, split-lane | Source generator and lane unit; actual silhouette/overlap pending |
| EN-18 | Surge / strafe / elite events | Seeded schedule fromwave4; wave4 introduces elite; boss waves exclude elite | `encounters.test` deterministic schedule; motion/delayed strikes pending |
| EN-19 | Contact / breach | Contact and leaks cause actual troop/plate loss; leaks half except sapper/elite full; min1 | Damage/breach units; input invulnerability/recovery/pause pending |
| EN-20 | Kill visibility | Ordinary enemies can take hits as soon as their bodies are visible, including in fog or partly behind the HUD | First-exposed-hit and concealment checks; visible-lifetime instrumentation |
| EN-21 | Wave completion | Wait for live threats; charmed allies do not impose dead time; clear opens current armory | Source; natural full wave and no endgame softlock pending |

All scaled HP/contact values remain finite through wave1,000,000; ordinary waves retain exact pre-repair curves. Unit proof is in `progression-recovery.test.mjs`. This is numeric stability, not high-wave balance acceptance.

## Gates, bosses and boats

| ID | Feature | Behavior | Evidence / remaining work |
| --- | --- | --- | --- |
| GA-01 | +10 Squad | Gain10 within supported troop bound | `applyGate` units; positive tutorial natural contact pending |
| GA-02 | −6 Squad | Lose squad to survival floor; displayed penalty and neutral option | Core test; readability/timing pending |
| GA-03 | +16 Squad / −12% Rate | Both apply; rate cost cannot be offered already at floor | New full-cost offer regression; gameplay pending |
| GA-04 | +1 Power / Wide Form | +1 power, density−1 down to−3; actual wider formation | New density regression; visible width/road containment pending |
| GA-05 | +6 Plates / −2 Squad | Current and regenerating capacity+6, squad−2 | Before/after real-damage reproduction; browser HUD pending |
| GA-06 | +22% Rate / −3 Plates | Real defense and capacity−3, rate×1.22 | Before/after real-cost unit; browser consequence pending |
| GA-07 | +25% Velocity / −4 Squad | BulletSpeed×1.25, troop cost; cap-aware offer | Full-cost generation unit; motion consequence pending |
| GA-08 | Neutral lane / one resolution | No effect for neutral, encounter resolves once, no hidden second grant | Core lane/resolve unit; natural passage pending |
| BO-01 | Redline Juggernaut | Armor counter favors Pierce/Crit; phase shifts and real shots; counter preview before the preceding armory choices | E-BOSS/E-BALANCE exact phase/shot records; 6,000-HP prototype and greedy elemental 64.25-second fight still under pacing review; new advance guidance needs final browser check |
| BO-02 | Bridge Reaper | Counter favors Rate/Velocity, lateral boss motion | Source; actual per-archetype motion/escort distinction needs review |
| BO-03 | Iron Marshal | Every fifth hit reflects; Multishot reduces hull resistance | Source; weighted/packet hit count and reflected threat under saturation remain open |
| BO-04 | Scarlet Engine | Barrage; current intact plates at spawn improve damage gate and absorb shots | Source; advance guidance now distinguishes current plates from capacity; final defense/attack phase evidence pending |
| BO-05 | Aim / safe-gap / suppression / escorts / cascade | Warned lane pressure with a reachable escape lane | Source; safe gap, ordering, overlap fairness pending |
| BO-06 | Phase transitions / enrage | hp thresholds64%/28%, no damage-delay invulnerability; enrage45s→105s | Source; actual uninterrupted phases/stall resolution pending |
| BO-07 | Boss death / free reward / next chapter | Pay once, clear threats, visible payoff, exactly one free valid grant, new paid picks | Unit rewards; runtime reset/transition browser pending |
| BT-01 | Approach / docking / troop delivery | First9s, interval24s, channels alternate, deliver3–8 once, depart/despawn | `boats.test` passes deterministic lifecycle; pixel/offload realism pending |
| BT-02 | Fleet/reset/caps | ≤2 active boats; no duplicate award, frozen on pause, reset run | `boats.test`; real pause/restart and sprite scale pending |

## Meta, sound, renderer and lifetime behavior

| ID | Feature | Behavior | Evidence / remaining work |
| --- | --- | --- | --- |
| ME-01 | Veteran Rifles tiers1–20 | Accumulates tier progress; +1 start power every4 tiers | `meta.test`; info progression must state milestones |
| ME-02 | Standing Reserve tiers1–20 | +4 start squad/tier | `meta.test`; natural larger starter run pending |
| ME-03 | Scavengers tiers1–25 | +4% earned salvage/tier | Unit exact rewards; run-end display pending |
| ME-04 | Supply Lines tiers1–25 | +6% offline rate/tier,8h cap | Unit exact accrual; browser load/display pending |
| ME-05 | Sanitation / migration / private mode | Known finite tiers/totals preserved; invalid data discarded safely | Candidate + new normalize/save/record tests; storage browser pending |
| AU-01 | Firing / kill / explosion | Correspond to actual events; bounded audio graph/work | Source methods; listening, mute and dense audio profiling pending |
| AU-02 | UI / purchase / streak / boss cues | Meaningful distinct feedback; autoplay handled | Source; interaction listening/pause audit pending |
| RE-01 | Cached environment / projection | Straight planar bridge, coherent ocean, correct layer occlusion | Projection unit tests; reference pixel comparison pending |
| RE-02 | Individual sprite LOD / DPR | Preserve actual separate units; adaptive scale justified by measured cost | Source; render-vs-rAF and full stress pending |
| RE-03 | Visibility / resize / rotation / bfcache / context recovery | No black frames/stale surfaces/catch-up deaths/input latch | Source hooks; explicit browser fault matrix pending |
| RE-04 | Pools, arrays, particles, text updates | Bounded counts and complete reuse reset; no persistent heap trend | Candidate tests + source; full5min soak pending |
| RE-05 | Asset budget/provenance | Runtime derivatives only; no source masters, missing requests or oversized duplicates | Asset manifest/browser requests pending |

## Reproduced progression defects and disposition

Pure-function before/after evidence: `docs/recovery/2026-12-07/progression-reproductions.json`, baseline `f213a7b`, fixed source `5c06682` (following `1d05226`). This file records actual function outputs, not screenshots or performance claims.

| Defect | Baseline reproduction / root cause | Fix / regression | Current status |
| --- | --- | --- | --- |
| PROG-01 P1 | Fortify changed armor6 but plates/capacity stayed2; overclock similarly paid no live defense cost | Normalize plate gates and alias; `plating gates alter real damage absorption...` | Unit verified; integrated browser pending |
| PROG-02 P1 | Wide Form from default density0 clamps to0, grants free power | Allow−3 density, filter non-effective trades; full-cost gate test | Unit verified; visual bounds pending |
| PROG-03 P1 | Velocity at2.4 and other maxstats accept points/picks for no change | Actual stat cap checks, reward exclusion | Unit verified; UI disabled pending |
| PROG-04 P1 | Used reserves can be bought indefinitely, contradicting locked finite-run design | Acquisition tier limit2 across paid/free | Unit verified; natural survival retune pending |
| PROG-05 P1 | 8 troops/7 veterans can buy another 2→1 conversion | Require2 ordinary bodies | Unit verified; displayed requirements pending |
| PROG-06 P1 | Direct free reward permits Damage+Ordnance; fallback offers locked/capped cards | Keep exclusivity, remove invalid fallback, allow valid breadth exemption | Unit verified; exhausted-pool runtime branch pending |
| PROG-07 P1 | Spend240 of500 supply; ledger stays500 while bank260 | Ledger cannot exceed remaining bank | Unit verified; browser repeated spending pending |
| PROG-08 P1 | Enemy HP becomesInfinity at high waves | Existing ordinary curve retained, finite1e12 rail | Unit verified through1m waves |
| PROG-09 P1 | Wave config omits density; all difficulty kills pay13 | Return actual density; live call now pays26/13/10 per grunt | Unit verified; actual difficulty balance pending |
| PROG-10 P2 | Technical/transport fall through to grunt13 reward | Add declared46/80 vehicle rewards | Unit verified; live reward display pending |
| PROG-11 P2 | Initial armor HUD0 despite2 real plates; upgrades leave alias stale | One live resource with synchronized alias | Unit verified; browser pending |
| PROG-12 P2 | Overkill feedback reports more casualties than squad contained | Lost count is actual casualties; invalid damage safe | Unit verified; browser floater pending |
| PROG-13 P1 | Profile arithmetic can overflow or admitinvalid values after load | Normalize writes and end-of-run arithmetic; clamp finite totals | Unit verified; browser storage pending |
| PROG-14 P1 | Troops beyond the visible cap ceased contributing damage despite the Squad promise | Partition all ordinary/veteran bodies over visible sources; preserve per-body armor caps | Unit and E-COMBAT verified; aggregate balance retuning remains open |
| PROG-15 P1 | Repeated +0.4 additions left 39.99999999999992 and sold an expensive 88th tier | Snap machine roundoff to the supported rail, reject dead paid/free tiers | E-RATE-CAP; final disabled-card check pending |
| PROG-16 P1 | Three random free rewards could all close an unintended fourth line | Preserve at least one useful owned-line choice, useful utility fallback when appropriate | E-REWARD; final browser pending |
| PROG-17 P1 | Restored damage exposes overlong runs and the original opening boss dies before any attack | Exact boss telemetry; isolated health/late-pressure prototypes | E-BOSS/E-BALANCE prove original defects and partial improvement; full 500-run and live-play gates remain open |
| PROG-18 P1 | Live awards, Logistics and startup cache can exceed exact integers or propagate invalid credits despite safe purchase/profile bounds | Shared bounded counter addition; interest/cache feedback reflects credited capacity; memory/storage profiles agree | Actual-function before/after in `currency-counter/`, three regression tests; natural-play and browser claims excluded |

## Remaining work and evidence honesty

All rows marked browser pending remain open until tied to final-candidate observations. Gameplay semantics repaired in pure functions still require on-screen demonstration and subjective feel review. The runtime policy harness uses actual fixed-step `update()` with no stat/wave advantages, while steering and shopping are scripted policies; its output must not be described as human natural gameplay. Existing `balance.mjs`/`balance2.mjs` model tests do not include all current build limits or real collisions and must not be cited as runtime balance proof. The mandate's raw frame, 60s stress,5min soak, visual-score, input, natural-play and clean integration gates remain independent requirements.

### December 8 continuation evidence

EN-08, EN-13 and EN-21 have actual-function regressions for FIFO child
admission at the existing actor cap and wave-clear blocking while children
are pending. The Chromium mechanics witness exercises the saturated transport
and both unpainted descendant death sequences. It keeps live-paint counts
separate from emergence/impact/collapse presentation. See R043 and R044 in
the register for scope. Vehicle artwork and collision alignment are separate
candidate checks.

EN-12 and EN-13 now use restored original vehicle artwork and corresponding
physical silhouettes. The isolated replay checked actual hostile and allied
muzzles and held death frames at four viewport sizes. The optimized contact
solver retained the sampled silhouette geometry and scoped timing. See R054
and the continuation checkpoint for combined evidence limits.
