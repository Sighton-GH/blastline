# BLASTLINE

BLASTLINE is an instant-play, endless bridge shooter. Steer a growing blue squad across three lanes, auto-fire through dense red formations, choose gate tradeoffs, defeat a boss every third wave, and specialize a build until the line finally breaks.

Every deployment is a fresh run. Redeploying resets the run's score, points, reserves, purchases, and combat upgrades. Leaving mid-run keeps a checkpoint from the start of the wave or the open Armory, and the home screen offers to resume it. Salvage, permanent readiness upgrades, sound preference, and personal bests stay on the player's device.

## Play

- Choose Recruit, Veteran, or Elite. Veteran is the default.
- Drag, touch, use A/D, or use Left/Right to steer freely. On an upright phone the squad follows your finger. On tablets and sideways phones, rest a thumb anywhere and a short drag covers the whole road; a tap sends the squad to that spot.
- Shooting and forward travel are automatic.
- Use the top-right control, Space, or P to pause and open the run dashboard.
- Keep a kill streak alive to multiply score, up to ×10 at 300 kills. Fill the Frenzy meter for a burst of extra fire.
- Music and sound effects start with your first tap. The menu and the pause screen have a switch for each.
- Spend points in the Armory after each wave clear, by click, tap or the number keys. Cards say when they are new, when they suit the next wave, and when they beat the next boss. You start with five upgrade options and unlock the full catalog by clearing Wave 6. Boss victories also grant one free upgrade before the shop. Open Shop from the pause dashboard to use any paid picks left from the previous clear.
- Recruit, Veteran and Elite are three different fights. Elite sends more of everything and pays 40% more salvage.
- Up to two reserve lives bring back a good part of the squad you started the wave with, protected for a moment.
- Reinforcement boats sail in beside the bridge during play, tie up at the rail, and put a small wave-scaled squad top-up ashore.
- From Wave 4, some waves are fronts that lean on one kind of enemy. Every run deals them in its own order, and the Armory names the next one before you buy.
- Every run deals three missions that pay salvage. The daily run gives everyone the same waves and missions for a day, with no permanent bonuses.
- Gates can double a thin squad, or triple any squad for one wave.
- After its own special attack each boss opens a weak spot. Stand in the blue strip to hit it.
- Salvage buys eight permanent field upgrades and two squad looks. Two more looks are earned by the waves you reach.
- SHARE SCORE makes a picture of the run on your device, ready to send or save.
- The results say what cost you the most soldiers and how close the next goal is. Your best wave and score are called out the moment you pass them.

The sky moves on after every boss, from morning through sunset to a moonlit night.

There is no final wave. Continue from the Armory to start the next wave.

## Architecture

- Static HTML, CSS, Canvas 2D, and JavaScript modules; no backend or install flow.
- Static environment prerendered to an offscreen canvas and composited into the combat canvas every frame, with context-loss, visibility, and bfcache recovery so the background can never stick black.
- Fixed-step simulation with clamped catch-up and render interpolation.
- Pooled combat entities, a 12×16 spatial collision grid, swept projectile collision, sprite LOD, and bounded effect/audio/text caches.
- An original score (`src/music.mjs`) and every sound effect (`src/sound-bank.mjs`) are computed in the browser. There are no audio files to load or license.
- One canvas draw per animation callback in play. Menus draw a few times a second, and 120 Hz touch screens draw at 60. Sharpness follows measured frame times in four steps (`src/quality.mjs`), and the two lowest also skip the costliest finishing touches. Open the game with `?fps` to read a device's real frame rate on screen. The full squad and enemy representation remains present during stress validation.
- Runtime WebP assets under `assets/blastline/`; source masters are never requested by the game.

## Verify

```bash
npm ci
npm run browsers:install
npm test
node --check src/game.js
node --check src/core.mjs
npm run validate
```

The complete acceptance-duration stress and soak run is:

```bash
npm run validate:full
```

Fresh browser screenshots, comparison boards, runtime metadata, and machine-readable reports are written to new timestamped directories under `docs/visual-audit/recovery-2026-12-07/`. Browser validation serves an immutable snapshot and records exact source hashes. See `docs/VALIDATION.md` for thresholds and failure interpretation, and `docs/RECOVERY_REGISTER_2026-12-07.md` for open recovery work.

The historical aggregate balance models are regression witnesses, not duration or difficulty acceptance. `tools/runtime-balance-validation.mjs` runs the actual simulation; `tools/human-rate-gameplay-validation.mjs` exercises real-time native controls and records motion. The December recovery is still in progress: stress performance, final balance and complete natural-run acceptance have not yet passed.

## Deployment

Updating `main` on GitHub triggers Cloudflare Workers Builds for
[`blastline.sighton.ca`](https://blastline.sighton.ca). Check the `Workers Builds: webgame`
status on the commit, then reload the site. Scripts can stay in cache for a few
minutes; use a fresh query string when checking which version is live.
`npm run deploy` runs Wrangler manually and is not the normal deploy path.
