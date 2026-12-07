# BLASTLINE recovery register — December 7, 2026

Acceptance contract: `CODEX_BLASTLINE_RECOVERY_MANDATE.md`. Intake main:
`f213a7b865536c5a87d68ae894424de8d2d071de`. Prior candidate:
`efb7d9f127c6899f9b6201567e7dfead709d8c97`.

This is an active engineering register, **not a completed release certificate**.
Evidence, tests, and exact revisions are added as work is verified. Historical
August/September validation results are not evidence for this candidate.

## Defects and acceptance evidence

| ID | Severity | Reproduction / expected and actual | Root cause / affected system | Repair and regression evidence | Status |
|---|---|---|---|---|---|
| R001 | P1 | Send a ricochet toward a target below it; kill the target first. Round must expire but continues below the screen and occupies capacity. | Player projectile cleanup has no upper depth or lifetime bound. | Combat workstream; exercise reverse trajectories and bounded lifetime. | Fixed in `099620a`; runtime/unit and dated combat browser evidence; final integration replay pending |
| R002 | P1 | Boss warns an outer lane and fires from a side muzzle. Round should cross the warned lane but arrives near center. | Horizontal velocity assumes a constant flight duration unrelated to source depth/speed. | Solve actual intercept and test warning, motion and damage together. | Fixed in `099620a`/`55b22c0`; actual warned-lane damage and motion fixtures; final replay pending |
| R003 | P1 | Choose Fortify/Overclock. Advertised plating benefit/cost should affect defense. | Gates modify legacy `armor`; damage uses `plates`. | Progression repair plus direct state/damage tests. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R004 | P1 | Choose Glass Cannon from the initial formation. Width cost should be real. | Negative formation value is clamped back to zero. | Legal wider formation range and eligible gate costs. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R005 | P1 | Exhaust the previous armory's picks, defeat next boss, choose free reward. New shop should allow fresh picks. | Boss reward entry does not reset `armoryPicks`. | Reset at genuine new visit; preserve pause-shop limits. | Implemented `256956b`; regression passes; final browser/visual confirmation pending |
| R006 | P1 | Purchase at supported stat limit. Points must not buy a no-op. | Tier-only cap checking disagrees with runtime stat caps. | Effective-change eligibility and numeric edge cases. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R007 | P1 | Spend logistics interest normally then try breaking item cap. Spent funds must not remain eligible. | Interest ledger exceeds remaining bank. | Clamp ledger on every transaction. | Implemented `6b728e3`; regression passes; final browser/visual confirmation pending |
| R008 | P1 | Run old stress validator. It reports rAF cadence although only every third frame is drawn. | Test-specific render skipping, tiny enemies, hidden boss and skipped sprites; no raw presented cadence. | Remove shortcuts; retain all original performance thresholds; record actual draws/raw intervals. | Shortcuts removed `256956b`/`d533c0e`; honest measurements still fail; optimization in progress |
| R009 | P2 | Read starting defense in HUD/pause. Display should match actual defense. | HUD renders legacy armor=0 while live plates=2. | Display current/max plating consistently. | Implemented `256956b`; regression passes; final browser/visual confirmation pending |
| R010 | P2 | Inspect hostile massive shot. Opaque visual body must agree with damaging radius. | Explicit oversizing and long opaque effect are unrelated to collision footprint. | Shared projectile size/role and real motion sequence. | Implemented `099620a`/`bd57ae7`; true-core/motion tests pass; final visual replay pending |
| R011 | P1 | Clean `npm ci`, then `npm run validate`. Browser dependency must be reproducible. | Playwright imported but absent from manifest/lock. | Pin dependency; install browser; run from clean install. | Fixed `4532541`; pinned Playwright, Chromium/Firefox/WebKit launched; full final gates pending |

| R012 | P1 | At exact 60Hz render alpha=0, fresh tracers collapse to points. Expected visible travel trails through all interpolation phases. | Tail chosen from the same interpolated fixed-step segment as the head. | `bd57ae7`: finite age-limited velocity trail; render regression and browser interpolation fixture in `2494df5`. | Fixed; final integrated visual replay pending |
| R013 | P1 | New distant reinforcements paint over nearer survivors; boss always paints last. | Rendering uses spawn-array order. | `43f61de`: shared interpolated depth order, stable ties, no simulation-array reorder; two regression cases. | Implemented; pixel review pending |
| R014 | P2 | Boss/status hit flashes create large bright ellipses across neighboring units. | Screen compositing against the whole live canvas; effect shape independent of sprite. | `43f61de`: pre-baked sprite-alpha masks and phase art; measured barrels drive glow. | Implemented; before/after profile and pixel review pending |
| R015 | P1 | Buy Squad after the individual rendering cap. Troop count rises but total firing power does not. | No representation weight for offscreen bodies; veteran classification overcounts when compressed. | `c2a415b`/`7dfe1ed`: exact ordinary/veteran representation and per-body shield/armor limits. | Unit/runtime verified; natural balance recalibration in progress |
| R016 | P1 | Steer a large wide formation to the road edge. Distinct columns collapse onto one clamped X. | Independent per-slot clamping instead of coherent whole-formation containment. | `7dfe1ed`: constrain the whole formation center, preserve distinct columns and accurate targeting. | Unit and actual portrait/landscape control fixtures pass; resized layouts inspected |
| R017 | P1 | Adjacent Fire Rate upgrades can emit the same number of volleys. | Countdown resets to a fresh interval, losing fractional remainder each tick. | `7dfe1ed`: preserve countdown remainder. | Browser counts at5.2/5.6/6/6.4 produce52/56/60/64 volleys over10s; separate capacity concern R025 remains |
| R018 | P0 | Native Deploy fails on intermediate `d533c0e` with `DISABLED` undefined. | Removing the webdriver mute shortcut left one stale ambient-start guard. | `b31c82d` removes stale reference; `43f61de` contains actual audio unlock regression under webdriver. Failed browser report retained. | Fixed; native Deploy replay required on final source |
| R019 | P1 | Dense simultaneous kills create unbounded noise nodes and overlapping volume. | Kill/explosion cues lacked aggregation; completed graph nodes not explicitly disconnected. | `fbad3a1`: 32 total SFX voices, clustered cues, onended disconnect; 500-event regression and mute audit. | Unit verified; real browser audio/soak pending |
| R020 | P1 | 320px HUD places Pause offscreen and upgrade information buttons are undersized. | Desktop dimensions/positioning survive compact layout; icon-only small hit targets. | `256956b`: bounded compact grid, 44px controls, readable cards, modal focus/keyboard repair. Genuine intake screenshots retained. | Implemented; all-size responsive replay pending |
| R021 | P1 | Rifle core traverses a grunt's visible upper torso with no damage in portrait and landscape. | Ordinary collision tests cover the ground footpoint rather than the drawn body. | Reproduced on `8f343b3`, genuine before frames retained; cached body geometry under repair. | Open |
| R022 | P1 | Corrected full-squad DPS produces very long ordinary runs. | Previous balance relied on lost firepower; actual-runtime trial survives695–900+s and censored observations. | Gradual post-wave4 growth prototype, to be tested after body hits are corrected. | Failed34/60 diagnostic retained; browser crash investigation and complete matrix pending |
| R023 | P2 | Landscape boss HUD covers the boss head and combat badges intrude on actors. | Centered multi-row HUD overlaps the boss's projected body. | `7f862a9`: compact bar/hint over left ocean; responsive combat badges. | Genuine portrait/landscape screenshots inspected; final integrated replay pending |
| R024 | P2 | Capture labels imply a free boss reward and visible dense combat, but show paid armory and enemies near the hidden horizon. | Fixture setup does not match the claimed visual state. | Correct pause/paid/free-reward states and place the same dense actors at visible engagement depth. | Validation tooling repair in progress; original images retained |
| R025 | P1 | Extreme rate/spread/veteran volleys may hit the1000-projectile budget and stop gaining cadence. | A single deferred volley can block the next due volley. | Measure a legally obtainable advanced build, then preserve logical firepower within bounded visual capacity. | Open hypothesis requiring reproduction; ordinary-cadence test is insufficient |
| R026 | P2 | Sprinter, reflector and swarmer look like the same grunt despite different behavior. | All share the same unmodified sprite frames. | Bake gold chevrons, silver mirror armor and three violet capsules into existing red silhouettes/LODs. | Candidate implemented; actual pixel inspection pending |
| R027 | P1 | Gun-truck shells and converted ally rounds use generic origins unrelated to their weapons. | Shared infantry offset applied to vehicle; ally shot starts near feet. | Audit shared enemy/vehicle muzzle transforms and corresponding flash. | Source finding; real-browser reproduction/repair pending |

## Baseline evidence

- Clean clone and fetch succeeded; no pre-existing local changes or root `AGENTS.md`.
- GitHub open issue and PR collections were empty at intake.
- `npm ci` succeeded; `npm test`: 67 passed, 0 failed, 0 skipped on intake main.
- Live production home, deployed run and pause screen inspected through connected
  Chrome at 1280×665. No console warnings/errors returned for those interactions.
  Exact served source revision is not yet verified; this is not local evidence.
- Independent combat, progression and validation reviewers are active. Every
  proposed defect still requires executable/browser evidence before closure.

## Remaining acceptance work

Complete current-source feature matrix, natural runs on every difficulty, projectile frame evidence,
current browser matrix, 20 boss cycles, runtime-consistent balance seeds,
60-second throttled stress, five-minute soak, independent visual review, source
revision and deployment verification, reviewed branch consolidation/archival.

Chromium CDN installation failed. Official Debian rootless Chromium headless-shell
installation succeeded, alongside Playwright Firefox and WebKit. These are real
headless browser engines; physical mobile hardware and display presentation have
not been tested. No failed gate is recorded as passed.
