import {
  ACTIVE_STATES,
  addSafeCounter,
  DIFFICULTIES,
  GAME_STATE,
  LANE_CENTERS,
  LANE_HALF_WIDTH,
  LANE_LIMIT,
  ENGAGEMENT_Y,
  HAZE_ENTRY_Y,
  ENEMY_BREACH_Y,
  MAX_ACTIVE_ENEMIES,
  MAX_TROOPS,
  SHOP_BY_ID,
  armoryOptions,
  nextArmoryUnlock,
  isNewThisVisit,
  applyBossReward,
  applyGate,
  applyTroopDamage,
  isUpgradeCapped,
  isLineLocked,
  isItemCapped,
  itemCapFor,
  buildItemCount,
  buildLines,
  createSquadRoleSelector,
  MAX_BUILD_LINES,
  MAX_PICKS_PER_VISIT,
  UNCAPPED_UPGRADES,
  enemyHitPoints,
  exclusiveLockFor,
  ECO_INTEREST_PER_TIER,
  TAME_DURATION_SECONDS,
  enemyContactDamage,
  projectileDamageFactor,
  PLATE_REGEN_SECONDS,
  BOSS_ENRAGE_AT,
  BOSS_ENRAGE_RAMP,
  BOSS_ENRAGE_MIN,
  bossAttackPatternCount,
  MAX_PLATES,
  clamp,
  claimKillReward,
  createCleanRun,
  format,
  formatCompact,
  gateText,
  getWaveConfig,
  laneBounds,
  laneCenter,
  laneContains,
  lerp,
  makeGateEncounter,
  makeGatePair,
  multiplierGate,
  returnBorrowed,
  mulberry32,
  nearestLane,
  normalizeDifficulty,
  pickBossRewards,
  purchaseUpgrade,
  resolveGateEncounter,
  reviveSession,
  shopPrice,
  squadColumnCount,
  squadRepresentation,
  stateAfterBossDefeat,
  stateAfterTroopDamage,
  upgradeTier,
  visibleSquadCount,
} from './core.mjs';
import {
  SAPPER_BLAST,
  WARDEN_AURA,
  breachDamageFor,
  bulwarkHitCap,
  cappedHitDamage,
  eliteForWave,
  eliteHitPoints,
  eliteRewardPoints,
  planWaveEvents,
  sapperBlastDamage,
  wardenAuraFactor,
} from './encounters.mjs';
import { drawBlueSoldier, drawBossCombatant } from './production-render.mjs';
import { drawEnemyCombatant } from './enemy-render.mjs';
import { loadProfile, saveProfile, normalizeProfile, offlineAccrual, recordRunEnd, startingBonuses, purchaseMeta, metaCost, metaTier, META_BY_ID, META_TRACKS, META_KEY } from './meta.mjs';
import { EMPTY_RECORDS, normalizeRecords } from './records.mjs';
import { RUN_SAVE_KEY, serializeRunCheckpoint, restoreRewardChoices, loadRunCheckpoint, writeRunCheckpoint, clearRunCheckpoint } from './run-save.mjs';
import * as audio from './audio.mjs';
import { createEnemyBuckets, clearEnemyBuckets, indexEnemy, findAimTarget, collectProjectileHits } from './combat-geometry.mjs';
import { enemyHull, prepareEnemyHitGeometry, prepareProjectileSweep } from './enemy-hit-geometry.mjs';
import { frenzyChargeTarget, runLesson, runOverHooks, streakMilestone, streakMultiplier } from './momentum.mjs';
import { createSpriteBank, killPopPose, paintGlow, paintShockRing, paintStarburst, paintTracer } from './fx-sprites.mjs';
import { frenzyLook, paintFrenzyEdge, traceFrenzyStreaks, FRENZY_RELEASE } from './frenzy-fx.mjs';
import { SKY_CHAPTERS, WAVES_PER_SKY, skyChapterForWave, paintMistySky, fadeDown, paintSeaLight, paintAmbientLight } from './sky.mjs';
import { enemyOpacity, measureEnemyVisibility, recordEnemyExposure, recordEnemyDraw, recordEnemyDeath } from './enemy-visibility.mjs';
import { splitDeathPose } from './split-death-presentation.mjs';
import { gateChoiceView, gateSignLines } from './gate-labels.mjs';
import { MAX_PACKET_VOLLEYS, MAX_LOGICAL_ROUND_WORK, MAX_LOGICAL_COLLISION_WORK, MAX_ACTIVE_LOGICAL_ROUNDS, advanceFireClock, initializePacket, packetHitDamage, rollPacketShocks, packetArcDamage, rerollRicochetPacket, unpackLogicalRound, canReuseLogicalRound, resetLogicalRound, survivorRouteKey, sameSurvivorRoute, packLogicalSurvivors, activeLogicalRoundCount, createVolleyBodyState, updateVolleyBodyState, createContactHistoryCache, beginContactHistory, appendContactHistory } from './fire-packets.mjs';
import { SQUAD_INTERCEPT_Y, RIFLE_RADIUS, ORDNANCE_RADIUS, SQUAD_FIRE_HEIGHT, SQUAD_MUZZLE_ANCHORS, SQUAD_VETERAN_BARREL_OFFSET, BOSS_MUZZLE_ANCHORS, enemyMuzzleAnchor, spriteMuzzle, launchVelocity, aimedHostileVelocity, moveProjectile, playerProjectileAlive, hostileLineCrossing, projectedBossHitTime, completeBurstSize, groupedHitDamage } from './projectiles.mjs';
import { BOAT_TUNING, createBoatFleet, drawBoatFleet, spawnBoat, updateBoatFleet } from './boats.mjs';
import { PLAYER_PROJECTILE_TINTS, PLAYER_TRACER_CORES, PLAYER_TRACER_GLOWS, playerProjectileTintIndex, projectileRenderGeometry, drawHostileShotCore } from './projectile-render.mjs';
import { MUZZLE_FLASH_LIFETIME, markMuzzleFlash, advanceMuzzleFlashes, muzzleFlashPower } from './muzzle-flashes.mjs';
import { prepareActorMasks, actorMask, tintActor, orderActors, prepareEnemyIdentities, enemyIdentity, freezeActorSurfaces, ELITE_IDENTITIES, SPECIAL_IDENTITIES } from './actor-render.mjs';
import { BOSS_MOVES, STAGGER_BOUNTY, STAGGER_SECONDS, WEAK_DAMAGE, WEAK_REACH, createWeakSpot, hitWeakSpot, isSpecialTurn, opensAfter, shieldReturns, specialStrikes } from './boss-moves.mjs';
import { DAILY_STEP, dailyBest, dailyDate, dailyLabel, dailySeed, dealMissions, loadDaily, missionPay, missionStep, missionView, newlyDone, recordDaily } from './missions.mjs';
import { CARD_HEIGHT, CARD_WIDTH, cardText, drawScoreCard } from './score-card.mjs';
import { HOME_URL } from './site.mjs';
import { fitScale, heroSpace, homeFitMax, titleSpace } from './home-fit.mjs';
import { QUALITY_STEPS, createQualityGovernor, drawInterval, frameDue, frameReport, observeFrame } from './quality.mjs';
import { applyFront, waveFront } from './wave-fronts.mjs';
import { TAP_MS, beginThumbDrag, moveThumbDrag } from './touch-steer.mjs';
import { FALL_SECONDS, FALLEN_CAP, fallPose, joinScale, countStyle, settleSize, trackSquad } from './squad-fx.mjs';
import { prepareActorShadow, shareActorShadow, drawActorShadow, setShadowStrength } from './actor-shadow.mjs';
import { RIFLE_FRAMES, barrelCutout, paintVeteranKit, raiseRifle } from './rifle-pose.mjs';
import { LOOK_BY_ID, SQUAD_LOOKS, buyLook, hasLook, paintLook, wornLook } from './squad-looks.mjs';
import { vehicleArtDefinition, vehicleArtLayout, vehicleWeaponGeometry } from './vehicle-art.mjs';
import { vehicleCollisionModel } from './vehicle-hit-geometry.mjs';
import { createCombatTextCache } from './combat-text.mjs';
import { bossRigDefinition, drawArticulatedBoss, bossRigHitShape } from './boss-rig.mjs';
import { mergeCombatFeedback, feedbackText, combatBannerLayout, celebrationBannerLayout } from './combat-feedback.mjs';
import { createImmutableSurfaceStore, createReplaceableSurfaceSnapshot } from './immutable-surfaces.mjs';
import { visibleBossEntry } from './boss-entry.mjs';
import { BOSS_IMPACT_MASK, bossImpactAlpha } from './boss-impact.mjs';
import {
  BRIDGE_LAMP_BASES,
  BRIDGE_LAMP_SPAN,
  bridgeHalfWidth as projectedBridgeHalfWidth,
  bridgeLampFirstDepth,
  bridgeLampPose,
  buildBridgeGeometry,
  createProjection,
  depthScale as projectedDepthScale,
  entryOpacity,
  groundY,
  horizonFade,
  isInsideRoad,
  projectGround,
  projectedPixels,
  projectionAuditGeometry,
  roadHalfWidth as projectedRoadHalfWidth,
} from './projection.mjs';

const RUNTIME_ASSET_PATHS = Object.freeze({
  homeHero: 'assets/blastline/characters/home-hero.webp',
  oceanSurface: 'assets/blastline/environment/ocean-surface-v2.webp',
  oceanWhitecaps: 'assets/blastline/environment/ocean-whitecaps.webp',
  asphalt: 'assets/blastline/environment/asphalt-fine-v3.webp',
  boatHull: 'assets/blastline/environment/boat-hull.webp',
  boatRampClosed: 'assets/blastline/environment/boat-ramp-closed.webp',
  boatRampDown: 'assets/blastline/environment/boat-ramp-down.webp',
  boatWake: 'assets/blastline/environment/boat-wake.webp',
  boatShadow: 'assets/blastline/environment/boat-shadow.webp',
  boatFoam: 'assets/blastline/environment/boat-foam.webp',
  veteranPack: 'assets/blastline/characters/veteran-pack.webp',
  squadHitFx: 'assets/blastline/characters/fx-squad-hit.webp',
  plateBlockFx: 'assets/blastline/characters/fx-plate-block.webp',
  hostileShell: 'assets/blastline/characters/shot-hostile-shell-core.webp',
  reflectedShot: 'assets/blastline/characters/shot-reflected-shot-core.webp',
  playerRun1: 'assets/blastline/characters/player-run-1.webp',
  playerRun2: 'assets/blastline/characters/player-run-2.webp',
  playerRun3: 'assets/blastline/characters/player-run-3.webp',
  playerRun4: 'assets/blastline/characters/player-run-4.webp',
  enemyGrunt1: 'assets/blastline/characters/enemy-grunt-1.webp',
  enemyGrunt2: 'assets/blastline/characters/enemy-grunt-2.webp',
  enemyGrunt3: 'assets/blastline/characters/enemy-grunt-3-v2.webp',
  enemyGrunt4: 'assets/blastline/characters/enemy-grunt-4.webp',
  enemyElite1: 'assets/blastline/characters/enemy-elite-1-v2.webp',
  enemyElite2: 'assets/blastline/characters/enemy-elite-2-v2.webp',
  enemyElite3: 'assets/blastline/characters/enemy-elite-3-v2.webp',
  enemyElite4: 'assets/blastline/characters/enemy-elite-4.webp',
  enemySpecial1: 'assets/blastline/characters/enemy-special-1.webp',
  enemySpecial2: 'assets/blastline/characters/enemy-special-2.webp',
  enemySpecial3: 'assets/blastline/characters/enemy-special-3.webp',
  enemySpecial4: 'assets/blastline/characters/enemy-special-4.webp',
  enemyTechnical: 'assets/blastline/characters/enemy-technical-v1.webp',
  enemyTransport: 'assets/blastline/characters/enemy-transport-v1.webp',
  boss: 'assets/blastline/characters/boss.webp',
  bossReaper: 'assets/blastline/characters/boss-bridge-reaper.webp',
  bossMarshal: 'assets/blastline/characters/boss-iron-marshal.webp',
  bossEngine: 'assets/blastline/characters/boss-scarlet-engine.webp',
  ...Object.fromEntries(['heavy', 'gunner', 'scatter', 'bulwark', 'lancer', 'marksman', 'runner', 'trick']
    .flatMap(role => [1, 2, 3, 4].map(frame => [`playerRun${role[0].toUpperCase()}${role.slice(1)}${frame}`, `assets/blastline/characters/player-run-${role}-${frame}.webp`]))),
});

// Veterans are seasoned, not giants: a little taller, marked in gold.
const VETERAN_SCALE = 1.14;
const canvas = document.querySelector('#game');
const stageElement = document.querySelector('#stage');
const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
const dom = Object.fromEntries([
  'menu', 'homeShell', 'hud', 'floatingStats', 'frenzyBadge', 'frenzyTimeLabel', 'frenzyUnitLabel', 'runHooks', 'endMessage', 'missionCard', 'pauseMissions', 'finalMissions', 'rewardMission', 'dailyBtn', 'dailyLabel', 'dailyDetail', 'shareBtn', 'bossHud', 'bossName', 'bossHint', 'gateChoices',
  'bossPhaseText', 'bossHealthText', 'bossHealthFill', 'pausePanel', 'rewardPanel', 'rewardKind', 'rewardCards', 'upgradeInfo', 'upgradeInfoTitle', 'upgradeInfoTier', 'upgradeInfoBody', 'upgradeInfoClose',
  'rewardWave', 'rewardFooter', 'rewardUnlock', 'rewardBalance', 'rewardBalanceValue', 'recoveryPanel', 'recoveryCount', 'recoveryReserves', 'gameOverPanel', 'playBtn', 'playLabel', 'playDifficulty', 'assetStatus',
  'upcomingBoss', 'upcomingBossName', 'upcomingBossAdvice',
  'pauseBtn', 'resumeBtn', 'restartBtn', 'pauseShopBtn', 'pauseHomeBtn', 'rewardSub', 'retryBtn', 'gameOverHomeBtn', 'difficultyPicker', 'muteBtn', 'metaPanel', 'cacheBanner',
  'waveLabel', 'difficultyLabel', 'phaseLabel', 'waveProgress', 'troopsLabel', 'powerLabel',
  'rateLabel', 'armorLabel', 'scoreLabel', 'pointsLabel', 'livesLabel', 'livesHud', 'pausePoints', 'runBrief',
  'comboBadge', 'comboLabel', 'comboTimerLabel', 'homeBestScore', 'homeBestWave', 'homeBestCombo', 'recordCallout',
  'buildSummary', 'finalScore', 'finalWave', 'finalKills',
  'finalDifficulty', 'finalBestCombo', 'continueRunBtn', 'continueRunDetail',
].map(id => [id, document.querySelector(`#${id}`)]));

const runtimeAssets = Object.create(null);
const lodAssets = Object.create(null);
const microLodAssets = Object.create(null);
const litAssets = Object.create(null);
const litLodAssets = Object.create(null);
const litMicroLodAssets = Object.create(null);
const bossPhaseSprites = new WeakMap();
const vehicleWreckSprites = new WeakMap();
const vehicleArtScratch = {};
const vehicleWeaponScratch = {};
const actorDrawOrder = [];
const textCache = new WeakMap();
const styleCache = new WeakMap();
const keys = Object.create(null);
// The quiet moment between the last kill of a wave and the Armory.
const WAVE_CLEAR_SECONDS = 1.05;
const COMBO_SECONDS = 2.6;
// Supply for wearing a boss down, as a share of what beating it pays.
const BOSS_DAMAGE_PAY = .6;
const SIM_STEP = 1 / 60;
const MAX_CATCHUP_STEPS = 6;
const MAX_PLAYER_BULLETS = 1000;
const MAX_ENEMY_BULLETS = 150;
// This matches the existing escape-lane rule. Unwarned returns cannot consume
// the two physical slots required to fulfil a visible pair of warnings.
const MAX_WARNED_LANES = 2;
const WARNING_LANE_INSET = .012;
const SQUAD_IMPACT_SECONDS = .26;
const fallScratch = {}, countScratch = {}, squadTrack = {};
let fallenClock = 0;
const Y_BUCKETS = 16;
const FORMATIONS = Object.freeze(['wall', 'wedge', 'column', 'staggered', 'protected-core', 'split-lane']);
// Bound the initial fully faded approach, keeping the existing row spacing.
// Normal refills stop five seconds before the scheduled wave boundary; a six
// second march budget brings even a late tail to world Y=0 by boundary+1.
// Full opacity, body clearance, status effects and actual kills take longer.
const FORMATION_ENTRY_SECONDS = 6;
const TYPE_STATS = Object.freeze({
  grunt: { hp: 1, speed: 1, scale: 1, contact: 1 },
  gunner: { hp: 1, speed: .9, scale: 1.04, contact: 1 },
  shield: { hp: 1, shield: 2, speed: .78, scale: 1.18, contact: 2 },
  heavy: { hp: 4, speed: .62, scale: 1.34, contact: 3, rangedFrom: 7 },
  demolition: { hp: 2, speed: .72, scale: 1.2, contact: 2 },
  sprinter: { hp: 1, speed: 1.9, scale: .9, contact: 1 },
  reflector: { hp: 3, speed: .8, scale: 1.12, contact: 2 },
  swarmer: { hp: 2, speed: .82, scale: 1.02, contact: 1 },
  warden: { hp: 2, speed: .74, scale: 1.16, contact: 1 },
  bulwark: { hp: 6, speed: .5, scale: 1.45, contact: 3, rangedFrom: 10 },
  sapper: { hp: 1, speed: 1.55, scale: .95, contact: 4 },
  // Vehicles: armored carrier (slow, spills its squad when melted) and gun
  // truck (fast, fires from the road). Wide silhouettes, lane-centered.
  transport: { hp: 14, speed: .58, scale: 1.9, contact: 6 },
  technical: { hp: 6, speed: 1.45, scale: 1.35, contact: 3 },
});

class Pool {
  constructor(limit) { this.limit = limit; this.free = []; this.created = 0; }
  take(values) {
    const object = this.free.pop();
    if (object) return Object.assign(object, values);
    this.created += 1;
    // Initialize a fresh record as one complete shape. Incrementally assigning
    // dozens of fields to an empty object puts hot pooled records in a slower
    // property layout. Reused records retain their original identity and data.
    return { ...values };
  }
  release(object) {
    if (!object || this.free.length >= this.limit) return;
    object.dead = true;
    this.free.push(object);
  }
}

const pools = {
  enemies: new Pool(MAX_ACTIVE_ENEMIES + 40),
  bullets: new Pool(MAX_PLAYER_BULLETS),
  enemyBullets: new Pool(MAX_ENEMY_BULLETS),
  particles: new Pool(320),
  floaters: new Pool(40),
  telegraphs: new Pool(30),
};

const enemyBuckets = createEnemyBuckets(Y_BUCKETS);
// Live wardens, rebuilt each collision pass - their aura reduces bullet
// damage to nearby allies (see encounters.mjs).
let activeWardens = [];
let collisionPadding = 0;
const collisionHits = [];
const collisionSweep = {};
const collisionDamage = {};
const stableContactScratch = [];
let W = innerWidth;
let H = innerHeight;
let sceneProjection = createProjection(W, H);
let engageWorldY = ENGAGEMENT_Y;
const visibilityOccluders = [];
let visibilityHudKey = '';
function refreshEngagementY(force = true) {
  engageWorldY = ENGAGEMENT_Y;
  const elements = [dom.hud, dom.floatingStats, dom.bossHud, dom.frenzyBadge, dom.comboBadge, dom.gateChoices];
  const key = `${W}:${H}:${elements.map(element => element.className).join('|')}:${dom.floatingStats.textContent}`;
  if (!force && key === visibilityHudKey) return;
  visibilityHudKey = key;
  visibilityOccluders.length = 0;
  for (const element of elements) {
    if (element.hidden || element.classList.contains('hidden')) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width && rect.height) visibilityOccluders.push({ id:element.id, left:rect.left, right:rect.right, top:rect.top, bottom:rect.bottom });
  }
}
let DPR = 1;
let state = GAME_STATE.HOME;
let homeHeroSpace = null; // where the home screen leaves room for the hero
let resumeState = null;
let recoveryReturnState = GAME_STATE.PLAYING;
let selectedDifficulty = 'veteran';
let run = createCleanRun(0, selectedDifficulty);
let config = getWaveConfig(1, selectedDifficulty);
let profile = loadProfile();
const returningCache = offlineAccrual(profile);
const salvageAfterCache = addSafeCounter(profile.salvage, returningCache.salvage);
returningCache.salvage = salvageAfterCache - profile.salvage;
profile = saveProfile({ ...profile, salvage: salvageAfterCache, lastSeen: Date.now() });
let rng = mulberry32(1);
let renderAlpha = 1;
let accumulator = 0;
let lastTimestamp = 0;
let ambientTime = 0;
let simulationTime = 0;
let roadScroll = 0;
let boatFleet = createBoatFleet();
let cachedGeometry = null;
let shakeTrauma = 0;
let hitStopHold = 0;
let hitStopEase = 0;
const HIT_STOP_SCALE = .15;
const HIT_STOP_EASE_SECONDS = .12;
const RECORDS_KEY = 'blastline-records-v1';
let records = loadRecords();
let runCommitted = false;

// Staged scenes (?capture=...) and the stress fixture invent waves, scores and
// kills. They must never reach the player's records, salvage or saved run.
function saveIsolated() { return Boolean(captureMode) || stressMode; }

function loadRecords() {
  try {
    return normalizeRecords(JSON.parse(localStorage.getItem(RECORDS_KEY) || 'null'));
  } catch { return { ...EMPTY_RECORDS }; }
}

// Another tab may have saved since this one loaded. Read the stored copy just
// before each write so a stale tab cannot overwrite newer progress; fall back
// to memory when storage is empty, blocked or corrupt (session-only mode).
let daily = loadDaily();
function renderDaily() {
  const date = dailyDate(), best = dailyBest(daily, date);
  setText(dom.dailyLabel, `DAILY RUN · ${dailyLabel(date).toUpperCase()}`);
  setText(dom.dailyDetail, best ? `Your best today: Wave ${format(best.wave)}, ${formatCompact(best.score)}` : 'Same waves for everyone');
  fitHome();
}

// What a mission really pays this player, Contracts included.
const missionWorth = pay => Math.round(pay * META_BY_ID.missionRate.effect(metaTier(profile, 'missionRate')));

function fillMissions(list) {
  if (!list) return;
  list.replaceChildren(...(run.missions || []).map(mission => {
    const view = missionView(mission, run), item = document.createElement('li'), name = document.createElement('div'), pay = document.createElement('span');
    name.textContent = view.done ? `✓ ${view.text}` : view.text;
    pay.textContent = view.done ? `+${format(missionWorth(view.pay))} salvage` : `${format(view.have)} / ${format(view.target)}`;
    item.append(name, pay);
    if (view.done) item.classList.add('done');
    item.style.setProperty('--done', (view.have / view.target).toFixed(3));
    return item;
  }));
}

// Shown while the first enemies are still far away, and never in the way of a gate.
function updateMissionCard() {
  const show = state === GAME_STATE.PLAYING && run.wave === 1 && run.waveTime < 4.6 && !run.gates.length && !captureMode && Boolean(run.missions?.length);
  if (!dom.missionCard || dom.missionCard.hidden === !show) return;
  dom.missionCard.hidden = !show;
  if (!show) return;
  const title = document.createElement('b'), list = document.createElement('ul');
  title.textContent = run.daily ? `DAILY RUN · ${dailyLabel(run.daily).toUpperCase()}` : 'MISSIONS THIS RUN';
  list.className = 'mission-list';
  fillMissions(list);
  dom.missionCard.replaceChildren(title, list);
}

// The one still open that is closest to done, for the Armory's quiet moment.
function nearestMission() {
  const open = (run.missions || []).map(mission => missionView(mission, run)).filter(view => !view.done);
  return open.sort((a, b) => b.have / b.target - a.have / a.target)[0] || null;
}

function latestRecords() {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (raw !== null) return normalizeRecords(JSON.parse(raw));
  } catch {}
  return records;
}

function renderRecords() {
  setCounterText(dom.homeBestScore, records.bestScore);
  setCounterText(dom.homeBestWave, records.bestWave);
  setCounterText(dom.homeBestCombo, records.bestCombo, '×');
  // Nobody's first screen should be a row of zeros.
  const strip = document.querySelector('#careerStrip');
  if (strip) strip.hidden = !(records.bestScore > 0);
}

function commitRunRecords() {
  if (runCommitted) return { score: false, wave: false, combo: false };
  runCommitted = true;
  const stored = latestRecords();
  Object.assign(records, {
    bestScore: Math.max(records.bestScore, stored.bestScore), bestWave: Math.max(records.bestWave, stored.bestWave),
    bestCombo: Math.max(records.bestCombo, stored.bestCombo), runs: Math.max(records.runs, stored.runs),
  });
  const result = {
    score: run.score > records.bestScore,
    wave: run.wave > records.bestWave,
    combo: run.bestCombo > records.bestCombo,
  };
  records.bestScore = Math.max(records.bestScore, addSafeCounter(run.score));
  records.bestWave = Math.max(records.bestWave, addSafeCounter(run.wave));
  records.bestCombo = Math.max(records.bestCombo, addSafeCounter(run.bestCombo));
  records.runs = addSafeCounter(records.runs, 1);
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch {}
  renderRecords();
  return result;
}

const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function addTrauma(amount) { if (REDUCED_MOTION) return; shakeTrauma = Math.min(1, shakeTrauma + amount); }
function triggerHitStop(holdSeconds = .08) {
  if (REDUCED_MOTION) return;
  hitStopHold = Math.max(hitStopHold, holdSeconds);
  hitStopEase = Math.max(hitStopEase, HIT_STOP_EASE_SECONDS);
}

function consumeHitStopTime(elapsedSeconds) {
  let remaining = elapsedSeconds;
  let gameSeconds = 0;
  if (hitStopHold > 0) {
    const held = Math.min(remaining, hitStopHold);
    gameSeconds += held * HIT_STOP_SCALE;
    hitStopHold = Math.max(0, hitStopHold - held);
    remaining -= held;
  }
  if (remaining > 0 && hitStopEase > 0) {
    const eased = Math.min(remaining, hitStopEase);
    const startScale = lerp(HIT_STOP_SCALE, 1, 1 - hitStopEase / HIT_STOP_EASE_SECONDS);
    const endScale = lerp(HIT_STOP_SCALE, 1, 1 - (hitStopEase - eased) / HIT_STOP_EASE_SECONDS);
    // Integrate the linear recovery exactly, including a hold/ease boundary
    // inside this callback. Sampling one scale prolonged slow frames' stops.
    gameSeconds += eased * (startScale + endScale) / 2;
    hitStopEase = Math.max(0, hitStopEase - eased);
    remaining -= eased;
  }
  return gameSeconds + remaining;
}
let steeringPointerId = null;
let pointerDownAt = 0;
let pointerDownClientX = 0;
let pointerDownClientY = 0;
let pointerTypeName = 'mouse';
let thumbDrag = null;
let pointerMovedFar = false;
let compactHintShown = false;
let enemySerial = 0;
let hordeSerial = 0;
let gateSerial = 0;
let qaFrozen = false;
let waveAuditEnabled = false;
// Environment background renders into a JS-side offscreen canvas that is
// composited into the main canvas every frame. A separate DOM canvas layer
// can lose its backing store on memory-pressured mobile browsers and come
// back opaque black (alpha:false) with nothing left to mark it dirty,
// which made the bridge/water disappear on real Android devices.
const environmentCanvas = document.createElement('canvas');
const actorSurfaces = createImmutableSurfaceStore();
const environmentSnapshot = createReplaceableSurfaceSnapshot();
let environmentDirty = true;
let backgroundDpr = 1;
let frameSamples = [];
let frameCounter = 0;
let stressMode = false;
let hudUpdateTimer = 0;
let renderQualityScale = 1;
let sceneQualityActive = false;

// Real frame times decide how sharp the picture is. A crowded scene only makes
// the governor quicker to act: a device that copes keeps its full sharpness.
const quality = createQualityGovernor();
// Set when a phone is struggling: bevels, bright cores, halos and the faintest
// shadows go first, because they cost the most and are missed the least.
let plainDraw = false;
const pacer = { last: -1e9, seen: 0 };
const refreshGaps = [];
let refreshMs = 16.7, surfaceFresh = false, drawnState = null, stateSince = 0;
const TOUCH_SCREEN = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

function applyRenderQuality() {
  setRenderQuality(QUALITY_STEPS[quality.level].scale);
}

// Open the game with ?fps to read, on the device in your hand, how it is doing.
let meter = null;
const meterGaps = [];
function meterFrame(elapsedMs) {
  if (!meter || !(elapsedMs > 0) || elapsedMs > 400) return;
  meterGaps.push(elapsedMs);
  if (meterGaps.length % 30) return;
  meter.textContent = frameReport(meterGaps, { level: quality.level, plain: plainDraw, pixels: `${canvas.width}×${canvas.height}` });
  if (meterGaps.length >= 300) meterGaps.splice(0, 150);
}

function adaptRenderQuality(elapsedMs) {
  quality.crowded = sceneQualityActive;
  if (observeFrame(quality, elapsedMs)) applyRenderQuality();
  run.sparks = QUALITY_STEPS[quality.level].sparks;
  plainDraw = Boolean(QUALITY_STEPS[quality.level].plain);
  meterFrame(elapsedMs);
}

// Skips drawing when nobody would see the difference: behind menus, and every
// second callback on 120 Hz touch screens. The game itself keeps its own steps.
function frameWanted(timestamp) {
  refreshGaps.push(timestamp - pacer.seen); pacer.seen = timestamp;
  if (refreshGaps.length >= 31) { refreshMs = refreshGaps.sort((a, b) => a - b)[15]; refreshGaps.length = 0; }
  if (drawnState !== state) { drawnState = state; stateSince = timestamp; }
  const settled = timestamp - stateSince > 1500;
  const force = surfaceFresh || environmentDirty;
  surfaceFresh = false;
  return frameDue(pacer, timestamp, drawInterval({
    active: ACTIVE_STATES.includes(state), home: state === GAME_STATE.HOME, settling: !settled, refreshMs, touch: TOUCH_SCREEN,
  }), force);
}

function setText(element, value) {
  if (!element) return;
  const text = String(value);
  if (textCache.get(element) === text) return;
  textCache.set(element, text);
  element.textContent = text;
}

function setCounterText(element, value, prefix = '', suffix = '') {
  setText(element, `${prefix}${formatCompact(value)}${suffix}`);
  if (!element) return;
  const exact = `${prefix}${format(value)}${suffix}`;
  if (element.title !== exact) element.title = exact;
  if (element.getAttribute('aria-label') !== exact) element.setAttribute('aria-label', exact);
}

function setWidth(element, value) {
  if (!element || styleCache.get(element) === value) return;
  styleCache.set(element, value);
  element.style.width = value;
}

// A request that never finishes would leave DEPLOY on LOADING forever. Give up
// on whatever is still pending once nothing has finished for ASSET_STALL_MS:
// slow but progressing connections keep loading, a hung request falls back to
// the existing missing-artwork path.
const ASSET_STALL_MS = 30_000;
function loadImagesWithStallLimit(paths) {
  return new Promise(resolve => {
    const results = new Array(paths.length).fill(undefined);
    const images = [];
    let remaining = paths.length, timer = 0;
    const finish = () => {
      clearTimeout(timer);
      for (let index = 0; index < results.length; index += 1) {
        if (results[index] !== undefined) continue;
        results[index] = null;
        images[index].src = '';
      }
      resolve(results);
    };
    const arm = () => { clearTimeout(timer); timer = setTimeout(finish, ASSET_STALL_MS); };
    if (!remaining) { resolve(results); return; }
    paths.forEach((path, index) => {
      const image = new Image();
      images[index] = image;
      image.decoding = 'async';
      const settle = value => {
        if (results[index] !== undefined) return;
        results[index] = value;
        remaining -= 1;
        if (!remaining) finish(); else arm();
      };
      image.onload = () => settle(image);
      image.onerror = () => settle(null);
      image.src = path;
    });
    arm();
  });
}

// Rim light + warm key baked once into a cached canvas per sprite frame, at load time --
// not per draw call. Three extra composites x 72 soldiers x 60fps would blow the frame
// budget; a cached canvas costs exactly one drawImage, same as the unlit sprite.
function createLitVariant(image, rimTint, warmTint, rimStrength = .62) {
  const width = image.width;
  const height = image.height;
  if (!width || !height) return image;
  const base = document.createElement('canvas');
  base.width = width;
  base.height = height;
  const g = base.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = .1;
  g.fillStyle = warmTint;
  g.fillRect(0, 0, width, height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';

  // The rim lies on the body, along the edge that faces the light. Outside the
  // outline it read as a pale cut-out standing behind bosses and soldiers.
  const rim = document.createElement('canvas');
  rim.width = width;
  rim.height = height;
  const rg = rim.getContext('2d');
  const offset = Math.max(1, Math.min(width, height) * .02);
  rg.drawImage(image, 0, 0);
  rg.globalCompositeOperation = 'source-atop';
  rg.fillStyle = rimTint;
  rg.fillRect(0, 0, width, height);
  rg.globalCompositeOperation = 'destination-out';
  rg.drawImage(image, offset, offset);

  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = rimStrength;
  g.drawImage(rim, 0, 0);
  rim.width = rim.height = 1;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  return base;
}

async function loadRuntimeAssets() {
  const loaded = await loadImagesWithStallLimit(Object.values(RUNTIME_ASSET_PATHS));
  const entries = Object.keys(RUNTIME_ASSET_PATHS).map((name, index) => [name, loaded[index]]);
  for (const [name, image] of entries) runtimeAssets[name] = image;
  heroArtwork = runtimeAssets.homeHero;
  const missing = entries.filter(([, image]) => !image).map(([name]) => name);
  canvas.dataset.assetCount = String(entries.length - missing.length);
  if (missing.length) console.warn(`BLASTLINE runtime art unavailable: ${missing.join(', ')}`);
  await prepareActors(entries);
  canvas.dataset.assetsReady = missing.length ? 'partial' : 'true';
  environmentDirty = true;
}

let heroArtwork = null, dressing = false, squadLook = 'blue';

// Puts the chosen look on the whole squad. The artwork comes back from the
// browser's own cache, and the old sprites are let go before anything else.
async function dressSquad() {
  if (dressing || !canvas.dataset.assetsReady) return false;
  dressing = true;
  try {
    for (;;) {
      const look = wornLook(profile, records.bestWave), names = Object.keys(RUNTIME_ASSET_PATHS).filter(name => name.startsWith('playerRun'));
      const images = await loadImagesWithStallLimit(names.map(name => RUNTIME_ASSET_PATHS[name]));
      const old = names.flatMap(name => [litAssets[name], litLodAssets[name], litMicroLodAssets[name]]);
      if (images.every(Boolean)) {
        await prepareActors(names.map((name, index) => [name, images[index]]));
        for (const sprite of old) sprite?.close?.();
      }
      if (look === wornLook(profile, records.bestWave)) return true;
    }
  } finally { dressing = false; }
}

async function prepareActors(entries) {
  const look = LOOK_BY_ID[wornLook(profile, records.bestWave)];
  squadLook = look.id;
  if (heroArtwork) runtimeAssets.homeHero = paintLook(heroArtwork, look);
  // Every specialist is a recolour of the same four frames, so four cut-outs serve them all.
  const plain = Object.fromEntries(entries);
  const cutouts = RIFLE_FRAMES.map((_, index) => plain[`playerRun${index + 1}`] && barrelCutout(plain[`playerRun${index + 1}`]));
  for (const entry of entries) {
    const frame = /^playerRun[A-Za-z]*([1-4])$/.exec(entry[0]);
    if (!frame || !entry[1]) continue;
    entry[1] = runtimeAssets[entry[0]] = raiseRifle(paintLook(entry[1], look), RIFLE_FRAMES[frame[1] - 1], cutouts[frame[1] - 1]);
  }
  for (const [name, image] of entries) {
    if (!image) continue;
    const isBossArt = name.startsWith('boss');
    const targetHeight = name.startsWith('enemy') ? 150 : name.startsWith('playerRun') ? 190 : isBossArt ? (name === 'boss' ? 420 : Math.min(210, image.height)) : 0;
    if (!targetHeight) continue;
    const lod = document.createElement('canvas');
    lod.height = targetHeight;
    lod.width = Math.max(1, Math.round(targetHeight * image.width / image.height));
    lod.getContext('2d').drawImage(image, 0, 0, lod.width, lod.height);
    lodAssets[name] = lod;
    const micro = document.createElement('canvas');
    micro.height = name.startsWith('enemy') ? 64 : name.startsWith('playerRun') ? 80 : 150;
    micro.width = Math.max(1, Math.round(micro.height * image.width / image.height));
    micro.getContext('2d').drawImage(image, 0, 0, micro.width, micro.height);
    microLodAssets[name] = micro;
    const rimTint = name.startsWith('enemy') ? '#ffb08a' : name.startsWith('playerRun') ? '#8fd4ff' : '#ffd2a0';
    litAssets[name] = createLitVariant(image, rimTint, '#ffe6bd', isBossArt ? .4 : .62);
    litLodAssets[name] = createLitVariant(lod, rimTint, '#ffe6bd', isBossArt ? .4 : .62);
    litMicroLodAssets[name] = createLitVariant(micro, rimTint, '#ffe6bd', isBossArt ? .4 : .62);
    // Lighting variants share the physical sprite's alpha shadow. Rim glow and
    // status tint do not create new shadow geometry or live compositing work.
    for (const [source, lit] of [[image, litAssets[name]], [lod, litLodAssets[name]], [micro, litMicroLodAssets[name]]]) {
      prepareActorShadow(source);
      shareActorShadow(source, lit);
    }
    if (name.startsWith('enemy') || isBossArt) {
      for (const sprite of [litAssets[name], litLodAssets[name], litMicroLodAssets[name]]) {
        prepareActorMasks(sprite);
        if (name.startsWith('enemyGrunt')) prepareEnemyIdentities(sprite);
        if (name.startsWith('enemyElite')) prepareEnemyIdentities(sprite, undefined, ELITE_IDENTITIES);
        if (name.startsWith('enemySpecial')) prepareEnemyIdentities(sprite, undefined, SPECIAL_IDENTITIES);
        if (isBossArt) bossPhaseSprites.set(sprite, [sprite, tintActor(sprite, '#ff9b45', .11), tintActor(sprite, '#ff4b33', .20)]);
        if (name === 'enemyTechnical' || name === 'enemyTransport') vehicleWreckSprites.set(sprite, tintActor(sprite, '#182129', .58));
      }
    }
  }
  // The raster artwork is complete. Immutable sources avoid re-snapshotting
  // hundreds of source canvases every frame, without changing a single pixel.
  const prepared = entries.map(([name]) => name).filter(name => litAssets[name]);
  for (const table of [litAssets, litLodAssets, litMicroLodAssets]) {
    for (const name of prepared) {
      const source = table[name];
      const phases = bossPhaseSprites.get(source);
      const wreck = vehicleWreckSprites.get(source);
      const frozen = await freezeActorSurfaces(source, actorSurfaces);
      table[name] = frozen;
      if (wreck) vehicleWreckSprites.set(frozen, await actorSurfaces.convert(wreck));
      if (phases) {
        const frozenPhases = [];
        for (const phase of phases) frozenPhases.push(await actorSurfaces.convert(phase));
        bossPhaseSprites.set(frozen, frozenPhases);
      }
      actorSurfaces.releaseSources();
    }
  }
  // The plain copies were only the way to the lit ones. Point every fallback at
  // those and let the browser have the rest back: phones run out of it first.
  for (const name of prepared) {
    const lit = litAssets[name];
    for (const plain of [lodAssets[name], microLodAssets[name], runtimeAssets[name]]) if (plain?.getContext) plain.width = plain.height = 1;
    runtimeAssets[name] = lit; lodAssets[name] = litLodAssets[name]; microLodAssets[name] = litMicroLodAssets[name];
  }
  for (const cutout of cutouts) if (cutout) cutout.width = cutout.height = 1;
}

function configureRenderSurface() {
  const requested = devicePixelRatio || 1;
  const adaptiveCap = W * H > 1_500_000 ? 1.15 : 1.5;
  const nextBackgroundDpr = Math.min(requested, adaptiveCap);
  const backgroundWidth = Math.max(1, Math.round(W * nextBackgroundDpr));
  const backgroundHeight = Math.max(1, Math.round(H * nextBackgroundDpr));
  // Combat quality can change without changing the static scene or its backing.
  if (backgroundDpr !== nextBackgroundDpr || environmentCanvas.width !== backgroundWidth
    || environmentCanvas.height !== backgroundHeight) {
    if (environmentCanvas.width !== backgroundWidth) environmentCanvas.width = backgroundWidth;
    if (environmentCanvas.height !== backgroundHeight) environmentCanvas.height = backgroundHeight;
    environmentDirty = true;
  }
  backgroundDpr = nextBackgroundDpr;
  DPR = backgroundDpr * renderQualityScale;
  canvas.width = Math.max(1, Math.round(W * DPR));
  canvas.height = Math.max(1, Math.round(H * DPR));
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  canvas.dataset.renderScale = DPR.toFixed(2);
  // Setting the size wiped the canvas: paint it again at once.
  surfaceFresh = true;
}

function setRenderQuality(scale) {
  const next = clamp(scale, .5, 1);
  if (Math.abs(next - renderQualityScale) < .01) return;
  renderQualityScale = next;
  configureRenderSurface();
}

function resize() {
  if (W !== innerWidth || H !== innerHeight) environmentDirty = true;
  W = innerWidth;
  H = innerHeight;
  sceneProjection = createProjection(W, H);
  refreshEngagementY();
  configureRenderSurface();
  fitHome();
  // The initial resize precedes formation-cache initialization. Later resizes
  // keep the actual squad/collision center inside the newly projected road.
  if (canvas.dataset.state && ACTIVE_STATES.includes(state)) constrainSquadPosition();
  // Paused encounters also retain a boss. Re-evaluate the real HUD layout now
  // and again on resume, when a shop/modal may have hidden the boss panel.
  if (run.boss) reframeBoss();
}

addEventListener('resize', resize, { passive: true });
// Moving the window to a monitor with a different pixel density (or some zoom
// changes) can change devicePixelRatio without a resize event. Re-render the
// canvas at the new density so it never stays blurry.
function watchPixelDensity() {
  if (typeof matchMedia !== 'function') return;
  const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
  query.addEventListener?.('change', () => { resize(); watchPixelDensity(); }, { once: true });
}
watchPixelDensity();
// Repaint the cached environment whenever its pixels could have been lost:
// GPU context loss/restore, returning to a backgrounded tab, or a bfcache restore.
for (const surface of [canvas, environmentCanvas]) {
  surface.addEventListener('contextlost', event => {
    event.preventDefault();
    resetInput();
    if (ACTIVE_STATES.includes(state)) pauseGame();
  });
  surface.addEventListener('contextrestored', () => {
    // A restored 2D context has default state. Its backing dimensions retain
    // their DPR, so an identity transform would shrink the whole game view.
    if (surface === canvas) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }
    environmentDirty = true;
  });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) environmentDirty = true; });
// The day may have changed while the page was in the background.
document.addEventListener('visibilitychange', () => { if (!document.hidden && state === GAME_STATE.HOME) renderDaily(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.sleep(); else audio.wake(); });
addEventListener('pageshow', () => { environmentDirty = true; });
resize();

function cameraProfile() { return sceneProjection.profile; }
function sceneHorizon() { return sceneProjection.horizon; }
function depthCurve(y) { return projectedDepthScale(sceneProjection.profile, y); }
function perspectiveY(y) { return groundY(sceneProjection, y); }
function laneHalfWidth(y) { return projectedRoadHalfWidth(sceneProjection, y); }
function roadHalfWidth(y) { return projectedRoadHalfWidth(sceneProjection, y); }
function bridgeHalfWidth(y) { return projectedBridgeHalfWidth(sceneProjection, y); }
function projectToScreen(x, y, result) {
  return projectGround(sceneProjection, x, y, result);
}
function worldToScreen(x, y) { return projectToScreen(x, y, {}); }
const projectionScratchA = { x: 0, y: 0 };
const projectionScratchB = { x: 0, y: 0 };

function measureDeckPlanarity() {
  // The deck edge is a straight line from the horizon apex through any road-width
  // sample, for ANY depthScale curve (width and (screenY - horizon) share the same
  // scale). Fit a line through the first/last sampled points and report the worst
  // deviation of the intermediate samples from it, in pixels -- a real regression
  // guard rather than a hardcoded pass.
  const samples = Array.from({ length: 20 }, (_, index) => index / 19);
  const deviation = side => {
    const points = samples.map(y => ({ screenY: perspectiveY(y), x: sceneProjection.centerX + side * roadHalfWidth(y) }));
    const first = points[0];
    const last = points.at(-1);
    const span = last.screenY - first.screenY || 1;
    const slope = (last.x - first.x) / span;
    return Math.max(...points.map(point => Math.abs(point.x - (first.x + slope * (point.screenY - first.screenY)))));
  };
  return { leftMaxDeviation: deviation(-1), rightMaxDeviation: deviation(1) };
}

function bridgeProjectionAudit() {
  const geometry = buildBridgeGeometry(sceneProjection);
  const base = projectionAuditGeometry(sceneProjection, geometry);
  const planarity = measureDeckPlanarity();
  const visibleEntities = run.enemies.filter(enemy => !enemy.dead && enemy.y > 0 && enemy.y <= 1.02);
  if (run.boss?.y > 0 && run.boss.y <= 1.02) visibleEntities.push(run.boss);
  const grounded = visibleEntities.map(entity => {
    const point = worldToScreen(entity.x, entity.y);
    return isInsideRoad(sceneProjection, point.x, point.y, entity.y, -.5);
  });
  const sharedScaleSamples = [.08, .24, .5, .76, 1].map(y => {
    const scale = depthCurve(y);
    const enemyHeight = 70 * scale;
    const gateHeight = H * .105 * scale;
    const shadowWidth = enemyHeight * .42;
    return { y, scale, roadScale: roadHalfWidth(y) / Math.max(.001, roadHalfWidth(1)), enemyScale: enemyHeight / 70, gateScale: gateHeight / (H * .105), shadowScale: shadowWidth / (70 * .42) };
  });
  return {
    ...base,
    ...planarity,
    sharedScaleSamples,
    sharedScaleError: Math.max(...sharedScaleSamples.flatMap(sample => [
      Math.abs(sample.scale - sample.roadScale),
      Math.abs(sample.scale - sample.enemyScale),
      Math.abs(sample.scale - sample.gateScale),
      Math.abs(sample.scale - sample.shadowScale),
    ])),
    visibleEntityCount: grounded.length,
    groundedEntityCount: grounded.filter(Boolean).length,
    entityGroundingError: grounded.filter(value => !value).length,
  };
}

function releaseAll(array, pool) {
  if (pool) for (const object of array) pool.release(object);
  array.length = 0;
}

function clearPlayerVolley() {
  run.cancelledLogicalVolleys = (run.cancelledLogicalVolleys || 0) + (run.fireDebt || 0) + (run.pendingVolley?.multiplicity || 0);
  run.pendingVolley = null;
  run.fireDebt = 0;
  if (run.fireDebtGroups) run.fireDebtGroups.length = 0;
  run.cancelledTrajectoryRounds=(run.cancelledTrajectoryRounds||0)+activeLogicalRoundCount([],run.pendingTrajectories||[]);
  if(run.pendingTrajectories)run.pendingTrajectories.length=0;
}

function clearTransient({ keepBoss = false } = {}) {
  clearPlayerVolley();
  releaseAll(run.bullets, pools.bullets);
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.enemies, pools.enemies);
  run.pendingDescendants.length = 0;
  releaseAll(run.particles, pools.particles);
  releaseAll(run.floaters, pools.floaters);
  releaseAll(run.telegraphs, pools.telegraphs);
  run.gates.length = 0;
  run.hazards.length = 0;
  run.muzzleFlashes.length = 0;
  if (run.decals) run.decals.length = 0;
  if (run.killPops) run.killPops.length = 0;
  if (run.squadImpacts) run.squadImpacts.length = 0;
  if (run.fallen) run.fallen.length = 0;
  run.arcFlashes?.clear();
  run.events = [];
  run.delayedStrikes = [];
  if (!keepBoss) run.boss = null;
}

// Everything on one page: scale the home screen to the window it is in.
function fitHome() {
  if (state !== GAME_STATE.HOME || !dom.homeShell) return;
  const style = getComputedStyle(dom.menu);
  const room = dom.menu.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
  const { fits } = fitScale(room, scale => {
    dom.homeShell.style.setProperty('--home-fit', scale.toFixed(4));
    return dom.homeShell.getBoundingClientRect().height;
  }, { max: homeFitMax(W, H) });
  // Only a window too small to read anything in gets a scrollbar back.
  dom.menu.classList.toggle('too-small', !fits);
  const page = dom.homeShell.getBoundingClientRect();
  homeHeroSpace = heroSpace(W, H, page);
  // Shares of the window, so the page's own scale leaves them alone.
  const title = titleSpace(W, H, page);
  if (!title) return;
  dom.homeShell.style.setProperty('--title-left', `${(title.left / W * 100).toFixed(3)}%`);
  dom.homeShell.style.setProperty('--title-top', `${(title.top / H * 100).toFixed(3)}%`);
  dom.homeShell.style.setProperty('--title-width', `${(title.width / W * 100).toFixed(3)}%`);
}

function renderMetaPanel() {
  if (!dom.metaPanel) return;
  dom.metaPanel.replaceChildren();
  const head = document.createElement('div');
  head.className = 'meta-head';
  head.innerHTML = '<span>FIELD UPGRADES</span><span>SALVAGE <b></b></span>';
  setCounterText(head.querySelector('b'), profile.salvage);
  dom.metaPanel.append(head);
  for (const track of META_TRACKS) {
    const tier = metaTier(profile, track.id);
    const capped = tier >= track.maxTier;
    const cost = capped ? null : metaCost(track.id, tier);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'meta-card';
    button.disabled = capped || profile.salvage < cost;
    button.innerHTML = `<b>${track.title} <span class="meta-tier">T${tier}</span></b><small>${track.short}</small><span class="meta-cost${capped ? ' owned' : ''}">${capped ? 'MAX' : button.disabled ? `⬡ <span class="meta-have">${format(profile.salvage)} / </span>${format(cost)}` : `⬡ ${format(cost)}`}</span>`;
    button.dataset.track = track.id;
    // How close it is, drawn from the same two numbers.
    if (!capped && button.disabled) button.style.setProperty('--saved', clamp(profile.salvage / cost, 0, 1).toFixed(3));
    if (!capped) button.addEventListener('click', () => {
      const result = purchaseMeta(latestProfile(), track.id);
      if (!result.ok) return;
      profile = result.profile; saveProfile(profile); renderMetaPanel(); audio.purchase();
      // The panel was rebuilt: keep the keyboard where it was and let the card answer.
      const card = [...dom.metaPanel.querySelectorAll('[data-track]')].find(item => item.dataset.track === track.id);
      (card?.disabled ? primaryHomeButton() : card)?.focus?.({ preventScroll: true });
      if (!REDUCED_MOTION) card?.animate?.([{ boxShadow: '0 0 0 3px #ffe06b', filter: 'brightness(1.5)' }, { boxShadow: '0 0 0 3px rgba(255,224,107,0)', filter: 'brightness(1)' }], { duration: 420, easing: 'ease-out' });
    });
    dom.metaPanel.append(button);
  }
  appendLooks();
  fitHome();
}

// Looks are earned by waves or bought with salvage. The price or the wave is on
// the button, and nothing about them is random.
function appendLooks() {
  const head = document.createElement('div');
  head.className = 'meta-head';
  head.innerHTML = '<span>SQUAD LOOK</span>';
  const row = document.createElement('div');
  row.className = 'look-row';
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-label', 'Squad look');
  const worn = wornLook(profile, records.bestWave);
  for (const look of SQUAD_LOOKS) {
    const owned = hasLook(profile, look.id, records.bestWave), button = document.createElement('button');
    button.type = 'button'; button.className = 'look'; button.dataset.look = look.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(look.id === worn));
    button.disabled = !owned && !(look.cost && profile.salvage >= look.cost);
    button.style.setProperty('--paint', look.swatch);
    const swatch = document.createElement('i'), name = document.createElement('span'), price = document.createElement('small');
    name.textContent = look.name;
    price.textContent = look.id === worn ? 'On' : owned ? 'Wear' : look.wave ? `Wave ${look.wave}` : `⬡ ${format(look.cost)}`;
    const words = document.createElement('div');
    words.append(name, price);
    button.append(swatch, words);
    if (look.wave && !owned) button.setAttribute('aria-label', `${look.name}: reach Wave ${look.wave}`);
    button.addEventListener('click', () => wearLook(look.id));
    row.append(button);
  }
  dom.metaPanel.append(head, row);
}

function wearLook(id) {
  const current = latestProfile();
  if (hasLook(current, id, records.bestWave)) profile = { ...current, look: id };
  else {
    const bought = buyLook(current, id);
    if (!bought.ok) return;
    profile = bought.profile;
    audio.purchase();
  }
  saveProfile(profile);
  renderMetaPanel();
  [...dom.metaPanel.querySelectorAll('[data-look]')].find(item => item.dataset.look === id)?.focus?.({ preventScroll: true });
  dressSquad();
}

function latestProfile() {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) return normalizeProfile(JSON.parse(raw));
  } catch {}
  return profile;
}

function resetInput() {
  steeringPointerId = null;
  pointerMovedFar = false;
  for (const key in keys) keys[key] = false;
}

function resetRunTiming() {
  resetInput();
  resumeState = null;
  recoveryReturnState = GAME_STATE.PLAYING;
  accumulator = 0;
  lastTimestamp = 0;
  simulationTime = 0;
  hitStopHold = 0;
  hitStopEase = 0;
  shakeTrauma = 0;
}

// Resume where you left off (src/run-save.mjs). Checkpoints are taken when a
// wave starts and while the between-wave Armory is open; mid-wave progress is
// not saved, so a resumed run restarts the wave it was on with the same build.
// QA captures and the stress scene never touch the player's save.
function saveRunCheckpoint(kind = state === GAME_STATE.BOSS_REWARD ? 'armory' : null) {
  if (!kind || saveIsolated() || runCommitted) return;
  writeRunCheckpoint(serializeRunCheckpoint(run, { kind, armoryMode, rewardPicked: armoryRewardPicked }));
}

function renderResumeOffer() {
  const saved = loadRunCheckpoint();
  dom.continueRunBtn.hidden = !saved;
  if (saved) {
    setText(dom.continueRunDetail, `WAVE ${format(saved.wave)} · ${saved.daily ? `DAILY ${dailyLabel(saved.daily).toUpperCase()}` : DIFFICULTIES[saved.difficulty].label.toUpperCase()} · ${formatCompact(saved.score)}`);
    dom.continueRunBtn.setAttribute('aria-label', `Resume run: wave ${format(saved.wave)}, ${DIFFICULTIES[saved.difficulty].label}, score ${format(saved.score)}`);
  }
  updateDifficultyPicker();
  return saved;
}

function resumeRun() {
  const saved = loadRunCheckpoint();
  if (!saved) { renderResumeOffer(); return false; }
  clearTransient();
  resetRunTiming();
  if (!saved.daily) selectedDifficulty = saved.difficulty;
  run = createCleanRun(saved.seed, saved.difficulty);
  for (const key of ['wave', 'lives', 'points', 'score', 'skillPoints', 'bossesDefeated', 'kills', 'bestCombo', 'ecoUnspent']) run[key] = saved[key];
  run.feats = saved.feats || {};
  run.missions = saved.missions || dealMissions(saved.seed, missionStep(records.bestWave));
  run.missionsAnnounced = run.missions.filter(mission => missionView(mission, run).done).map(mission => mission.id);
  run.daily = saved.daily || null;
  run.purchaseCounts = { ...saved.purchaseCounts };
  run.upgradeTiers = { ...saved.upgradeTiers };
  Object.assign(run.player, saved.player);
  // A fresh stream per wave: resuming must not replay the exact same rolls.
  rng = mulberry32((saved.seed ^ Math.imul(saved.wave, 0x9e3779b1) ^ saved.savedAt) >>> 0);
  enemySerial = 0;
  hordeSerial = 0;
  gateSerial = 0;
  roadScroll = 0;
  boatFleet = createBoatFleet();
  stressMode = false;
  runCommitted = false;
  config = getWaveConfig(run.wave, run.difficulty);
  updateDifficultyPicker();
  if (saved.kind === 'wave') { startWave(); return true; }
  clearPlayerVolley();
  run.armoryPicks = saved.armoryPicks;
  run.lossesBy = saved.lossesBy;
  armoryRewardPicked = false;
  run.rewardChoices = saved.rewardChoices ? restoreRewardChoices(saved.rewardChoices, run) : null;
  armoryMode = run.rewardChoices?.length ? 'reward' : 'shop';
  setState(GAME_STATE.BOSS_REWARD);
  showBossRewards(true);
  updateHud(true);
  return true;
}

function startRun(seed = Date.now() >>> 0, difficulty = selectedDifficulty, daily = null) {
  clearTransient();
  resetRunTiming();
  if (!daily) selectedDifficulty = normalizeDifficulty(difficulty);
  run = createCleanRun(seed, daily ? 'veteran' : selectedDifficulty);
  run.daily = daily;
  run.feats = {};
  run.missions = dealMissions(run.seed, daily ? DAILY_STEP : missionStep(records.bestWave));
  // Everyone starts the daily run with the same squad, so its scores compare.
  const bonuses = startingBonuses(daily ? null : profile);
  run.player.power += bonuses.power;
  run.player.troops = Math.min(MAX_TROOPS, run.player.troops + bonuses.troops);
  run.player.plates = run.player.armor = run.player.platesMax += bonuses.plates;
  run.player.frenzyDuration += bonuses.frenzy;
  run.points += bonuses.points;
  rng = mulberry32(run.seed);
  enemySerial = 0;
  hordeSerial = 0;
  gateSerial = 0;
  roadScroll = 0;
  boatFleet = createBoatFleet();
  stressMode = false;
  runCommitted = false;
  startWave();
}

// Today's run: the same waves and missions for everyone, until the date changes.
function startDaily(date = dailyDate()) { startRun(dailySeed(date), 'veteran', date); }
function startAgain() { if (run.daily) startDaily(run.daily); else startRun(Date.now() >>> 0, run.difficulty); }

function countFeat(name) { const feats = run.feats ||= {}; feats[name] = (feats[name] || 0) + 1; }

function announceMissions() {
  if (!ACTIVE_STATES.includes(state)) return;
  for (const mission of newlyDone(run)) {
    addFloater(0, .56, `MISSION DONE · +${format(missionWorth(mission.pay))} SALVAGE`, '#9dffb0', 27, 2);
    audio.streak(3);
  }
}

// Tripled soldiers came for one wave. Whoever is left of them marches off.
function sendBorrowedHome() {
  if (!run.player.borrowed) return;
  const { leaving, player } = returnBorrowed(run.player, (run.waveLosses || 0) - (run.borrowedAt || 0));
  run.player = player;
  syncQueuedRoster();
  if (leaving) addFloater(0, .7, `${format(leaving)} MARCH OFF, AS AGREED`, '#ffe06b', 20, 1.6);
}

function dealGates() {
  const pair = makeGatePair(rng, run.wave, run.player);
  const special = multiplierGate(run.wave, run.player, run.offered ||= {});
  if (!special) return pair;
  run.offered[special.id] = Math.ceil(run.wave / 3);
  return [special, pair[0]];
}

function startWave() {
  clearTransient();
  // The daily run rolls each wave afresh, so how one wave went for you does
  // not change what the next one brings.
  if (run.daily) rng = mulberry32((run.seed ^ Math.imul(run.wave, 0x9e3779b1)) >>> 0);
  const front = waveFront(run.seed, run.wave);
  config = applyFront(getWaveConfig(run.wave, run.difficulty), front);
  run.waveIndex = run.wave - 1;
  run.waveTime = 0;
  run.bossTime = 0;
  run.spawnTimer = .35;
  run.gateTimer = run.wave === 1 ? 4.8 : 6.4;
  run.enemiesSpawned = 0;
  run.waveAudit = waveAuditEnabled ? {
    wave: run.wave, beganAt: simulationTime, duration: config.duration,
    peakActive: 0, peakPositiveDepth: 0, peakOpaque: 0, peakExposedBody: 0,
    peakEligible: 0, hudBottom: null, pulses: [], truncatedPulses: 0,
  } : null;
  run.clearBeat = null;
  run.waveLosses = 0;
  run.waveTroops = run.player.troops;
  run.combatBanner = null;
  run.events = planWaveEvents(rng, run.wave, config.duration);
  run.delayedStrikes = [];
  run.player.x = 0;
  run.player.targetX = 0;
  run.player._shot = .08;
  run.player.protectedFor = Math.max(0, run.player.protectedFor || 0);
  if (run.wave > 1 && (run.wave - 1) % WAVES_PER_SKY === 0) {
    const sky = SKY_CHAPTERS[skyChapterForWave(run.wave)].name;
    run.combatBanner = { title: `CHAPTER ${format((run.wave - 1) / WAVES_PER_SKY + 1)}`, detail: front ? `${sky} · ${front.name}` : sky, life: 1.8, maxLife: 1.8, celebrate: true };
  } else if (front) {
    run.combatBanner = { title: front.name, detail: front.short, life: 1.8, maxLife: 1.8, celebrate: true };
  }
  // Said the moment it is true, not only on the results screen.
  if (records.bestWave > 1 && run.wave === records.bestWave + 1) {
    addFloater(0, .6, 'YOUR BEST WAVE YET', '#ffe06b', 30, 1.8);
    audio.streak(4);
  }
  if (run.wave === 3 && !compactHintShown) {
    compactHintShown = true;
    addFloater(0, .62, 'HOLD to tighten your formation', '#91ebff', 19);
  }
  setState(GAME_STATE.PLAYING);
  updateHud(true);
  saveRunCheckpoint('wave');
}

function setState(next) {
  state = next;
  if (!ACTIVE_STATES.includes(next)) resetInput();
  run.phase = next;
  run.state = next;
  canvas.dataset.state = next;
  const hudVisible = ACTIVE_STATES.includes(next) || next === GAME_STATE.PAUSED || next === GAME_STATE.PAUSED_SHOP;
  const bossVisible = Boolean(run.boss) && (
    next === GAME_STATE.BOSS || next === GAME_STATE.RECOVERY ||
    (next === GAME_STATE.PAUSED && resumeState === GAME_STATE.BOSS)
  );
  dom.menu.classList.toggle('visible', next === GAME_STATE.HOME);
  if (next === GAME_STATE.HOME) {
    renderMetaPanel();
    renderResumeOffer();
    renderDaily();
    if (dom.cacheBanner) {
      if (returningCache.salvage > 0) {
        dom.cacheBanner.textContent = `+${format(returningCache.salvage)} salvage came in while you were away${returningCache.capped ? ' (cache full)' : ''}`;
        dom.cacheBanner.hidden = false;
      } else dom.cacheBanner.hidden = true;
    }
    returningCache.salvage = 0;
  }
  dom.pausePanel.classList.toggle('visible', next === GAME_STATE.PAUSED);
  const rewardVisible = next === GAME_STATE.BOSS_REWARD || next === GAME_STATE.PAUSED_SHOP;
  dom.rewardPanel.classList.toggle('visible', rewardVisible);
  if (!rewardVisible) closeUpgradeInfo();
  dom.gameOverPanel.classList.toggle('visible', next === GAME_STATE.GAME_OVER);
  dom.recoveryPanel.classList.toggle('hidden', next !== GAME_STATE.RECOVERY);
  dom.hud.classList.toggle('hidden', !hudVisible);
  dom.floatingStats.classList.toggle('hidden', !hudVisible);
  dom.frenzyBadge.classList.toggle('hidden', !hudVisible);
  dom.comboBadge.classList.toggle('hidden', state !== GAME_STATE.PLAYING || run.combo < 2 || run.comboTimer <= 0);
  dom.bossHud.classList.toggle('hidden', !bossVisible);
  const modalOpen = [GAME_STATE.PAUSED, GAME_STATE.PAUSED_SHOP, GAME_STATE.BOSS_REWARD, GAME_STATE.GAME_OVER].includes(next);
  for (const panel of [dom.menu, dom.pausePanel, dom.rewardPanel, dom.gameOverPanel]) {
    const visible = panel.classList.contains('visible');
    panel.inert = !visible;
    panel.setAttribute('aria-hidden', String(!visible));
  }
  dom.hud.inert = modalOpen;
  canvas.inert = modalOpen || next === GAME_STATE.HOME;
  const pausedView = next === GAME_STATE.PAUSED || next === GAME_STATE.PAUSED_SHOP;
  setText(dom.pauseBtn, pausedView ? '▶' : '❚❚');
  dom.pauseBtn.setAttribute('aria-label', pausedView ? 'Resume game' : 'Pause game');
  focusPanelForState(next);
  updateGateChoices();
  refreshEngagementY();
  fitHome();
}

function primaryHomeButton() {
  return dom.continueRunBtn && !dom.continueRunBtn.hidden ? dom.continueRunBtn : dom.playBtn;
}

function focusPanelForState(next) {
  requestAnimationFrame(() => {
    if (state !== next) return;
    const target =
      next === GAME_STATE.PAUSED ? dom.resumeBtn :
      next === GAME_STATE.GAME_OVER ? dom.retryBtn :
      (next === GAME_STATE.BOSS_REWARD || next === GAME_STATE.PAUSED_SHOP) ? (dom.rewardCards.querySelector('.reward-card:not([disabled])') || dom.rewardPanel.querySelector('.armory-continue')) :
      next === GAME_STATE.HOME ? primaryHomeButton() : ACTIVE_STATES.includes(next) ? canvas : null;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  });
}

function awardPoints(amount) {
  const before = addSafeCounter(run.points);
  run.points = addSafeCounter(before, amount);
  run.score = addSafeCounter(run.score, amount);
  return run.points - before;
}

function updateGateChoices() {
  const encounter = state === GAME_STATE.PLAYING ? run.gates.find(gate => !gate.resolved && gate.y >= .1 && gate.y <= .855) : null;
  const panel = dom.gateChoices;
  dom.floatingStats.classList.toggle('gate-summary', Boolean(encounter));
  if (!encounter) {
    if (panel.hidden) return false;
    panel.hidden = true;panel.classList.add('hidden');panel.dataset.encounter = '';return true;
  }
  const changed = panel.hidden || panel.dataset.encounter !== String(encounter.id);
  const lane = nearestLane(run.player.x);
  const selected = laneContains(lane, run.player.x) ? String(lane) : '';
  if (!changed && panel.dataset.selectedLane === selected) return false;
  panel.hidden = false;panel.classList.remove('hidden');
  if (changed) {
    panel.replaceChildren();
    const view = gateChoiceView(encounter);
    const heading = document.createElement('div');heading.className = 'gate-choice-heading';heading.textContent = 'STEER THROUGH A GATE';panel.append(heading);
    const cards = document.createElement('div');cards.className = 'gate-choice-cards';panel.append(cards);
    for (const choice of view.choices) {
      const card = document.createElement('div');card.className = 'gate-choice';card.dataset.lane = String(choice.lane);
      card.style.setProperty('--gate-tone', gatePalette(choice.tone)[0]);
      const title = document.createElement('strong');title.textContent = choice.laneLabel;card.append(title);
      for (const effect of choice.effects) {
        const line = document.createElement('span');line.textContent = effect;if (/^[−-]|^WIDE/.test(effect)) line.className = 'cost';card.append(line);
      }
      cards.append(card);
    }
    const neutral = document.createElement('div');neutral.className = 'gate-choice-neutral';neutral.dataset.lane = String(view.neutralLane);neutral.dataset.label = view.neutralLabel;panel.append(neutral);
    panel.dataset.encounter = String(encounter.id);
  }
  for (const choice of panel.querySelectorAll('[data-lane]')) choice.dataset.selected = String(choice.dataset.lane === selected);
  const neutral = panel.querySelector('.gate-choice-neutral');
  setText(neutral, selected === '' ? 'GAP - NO CHANGE' : neutral.dataset.label);
  panel.dataset.selectedLane = selected;
  return changed;
}

// A number that moves says which way: green for up, red for down.
const shownStats = new Map();
function showStat(element, value, text) {
  const before = shownStats.get(element);
  setText(element, text);
  shownStats.set(element, value);
  if (before === undefined || Math.abs(before - value) < .05 || REDUCED_MOTION || !ACTIVE_STATES.includes(state)) return;
  element?.animate?.([{ color: value > before ? '#8effa0' : '#ff7868', transform: 'scale(1.22)' }, { color: '#ffffff', transform: 'none' }], { duration: 380, easing: 'ease-out' });
}

function updateHud(force = false) {
  const activeEnemies = run.enemies.reduce((total, enemy) => total + (!enemy.dead ? 1 : 0), 0);
  const hudVisible = ACTIVE_STATES.includes(state) || state === GAME_STATE.PAUSED;
  const visibleSquad = visibleSquadCount(Math.max(1, run.player.troops), run.player.formationDensity);
  if (!sceneQualityActive && activeEnemies >= 155 && visibleSquad >= 55) sceneQualityActive = true;
  else if (sceneQualityActive && (activeEnemies < 115 || visibleSquad < 44)) sceneQualityActive = false;
  setCounterText(dom.waveLabel, run.wave, 'WAVE ');
  setText(dom.difficultyLabel, DIFFICULTIES[run.difficulty].label.toUpperCase());
  setText(dom.phaseLabel, state === GAME_STATE.BOSS ? 'BOSS' : state === GAME_STATE.RECOVERY ? 'RECOVERY' : 'HORDE');
  const progress = state === GAME_STATE.BOSS ? 1 : clamp(run.waveTime / config.duration, 0, 1);
  setWidth(dom.waveProgress, `${(progress * 100).toFixed(1)}%`);
  showStat(dom.troopsLabel, run.player.troops, formatCompact(run.player.troops));
  showStat(dom.powerLabel, run.player.power, formatCompact(run.player.power));
  showStat(dom.rateLabel, run.player.fireRate, run.player.fireRate.toFixed(1));
  showStat(dom.armorLabel, run.player.plates ?? 0, `${run.player.plates ?? 0}/${run.player.platesMax ?? 0}`);
  setCounterText(dom.scoreLabel, run.score);
  setCounterText(dom.pointsLabel, run.points);
  setText(dom.livesLabel, format(run.lives));
  if (records.bestScore > 0 && run.score > records.bestScore && !run.scoreBeaten && ACTIVE_STATES.includes(state)) {
    run.scoreBeaten = true;
    addFloater(0, .6, 'NEW HIGH SCORE', '#ffe06b', 30, 1.8);
    audio.streak(4);
  }
  announceMissions();
  updateMissionCard();
  const frenzyActive = run.frenzyTimer > 0;
  const frenzyShare = frenzyActive ? run.frenzyTimer / Math.max(.1, run.player.frenzyDuration) : run.frenzy / frenzyChargeTarget(run.wave);
  setText(dom.frenzyTimeLabel, frenzyActive ? run.frenzyTimer.toFixed(1) : String(Math.min(99, Math.floor(frenzyShare * 100))));
  setText(dom.frenzyUnitLabel, frenzyActive ? 's' : '%');
  dom.frenzyBadge.classList.toggle('charging', !frenzyActive);
  dom.frenzyBadge.classList.toggle('close', !frenzyActive && frenzyShare >= .85);
  dom.frenzyBadge.style.setProperty('--fill', clamp(frenzyShare, 0, 1).toFixed(3));
  setText(dom.comboLabel, `×${streakMultiplier(run.combo)}`);
  setText(dom.comboTimerLabel, `${format(run.combo)} KILLS`);
  dom.comboBadge.style.setProperty('--fill', clamp(run.comboTimer / COMBO_SECONDS, 0, 1).toFixed(3));
  dom.comboBadge.classList.toggle('hidden', state !== GAME_STATE.PLAYING || run.combo < 2 || run.comboTimer <= 0);
  dom.frenzyBadge.classList.toggle('hidden', !hudVisible);
  if (run.boss) {
    const hp = Math.max(0, run.boss.hp);
    setText(dom.bossName, run.boss.name);
    const move = BOSS_MOVES[run.boss.archetype];
    setText(dom.bossHint, run.boss.weak ? 'WEAK SPOT OPEN - STAND IN THE BLUE STRIP' : run.boss.special && move ? move.hint.toUpperCase() : bossArchetypeForWave(run.wave).hint);
    setText(dom.bossPhaseText, `PHASE ${['I', 'II', 'III'][run.boss.phase - 1]}`);
    setText(dom.bossHealthText, `${formatCompact(hp)} / ${formatCompact(run.boss.maxHp)}`);
    setWidth(dom.bossHealthFill, `${(clamp(hp / run.boss.maxHp, 0, 1) * 100).toFixed(1)}%`);
  }
  canvas.dataset.wave = String(run.wave);
  canvas.dataset.difficulty = run.difficulty;
  canvas.dataset.playerX = run.player.x.toFixed(3);
  canvas.dataset.troops = String(run.player.troops);
  canvas.dataset.visibleSquad = String(visibleSquad);
  canvas.dataset.activeEnemies = String(activeEnemies);
  if (force && state === GAME_STATE.PAUSED) { renderPauseDashboard(); renderPauseMissions(); }
  const gateLayoutChanged = updateGateChoices();
  refreshEngagementY(force || gateLayoutChanged);
  hudUpdateTimer = .1;
}

function addFloater(x, y, text, color = '#fff', size = 22, life = 1) {
  if (run.floaters.length >= 35) return null;
  const floater = pools.floaters.take({ x, y, text, color, size, life, feedbackKey: null, feedbackValue: 0, feedbackKind: null, feedbackDirty: false, mergeUntil: 0, dead: false });
  run.floaters.push(floater);
  return floater;
}

function addCombatFloater(kind, x, y, value = 1) {
  const key = kind === 'points' ? `${kind}:${nearestLane(x)}` : kind;
  const palette = { points:'#ffe06b', loss:'#ff8d8d', plates:'#aeeaff', protected:'#9df0ff', breach:'#ff6a5e' };
  // Hits on the squad come in bursts: keep one running total of each kind, and
  // show it on the open road just ahead of the front rank.
  const window = kind === 'points' ? .24 : .7;
  const existing = mergeCombatFeedback(run.floaters, key, value, simulationTime, window);
  const floater = existing || addFloater(kind === 'points' ? x : run.player.x, kind === 'points' ? y : Math.min(y, squadFrontY() - .035), '', palette[kind], kind === 'loss' ? 22 : 16, .9);
  if (!floater) return;
  if (!existing) {
    floater.feedbackKey = key;
    floater.feedbackValue = value;
    floater.mergeUntil = simulationTime + window;
  }
  floater.feedbackKind = kind;
  floater.feedbackDirty = true;
}

// Impact detonation for telegraph missiles: bigger, faster, longer-lived
// particles than the generic hit burst, biased outward so the boom reads as
// an explosion, not sparks.
function explosionBurst(x, y) {
  const room = Math.max(0, (run.enemies.length >= 150 || run.bullets.length >= 600 ? 100 : 210) * (run.sparks ?? 1) - run.particles.length);
  const parts = [
    ...Array.from({ length: 14 }, () => ({ color: '#ff8a3d', size: 4.5 + rng() * 6.5, speed: .3 })),
    ...Array.from({ length: 7 }, () => ({ color: '#fff2c1', size: 3 + rng() * 4, speed: .42 })),
    ...Array.from({ length: 5 }, () => ({ color: '#c33a2a', size: 5 + rng() * 6, speed: .18 })),
  ];
  for (const part of parts.slice(0, room)) {
    const angle = rng() * Math.PI * 2;
    const speed = part.speed * (.5 + rng());
    run.particles.push(pools.particles.take({
      x, y, previousX: x, previousY: y,
      vx: Math.cos(angle) * speed * .5, vy: Math.sin(angle) * speed * .62,
      life: .34 + rng() * .3, size: part.size, color: part.color, z: undefined, vz: undefined, dead: false,
    }));
  }
}

function burst(x, y, color, count = 8) {
  const room = Math.max(0, (run.enemies.length >= 150 || run.bullets.length >= 600 ? 100 : 210) * (run.sparks ?? 1) - run.particles.length);
  for (let index = 0; index < Math.min(count, room); index += 1) {
    run.particles.push(pools.particles.take({
      x, y, previousX: x, previousY: y,
      vx: (rng() - .5) * .14, vy: (rng() - .5) * .18,
      life: .38 + rng() * .32, size: 2 + rng() * 4, color, z: undefined, vz: undefined, dead: false,
    }));
  }
}

// Kill debris: armor chunks that hop off the deck with gravity, bounce once,
// and skid. z/vz are optional particle fields (near-pixel units).
function debrisBurst(x, y, color, heavy = false) {
  const room = Math.max(0, (run.enemies.length >= 150 || run.bullets.length >= 600 ? 100 : 210) * (run.sparks ?? 1) - run.particles.length);
  const count = heavy ? 9 : 6;
  const palette = [color, color, '#2b3238', '#1d2226', '#ff9a4a'];
  for (let index = 0; index < Math.min(count, room); index += 1) {
    const angle = rng() * Math.PI * 2;
    const speed = .06 + rng() * (heavy ? .2 : .14);
    run.particles.push(pools.particles.take({
      x, y, previousX: x, previousY: y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * .7,
      z: 2, vz: 80 + rng() * 95,
      life: .55 + rng() * .4, size: 1.6 + rng() * (heavy ? 3.2 : 2.4),
      color: palette[index % palette.length], dead: false,
    }));
  }
}

// Short-lived impact marks fade within the defeated actor's collapse.
const DECAL_CAP = 48;
const KILL_POP_CAP = 40;
const KILL_POP_SECONDS = .26;
function addScorch(x, y, heavy, life) {
  if (!run.decals) run.decals = [];
  if (run.decals.length >= DECAL_CAP) run.decals.shift();
  run.decals.push({ x, y, r: (heavy ? 19 : 12) * (.85 + rng() * .3), life, maxLife: life, seed: rng() });
  // The bright half of the same impact. Kills land far up the road, where the
  // old soft sparks had already faded out, so a defeat had no visible punch.
  if (!run.killPops) run.killPops = [];
  if (run.killPops.length >= KILL_POP_CAP) run.killPops.shift();
  run.killPops.push({ x, y, heavy, life: KILL_POP_SECONDS });
}

const squadLayoutCache = new Map();
let squadRosterCacheKey = null;
let squadRosterCache = null;
let squadFormationCache = null;
function squadLogicalSlots(troops = run.player.troops) {
  const rosterKey = `${troops}:${run.player.veterans || 0}:${run.player.formationDensity}`;
  if (rosterKey === squadRosterCacheKey) return squadRosterCache;
  const roster = squadRepresentation(troops, run.player.veterans, run.player.formationDensity);
  const visible = roster.length;
  const key = `${visible}:${run.player.formationDensity}`;
  let layout = squadLayoutCache.get(key);
  if (!layout) {
    const columns = squadColumnCount(visible, run.player.formationDensity);
    const rows = Math.max(1, Math.ceil(visible / columns));
    // Ranks close up as the crowd grows and its sprites shrink, so a big squad
    // reads as one mass instead of thin, widely spaced lines.
    const crowding = clamp((visible - 12) / 44, 0, 1);
    const rowGap = lerp(.048, .038, run.player.formationDensity / 6) * lerp(1, .66, crowding);
    const nearY = .955;
    const frontY = nearY - (rows - 1) * rowGap;
    layout = [];
    const basePerRow = Math.floor(visible / rows);
    const extraRows = visible % rows;
    for (let row = 0, index = 0; row < rows; row += 1) {
      const rowCount = basePerRow + (row < extraRows ? 1 : 0);
      for (let column = 0; column < rowCount; column += 1, index += 1) {
        layout.push({
          index, row, y: frontY + row * rowGap,
          colOffset: column - (rowCount - 1) / 2 + (rows > 1 && row % 2 ? .16 : -.16),
          phase: index * 1.71 + row * .43,
        });
      }
    }
    squadLayoutCache.set(key, layout);
  }
  squadRosterCacheKey = rosterKey;
  squadRosterCache = layout.map(slot => ({ ...slot, ...roster[slot.index] }));
  return squadRosterCache;
}

// The front rank, or the near edge of the road once nobody is left.
function squadFrontY() { return squadLogicalSlots()[0]?.y ?? .955; }

function soldierHeightAt(y) {
  const visible = visibleSquadCount(run.player.troops, run.player.formationDensity);
  const crowdScale = lerp(1.0, .42, clamp((visible - 8) / 56, 0, 1));
  const near = Math.min(H * .20, W * .28, 145) * crowdScale;
  return projectedPixels(sceneProjection, y, near);
}

function squadFormationGeometry() {
  const slots = squadLogicalSlots();
  const compact = run.compact || 0;
  if (squadFormationCache?.slots !== slots || squadFormationCache.width !== W || squadFormationCache.height !== H) {
    squadFormationCache = {
      slots, width: W, height: H,
      aspect: clamp(.87 + W / H * .24, .96, 1.24),
      spacing: slots.map(slot => slot.colOffset * soldierHeightAt(slot.y) * .33),
      laneWidths: slots.map(slot => Math.max(1, laneHalfWidth(slot.y))),
      offsets: new Array(slots.length),
    };
  }
  const geometry = squadFormationCache;
  if (geometry.compact === compact) return geometry;
  const { offsets, spacing, laneWidths, aspect } = geometry;
  const density = lerp(1.08, .78, run.player.formationDensity / 6) * lerp(1, .55, compact);
  let minimum = 0, maximum = 0;
  for (let i = 0; i < offsets.length; i++) {
    const x = spacing[i] * density * aspect / laneWidths[i];
    offsets[i] = x;
    minimum = Math.min(minimum, x);
    maximum = Math.max(maximum, x);
  }
  // Keep room to reach both outside gate lanes even on a small portrait screen.
  // Compression applies uniformly, preserving distinct columns at the rail.
  const scale = Math.min(1, 1.04 / Math.max(.001, maximum - minimum));
  if (scale < 1) { for (let i = 0; i < offsets.length; i++) offsets[i] *= scale; minimum *= scale; maximum *= scale; }
  geometry.compact = compact;
  geometry.minCenter = -LANE_LIMIT - minimum;
  geometry.maxCenter = LANE_LIMIT - maximum;
  return geometry;
}

function constrainSquadPosition() {
  const formation = squadFormationGeometry();
  run.player.targetX = clamp(run.player.targetX, formation.minCenter, formation.maxCenter);
  run.player.x = clamp(run.player.x, formation.minCenter, formation.maxCenter);
  return formation;
}

function squadSlotWorldX(slot) {
  return run.player.x + (squadFormationGeometry().offsets[slot.index] || 0);
}

// Veterans are spread evenly through the formation so the big units read across
// the whole line instead of clustering on one flank.
function veteranSlotSet(slots, veterans) {
  // Rendering and firing share proportional ordinary/veteran groups. A large
  // squad never turns every visible body into a veteran merely because the
  // absolute veteran count exceeds the sprite budget.
  const represented = slots.every(slot => typeof slot.veteran === 'boolean')
    ? slots : squadRepresentation(run.player.troops, veterans, run.player.formationDensity);
  return new Set(represented.filter(slot => slot.veteran).map(slot => slot.index));
}

// These anchors are shared with the renderer. The projectile is inverse-
// projected from the visible weapon tip, including animation and body lean.
function squadAnimationFrame(slot) {
  return ((Math.floor((run.waveTime + run.bossTime) * 10.5 + slot.phase) % 4) + 4) % 4;
}

function squadMuzzle(slot, veteran = false, barrel = 0) {
  const height = soldierHeightAt(slot.y) * (veteran ? VETERAN_SCALE : 1);
  const bob = Math.sin((run.waveTime + run.bossTime) * 10.5 + slot.phase) * height * .016 + height * .012;
  const anchor = SQUAD_MUZZLE_ANCHORS[squadAnimationFrame(slot)], lineX = squadSlotWorldX(slot);
  const muzzle = spriteMuzzle(sceneProjection, lineX, slot.y, height,
    anchor.x + barrel * SQUAD_VETERAN_BARREL_OFFSET, anchor.y, { bob, lean: run.player._visualLean || 0 });
  // Where the round flies on the road's flat plane: chest high, straight ahead
  // of the soldier. The raised barrel itself, on that plane, would lie further
  // out and further up the road, past anything already at arm's length.
  muzzle.lineX = lineX;
  muzzle.lineY = spriteMuzzle(sceneProjection, lineX, slot.y, height, 0, SQUAD_FIRE_HEIGHT, { bob }).y;
  return muzzle;
}

function bossPose(boss, y = boss.y, x = boss.x, alpha = 1) {
  const screen = projectToScreen(x, y, {});
  const near = Math.min(190, H * .24, W * .5) * (TYPE_STATS.heavy.scale || 1);
  const height = Math.min(projectedPixels(sceneProjection, y, near) * 2.35, H * .28, W * .34);
  const rig = bossRigDefinition(boss.archetype);
  const newRig = rig && runtimeAssets[rig.asset] ? rig : null;
  const nowStride = boss.stridePhase || 0, nowVx = boss.vx || 0;
  const stride = newRig ? lerp(boss.previousStridePhase ?? nowStride, nowStride, alpha) : nowStride;
  const vx = newRig ? lerp(boss.previousVx ?? nowVx, nowVx, alpha) : nowVx;
  const strideAmp = newRig ? lerp(1, .32, clamp((y - .68) / .069, 0, 1)) : y < .749 ? 1 : .32;
  const liftL = Math.max(0, Math.sin(stride));
  const liftR = Math.max(0, Math.sin(stride + Math.PI));
  const bob = Math.sin(stride * 2) * height * .011 * strideAmp - (liftL + liftR) * height * .004 * strideAmp;
  const sway = Math.sin(stride) * height * .008 * strideAmp + (boss.staggered > 0 ? Math.sin(boss.staggered * 46) * height * .03 * boss.staggered : 0);
  const tilt = clamp(-vx * .045, -.05, .05);
  const lean = newRig && Math.abs(tilt) <= .001 ? 0 : tilt;
  return { screen, height, bob, sway, lean, liftL, liftR, strideAmp, rig: newRig };
}

function bossMuzzle(boss, side = 1, pose = bossPose(boss), x = boss.x, y = boss.y) {
  const anchors = pose.rig?.muzzles || BOSS_MUZZLE_ANCHORS;
  const anchor = side < 0 ? anchors.left : anchors.right;
  return spriteMuzzle(sceneProjection, x, y, pose.height, anchor.x, anchor.y, pose);
}

function bossHitShape(boss, previous = false) {
  if (!boss) return null;
  const pose = bossPose(boss, previous ? (boss.previousY ?? boss.y) : boss.y, previous ? (boss.previousX ?? boss.x) : boss.x, previous ? 0 : 1);
  if (pose.rig) return bossRigHitShape(pose);
  return { x: pose.screen.x + pose.sway, y: pose.screen.y + pose.bob - pose.height * .48,
    radiusX: pose.height * .30, radiusY: pose.height * .40 };
}

function enemyMuzzle(enemy, y = enemy.y, x = enemy.x) {
  const clock = state === GAME_STATE.BOSS ? run.bossTime : run.waveTime;
  const height = enemyHeightAt(y, enemy.type);
  const bob = Math.sin(clock * 8 + (enemy.bob || 0)) * height * .006;
  const anchor = enemyMuzzleAnchor(enemy.type, enemyMarchFrame(enemy), enemy.charmed);
  return spriteMuzzle(sceneProjection, x, y, height, anchor.x, anchor.y, {bob});
}

function fireCharmedShot(enemy) {
  if (run.bullets.length >= MAX_PLAYER_BULLETS || run.pendingTrajectories?.length) return false;
  const origin = enemyMuzzle(enemy);
  let target = null, best = Infinity;
  for (const other of run.enemies) {
    const aim = other.hitGeometry?.aim || other;
    if (other.dead || other.charmed || other.damageEligible === false || other.y < engageWorldY || aim.y >= origin.y) continue;
    const distance = Math.abs(aim.x-origin.x) + Math.abs(aim.y-origin.y)*.6;
    if (distance < best) { best=distance; target=aim; }
  }
  if (!target) return false;
  const velocity = launchVelocity(origin,target,1.02*run.player.bulletSpeed,0,Math.PI*85/180);
  run.bullets.push(pools.bullets.take({
    x:origin.x,y:origin.y,previousX:origin.x,previousY:origin.y,originX:origin.x,originY:origin.y,
    vx:velocity.vx,vy:velocity.vy,power:1+(run.player.taming||0),sourceCount:1,
    critical:false,criticalChance:0,criticalCount:0,logicalMultiplicity:1,bodySources:1,basePower:1+(run.player.taming||0),kind:'ally',radius:RIFLE_RADIUS,age:0,previousAge:0,deliveryDelay:0,
    hitsLeft:1,bouncesLeft:0,lastHitId:-1,hitIds:null,shooter:-2,barrel:0,dead:false,shock:0,frost:0,taming:0,
  }));
  enemy.charmedShot=.8; enemy.shotFlash=.12;
  burst(origin.x,origin.y,'#7dff8a',2);
  return true;
}

function syncQueuedRoster() {
  const before=run.fireRosterObserved;
  if(before&&before.troops===run.player.troops&&before.veterans===(run.player.veterans||0))return;
  const current={troops:run.player.troops,veterans:run.player.veterans||0};
  if(before){
    run.fireRosterRevision=(run.fireRosterRevision||0)+1;
    const states=new Set();
    if(run.pendingVolley?.bodyState)states.add(run.pendingVolley.bodyState);
    for(const group of run.fireDebtGroups||[])if(group.bodyState)states.add(group.bodyState);
    for(const body of states)updateVolleyBodyState(body,before,current);
  }
  run.fireRosterObserved=current;
}

function advancePlayerFire(dt) {
  syncQueuedRoster();
  const frenzy = run.frenzyTimer > 0;
  const cadence = 1 / (run.player.fireRate * (frenzy ? 1.42 : 1));
  const clock = advanceFireClock(run.player._shot,dt,cadence);
  run.player._shot = clock.remaining;
  const groups = run.fireDebtGroups || (run.fireDebtGroups = []);
  if (clock.due) {
    const signature = [run.player.power,run.player.bulletSpeed,run.player.fireRate,run.player.projectiles,
      run.player.pierce,run.player.criticalChance,run.player.shock||0,run.player.frost||0,run.player.taming||0,
      run.player.ricochet||0,run.player.troops,run.player.veterans||0,run.player.formationDensity,frenzy,run.upgradeTiers?.heavyOrdnance||0,run.fireRosterRevision||0].join(',');
    let group=groups.at(-1);
    if (!group || group.signature !== signature) {
      group={signature,multiplicity:0,firstDueAt:simulationTime+clock.firstOffset,lastDueAt:simulationTime+clock.lastOffset,
        cadence,player:{...run.player},bodyState:createVolleyBodyState(run.player),frenzy,kind:(run.upgradeTiers?.heavyOrdnance||0)>0?'ordnance':'rifle'};
      groups.push(group);
    }
    group.multiplicity+=clock.due; group.lastDueAt=simulationTime+clock.lastOffset;
    run.fireDebt=(run.fireDebt||0)+clock.due;
    run.logicalVolleysDue=(run.logicalVolleysDue||0)+clock.due;
    run.peakFireDebt=Math.max(run.peakFireDebt||0,run.fireDebt);
  }
  if (run.pendingVolley || run.pendingTrajectories?.length || !groups.length) return;
  const group=groups[0],count=Math.min(group.multiplicity,MAX_PACKET_VOLLEYS);
  const before=run.logicalVolleysStarted||0;
  fireBurst(count,{scheduled:true,player:group.player,bodyState:group.bodyState,frenzy:group.frenzy,kind:group.kind,firstDueAt:group.firstDueAt,lastDueAt:group.firstDueAt+(count-1)*group.cadence});
  if ((run.logicalVolleysStarted||0)>before) {
    group.multiplicity-=count;run.fireDebt-=count;
    group.firstDueAt+=count*group.cadence;
    if (!group.multiplicity)groups.shift();
  }
}

function fireBurst(multiplicity = 1, options = {}) {
  syncQueuedRoster();
  rebuildBuckets();
  // A saturated volley is deferred, never silently discarded or restarted.
  // Each soldier emits its complete fan and both veteran barrels together;
  // the cursor resumes at the next soldier as soon as space is available.
  if (run.pendingVolley || run.pendingTrajectories?.length) return 0;
  const slots = squadLogicalSlots();
  if (!slots.length) return 0;
  multiplicity=Math.max(1,Math.min(MAX_PACKET_VOLLEYS,Math.floor(multiplicity)||1));
  const player=options.player||run.player;
  const frenzy = options.frenzy ?? run.frenzyTimer > 0;
  const spreadCount = player.projectiles;
  const spread = spreadCount === 1 ? [0] : Array.from({ length: spreadCount }, (_, index) => lerp(-.062, .062, index / (spreadCount - 1)));
  const middle = Math.floor(spread.length / 2);
  const offsets = [spread[middle] ?? 0, ...spread.filter((_, index) => index !== middle)].map(offset => ({ offset, bonus: false }));
  if (frenzy) {
    const edge = spreadCount === 1 ? 0 : .062;
    offsets.push({ offset: -(edge + .075), bonus: true }, { offset: edge + .075, bonus: true });
  }
  const sameRoster=player.troops===run.player.troops&&(player.veterans||0)===(run.player.veterans||0)&&player.formationDensity===run.player.formationDensity;
  const roster=sameRoster&&slots.every(slot=>typeof slot.bodies==='number')?slots:
    squadRepresentation(player.troops,player.veterans||0,player.formationDensity);
  const start=(run.volleyStart||0)%roster.length;
  const order=Array.from({length:roster.length},(_,index)=>(start+index)%roster.length);
  run.volleyStart=(start+1)%roster.length;
  const kind=options.kind||((run.upgradeTiers?.heavyOrdnance||0)>0?'ordnance':'rifle');
  const bodyState=options.bodyState?{...options.bodyState}:updateVolleyBodyState(createVolleyBodyState(player),player,run.player);
  run.pendingVolley = { order, roster, bodyState, kind, multiplicity,cursor: 0, offsets, frenzy, spreadCount, player: player===run.player?{...player}:player,
    veterans: veteranSlotSet(slots,player.veterans),startedAt:simulationTime,firstDueAt:options.firstDueAt??simulationTime,
    lastDueAt:options.lastDueAt??simulationTime,emitted:0 };
  if(!options.scheduled)run.logicalVolleysDue=(run.logicalVolleysDue||0)+multiplicity;
  run.logicalVolleysStarted=(run.logicalVolleysStarted||0)+multiplicity;
  run.maxPacketMultiplicity=Math.max(run.maxPacketMultiplicity||0,multiplicity);
  return drainPlayerVolley();
}

function drainPlayerVolley() {
  syncQueuedRoster();
  const volley = run.pendingVolley;
  if (!volley || run.pendingTrajectories?.length) return 0;
  const slots = squadLogicalSlots();
  const player = volley.player;
  const power = player.power * projectileDamageFactor(volley.spreadCount) * (volley.frenzy ? 1.25 : 1);
  const speed = 1.02 * player.bulletSpeed * (volley.frenzy ? 1.18 : 1);
  const multiplicity=volley.multiplicity||1;
  if(run.logicalWorkRemaining==null)run.logicalWorkRemaining=MAX_LOGICAL_ROUND_WORK;
  let emitted = 0;
  let activeLogical=activeLogicalRoundCount(run.bullets,run.pendingTrajectories||[]);
  const currentVeterans=veteranSlotSet(slots,run.player.veterans);
  const currentVeteranSlots=slots.filter(slot=>currentVeterans.has(slot.index));
  const currentOrdinarySlots=slots.filter(slot=>!currentVeterans.has(slot.index));
  const body=volley.bodyState;
  const veteranRatio=body.originalVeterans?body.veterans/body.originalVeterans:0;
  const ordinaryRatio=body.originalOrdinary?(body.ordinary+body.convertedOrdinary)/body.originalOrdinary:0;
  while (volley.cursor < volley.order.length) {
    const sourceIndex=volley.order[volley.cursor];
    const source=volley.roster?.[sourceIndex]||slots[sourceIndex];
    if(!source||!slots.length||run.player.troops<=0){volley.cursor+=1;continue;}
    const veteran=source.veteran??volley.veterans.has(sourceIndex);
    const sourceCount=(source.bodies??1)*(veteran?veteranRatio:ordinaryRatio);
    if(sourceCount<=0){volley.cursor+=1;continue;}
    // Representation can change after boats, training, casualties or compact
    // formation. Preserve old surviving body strength and use a current gun;
    // a changed visible slot's fractional weight is not a casualty.
    const matching=veteran?currentVeteranSlots:currentOrdinarySlots;
    const available=matching.length?matching:slots;
    const preferred=slots[sourceIndex];
    const slot=preferred&&currentVeterans.has(preferred.index)===veteran?preferred:available[sourceIndex%available.length];
    const visibleVeteran=currentVeterans.has(slot.index);
    const count = completeBurstSize(volley.spreadCount, volley.frenzy, veteran);
    if (MAX_PLAYER_BULLETS - run.bullets.length < count || run.logicalWorkRemaining < count*multiplicity || activeLogical+count*multiplicity>MAX_ACTIVE_LOGICAL_ROUNDS) {
      run.debugVolleyDeferred = (run.debugVolleyDeferred || 0) + 1;
      break;
    }
    // A complete fan leaves the same barrel in one simulation step. Resolve
    // its muzzle and target once, then keep the pellet and critical roll order.
    const launchSources = (veteran ? [-1, 1] : [0]).map(barrel => {
      const visibleBarrel = visibleVeteran ? (barrel || -1) : 0;
      const origin = squadMuzzle(slot, visibleVeteran, visibleBarrel);
      // Fire goes where you stand, and hits what is right in front of you. The
      // picture of the round starts at the barrel and joins this path at once.
      const line = { x: origin.lineX ?? origin.x, y: origin.lineY ?? origin.y };
      let target = findAimTarget(enemyBuckets, Y_BUCKETS, line, engageWorldY);
      target = target?.hitGeometry?.aim || target;
      let maxAngle = Math.PI / 5;
      // In line with an open weak spot, a soldier leaves the escorts behind the
      // boss alone and shoots at it. Anyone closer than the boss still comes first.
      const weakAim = Boolean(run.boss?.weak) && !(target?.y > run.boss.y) && Math.abs(line.x - weakSpotX(run.boss)) <= WEAK_REACH;
      if ((!target || weakAim) && run.boss) {
        const pose = bossPose(run.boss);
        const aim = weakAim ? run.boss.weak.spot : pose.rig?.aim;
        // Boss centre in the same plane as the moving rounds. Aim is fixed
        // once, within an 85 degree forward cone; steering still evades fire.
        target = spriteMuzzle(sceneProjection, run.boss.x, run.boss.y, pose.height, aim?.x ?? 0, aim?.y ?? -.48, pose);
        maxAngle = Math.PI * 85 / 180;
      }
      return { barrel, visibleBarrel, origin, line, target, maxAngle, weakAim };
    });
    let emittedBarrels = 0;
    for (const { offset, bonus } of volley.offsets) {
      for (const { barrel, visibleBarrel, origin, line, target, maxAngle, weakAim } of launchSources) {
        const velocity = launchVelocity(line, target, speed, offset * .72 + barrel * .0048, maxAngle);
        const bullet=pools.bullets.take({
          x: line.x, y: line.y, previousX: line.x, previousY: line.y, originX: origin.x, originY: origin.y,
          vx: velocity.vx, vy: velocity.vy, age: 0, previousAge: 0, deliveryDelay: 0,
          kind: volley.kind,
          radius: volley.kind === 'ordnance' ? ORDNANCE_RADIUS : RIFLE_RADIUS,
          hitsLeft: 1 + player.pierce, bouncesLeft: player.ricochet || 0, lastHitId: -1, hitIds: null,
          shooter: slot.index, barrel:visibleBarrel, dead: false, shock: player.shock || 0, frost: player.frost || 0, taming: player.taming || 0, weakAim,
        });
        const basePower=power*(veteran?1.05:1)*(bonus ? .55 : 1)
          *(1-.07*(player.shock||0))*(1-.05*(player.frost||0))*(1-.06*(player.taming||0));
        initializePacket(bullet,multiplicity,sourceCount,basePower,player.criticalChance,rng);
        run.logicalBodyRoundsEmitted=(run.logicalBodyRoundsEmitted||0)+sourceCount*multiplicity;
        run.bullets.push(bullet);
        emitted += 1;
        emittedBarrels |= 1 << (visibleBarrel + 1);
      }
    }
    run.logicalWorkRemaining-=count*multiplicity;
    activeLogical+=count*multiplicity;
    run.logicalWorkPeak=Math.max(run.logicalWorkPeak||0,MAX_LOGICAL_ROUND_WORK-run.logicalWorkRemaining);
    markMuzzleFlash(run.muzzleFlashes, slot.index, visibleVeteran, emittedBarrels);
    volley.cursor += 1;
  }
  volley.emitted += emitted;
  if (emitted) { audio.shot(run.frenzyTimer > 0); run.shotsEmitted = (run.shotsEmitted || 0) + emitted;
    run.logicalRoundsEmitted=(run.logicalRoundsEmitted||0)+emitted*multiplicity;
    run.maxVolleyDeliveryLag=Math.max(run.maxVolleyDeliveryLag||0,simulationTime-volley.firstDueAt); }
  if (volley.cursor >= volley.order.length) {
    run.completedVolleys = (run.completedVolleys || 0) + 1;
    run.logicalVolleysCompleted=(run.logicalVolleysCompleted||0)+multiplicity;
    run.lastVolley = { rounds:volley.emitted,logicalRounds:volley.emitted*multiplicity,multiplicity,
      seconds:simulationTime-volley.startedAt,firstDueAt:volley.firstDueAt,lastDueAt:volley.lastDueAt,deliveredAt:simulationTime };
    run.pendingVolley = null;
  }
  return emitted;
}

function chooseEnemyType() {
  const roll = rng();
  let cursor = 0;
  for (const [type, chance] of Object.entries(config.composition)) {
    cursor += chance;
    if (roll <= cursor) return type;
  }
  return 'grunt';
}

function spawnEnemy(type = 'grunt', options = {}) {
  if (run.enemies.length >= MAX_ACTIVE_ENEMIES) return null;
  const stats = TYPE_STATS[type] || TYPE_STATS.grunt;
  const lane = clamp(Math.round(options.lane ?? Math.floor(rng() * 3)), 0, 2);
  const lineX = clamp(options.x ?? laneCenter(lane), laneBounds(lane, .018).min, laneBounds(lane, .018).max);
  const scaledHp = Math.max(1, Math.round(enemyHitPoints(type, run.wave, undefined, config.enemyGrowthOffset) * (config.enemyHp || 1) * (options.hpFactor || 1)));
  const enemy = pools.enemies.take({
    id: ++enemySerial, type, lane, x: lineX, previousX: lineX, lineX,
    y: options.y ?? (HAZE_ENTRY_Y - rng() * .04), previousY: options.y ?? HAZE_ENTRY_Y, engagedAt: null,
    damageEligible: false, visibility: null, visibleAt: null, visibleSeconds: 0,
    lastVisibilityAt: null, lastBodyVisible: false, firstVisibleDrawAt: null,
    visibleDrawFrames: 0, visibleDrawSeconds: 0, lastVisibleDrawAt: null, lastVisibleRenderFrame: -1,
    deathAudit: null, drawVisibility: null, drawVisibilityShape: null,
    spawnedAt: simulationTime, splitParentId: options.splitParentId ?? null, splitSide: options.splitSide ?? 0,
    splitSource: options.splitSource ?? null, splitOuter: options.splitOuter ?? false, deathContactX: null, deathContactY: null, instantSplitDeath: false, deathFrame: null, splitDeathPose: null,
    elite: null, eliteName: null, eliteReward: 0, showBar: false, volleyCadence: null,
    shells: false, hitCap: type === 'bulwark' ? bulwarkHitCap(scaledHp) : null, auraRadiusX: null, auraRadiusY: null, auraFactor: null,
    noSplit: false, reflectedOnce: false, tameRolled: false, charmed: false,
    charmedUntil: 0, charmedShot: 0, chillFactor: 1, chillUntil: 0, haltUntil: 0,
    hp: scaledHp, maxHp: scaledHp, rewardFactor: options.rewardFactor || 1,
    shield: type === 'shield' ? Math.min(3, (stats.shield || 0) + Math.floor(run.wave / 14)) : 0,
    maxShield: type === 'shield' ? Math.min(3, (stats.shield || 0) + Math.floor(run.wave / 14)) : 0,
    speed: options.speed ?? config.enemySpeed * stats.speed * (.97 + rng() * .06) * (options.speedFactor || 1),
    scale: stats.scale, contact: enemyContactDamage(type, run.wave),
    bob: options.marchPhase ?? rng() * 1000,
    hordeId: options.hordeId ?? null, hordeRow: options.hordeRow ?? 0,
    formation: options.formation ?? 'wall', shotTimer: options.shotTimer ?? (.9 + rng() * 1.5),
    canShoot: type === 'gunner' || type === 'demolition' || type === 'technical' || run.wave >= (stats.rangedFrom ?? Infinity),
    rewarded: false, dead: false, deathLife: 0, hitFlash: 0, shotFlash: 0,
  });
  enemy.previousY = enemy.y;
  run.enemies.push(enemy);
  run.enemiesSpawned += 1;
  return enemy;
}

function formationLanes(type) {
  if (type === 'column') return [Math.floor(rng() * 3)];
  if (type === 'split-lane') {
    const safe = Math.floor(rng() * 3);
    return [0, 1, 2].filter(lane => lane !== safe);
  }
  return [0, 1, 2];
}

function spawnFormation(forcedType, forcedCount) {
  if (run.pendingDescendants.length) return 0;
  const active = run.enemies.reduce((total, enemy) => total + (!enemy.dead ? 1 : 0), 0);
  const capacity = Math.min(config.activeCap - active, MAX_ACTIVE_ENEMIES - run.enemies.length);
  if (capacity <= 0) return 0;
  // Early waves lean into huge low-HP melt swarms (Bryan): more bodies on the
  // road, each dying fast, so the opening minutes are constant visible melting.
  // Later waves keep mixed, tougher formations instead of bigger ones.
  const swarmWave = !forcedType && run.wave <= 6 && rng() < (config.front ? .45 : .6);
  const swarmSprinters = swarmWave && config.composition.sprinter > 0;
  const formation = forcedType || (swarmWave ? 'wall' : FORMATIONS[Math.floor(rng() * FORMATIONS.length)]);
  const baseDesired = forcedCount ?? Math.min(config.hordeSize, Math.max(0, config.activeTarget - active));
  const desired = swarmWave ? Math.round(baseDesired * 1.6) : baseDesired;
  let count = Math.min(capacity, Math.max(0, desired));
  if (!count) return 0;
  const lanes = formationLanes(formation);
  const columnsPerLane = swarmWave ? 5 : formation === 'column' ? 2 : formation === 'wedge' ? 3 : 4;
  const rowGap = swarmWave ? .026 : formation === 'column' ? .029 : .033;
  // A long two-file column could put its last soldier almost one world unit
  // behind the horizon. Limit only the next pulse's rows; never compress rows,
  // move existing actors, discard emitted actors, or clear a wave early.
  const possibleTypes = swarmWave ? (swarmSprinters ? ['grunt', 'sprinter'] : ['grunt'])
    : Object.keys(config.composition).filter(type => config.composition[type] > 0);
  if (!swarmWave && formation === 'protected-core' && run.wave >= 3) possibleTypes.push('shield');
  if (!swarmWave && run.wave >= 8 && formation !== 'column' && formation !== 'split-lane') {
    possibleTypes.push('shield');
    if (run.wave >= 12) possibleTypes.push('heavy');
  }
  const slowestType = Math.min(...(possibleTypes.length ? possibleTypes : ['grunt'])
    .map(type => (TYPE_STATS[type]?.speed || 1) * (type === 'demolition' ? .85 : 1)));
  const minimumSpeed = config.enemySpeed * slowestType * .97 * (swarmWave ? 1.06 : 1);
  const maximumDepth = minimumSpeed * FORMATION_ENTRY_SECONDS;
  const maximumRows = Math.max(1, Math.floor((maximumDepth - .008 - (lanes.length - 1) * .008) / rowGap) + 1);
  count = Math.min(count, maximumRows * columnsPerLane * lanes.length);
  const hordeId = ++hordeSerial;
  const perLane = Math.ceil(count / lanes.length);
  const firstEnemyId = enemySerial + 1;
  let spawned = 0;
  for (let laneIndex = 0; laneIndex < lanes.length && spawned < count; laneIndex += 1) {
    const lane = lanes[laneIndex];
    const laneCount = Math.min(perLane, count - spawned);
    for (let local = 0; local < laneCount; local += 1) {
      const row = Math.floor(local / columnsPerLane);
      const column = local % columnsPerLane;
      const rowCount = Math.min(columnsPerLane, laneCount - row * columnsPerLane);
      const bounds = laneBounds(lane, .028);
      const spread = (bounds.max - bounds.min) * .82;
      let offset = rowCount === 1 ? 0 : lerp(-spread / 2, spread / 2, column / (rowCount - 1));
      if (formation === 'wedge') offset *= 1 - Math.min(.65, row * .09);
      if (formation === 'staggered') offset += (row % 2 ? .025 : -.025);
      let type = chooseEnemyType();
      if (swarmWave) {
        const roll = rng();
        type = swarmSprinters && roll >= .78 && roll < .9 ? 'sprinter' : 'grunt';
      } else if (formation === 'protected-core' && local % columnsPerLane === Math.floor(columnsPerLane / 2) && run.wave >= 3) type = 'shield';
      else if (run.wave >= 8 && row === 0 && formation !== 'column' && formation !== 'split-lane') {
        // Later waves read tougher at a glance: an armored front row soaks the
        // first volleys while the softer ranks stack up behind it.
        type = run.wave >= 12 && local % 2 === 0 ? 'heavy' : 'shield';
      }
      const y = HAZE_ENTRY_Y - .008 - row * rowGap - laneIndex * .008;
      spawnEnemy(type, {
        lane, x: clampToLaneLocal(laneCenter(lane) + offset, lane), y,
        hordeId, hordeRow: row, formation,
        hpFactor: swarmWave ? .62 : 1, rewardFactor: swarmWave ? .7 : 1,
        speedFactor: swarmWave ? 1.06 : 1,
        marchPhase: hordeId * .71 + row * .32 + column * .19,
      });
      spawned += 1;
    }
  }
  if (run.waveAudit) {
    if (run.waveAudit.pulses.length < 128) run.waveAudit.pulses.push({
      time: run.waveTime, simulationTime, formation, lanes: [...lanes],
      desired, spawned, columnsPerLane, rowGap, activeBefore: active,
      firstEnemyId, lastEnemyId: enemySerial,
    });
    else run.waveAudit.truncatedPulses += 1;
  }
  return spawned;
}

function clampToLaneLocal(x, lane) {
  const bounds = laneBounds(lane, .025);
  return clamp(x, bounds.min, bounds.max);
}

// Elite miniboss: a named, wave-scaled heavy that marches mid-wave with its
// own volley pattern and a real point bounty. HP is a share of the chapter's
// boss, so it stays on the road long enough to be fought.
function spawnElite(def) {
  // A due event may retry while the physical pool is full. Refusal must not
  // consume a lane draw or announce an elite that never entered the world.
  if (!def || run.boss || run.enemies.length >= MAX_ACTIVE_ENEMIES) return null;
  const lane = Math.floor(rng() * 3);
  const enemy = spawnEnemy(def.baseType, {
    lane, x: laneCenter(lane), y: HAZE_ENTRY_Y - .01,
    speedFactor: def.speedFactor,
  });
  if (!enemy) return null;
  const hp = eliteHitPoints(def, config.bossHp);
  enemy.hp = hp;
  enemy.maxHp = hp;
  enemy.elite = def.id;
  enemy.eliteName = def.name;
  enemy.scale = def.scale;
  enemy.contact = def.contact + Math.floor(run.wave / 6);
  enemy.showBar = true;
  enemy.canShoot = true;
  enemy.volleyCadence = def.volleyCadence;
  enemy.shells = def.shells;
  enemy.hitCap = def.hitCap ? bulwarkHitCap(hp, def.hitCap, 120) : null;
  enemy.shotTimer = 2.4;
  enemy.eliteReward = eliteRewardPoints(def, run.wave);
  if (def.auraRadiusX) {
    enemy.auraRadiusX = def.auraRadiusX;
    enemy.auraRadiusY = def.auraRadiusY;
    enemy.auraFactor = def.auraFactor;
  }
  addFloater(0, .46, `ELITE - ${def.name}`, '#ff9d4a', 28, 2.2);
  addTrauma(.4);
  triggerHitStop(.06);
  audio.bossPhase();
  return enemy;
}

// Mid-wave events (planned per wave by encounters.planWaveEvents): enemy
// surges, strafing runs across the lanes, and elite minibosses.
function triggerWaveEvent(event) {
  if (!event || state !== GAME_STATE.PLAYING) return false;
  if (event.kind === 'elite') {
    const enemy = spawnElite(eliteForWave(run.wave));
    if (run.waveAudit) {
      const events = run.waveAudit.events ||= [];
      let audit = events.find(value => value.kind === 'elite' && value.at === event.at);
      if (!audit) events.push(audit = { kind: 'elite', at: event.at, firstAttemptAt: run.waveTime,
        attempts: 0, capacityDeferrals: 0, deliveredAt: null, actorId: null });
      audit.attempts += 1;
      if (enemy) { audit.deliveredAt = run.waveTime; audit.actorId = enemy.id; }
      else audit.capacityDeferrals += 1;
    }
    return Boolean(enemy);
  }
  if (event.kind === 'surge') {
    const firstEnemyId = enemySerial + 1;
    const spawned = spawnFormation('staggered', Math.min(34, 12 + run.wave * 2));
    if (run.waveAudit) {
      const events = run.waveAudit.events ||= [];
      let audit = events.find(value => value.kind === 'surge' && value.at === event.at);
      if (!audit) events.push(audit = { kind:'surge',at:event.at,firstAttemptAt:run.waveTime,
        attempts:0,capacityDeferrals:0,deliveredAt:null,spawned:0,firstEnemyId:null,lastEnemyId:null });
      audit.attempts += 1;
      if (spawned) Object.assign(audit,{deliveredAt:run.waveTime,spawned,firstEnemyId,lastEnemyId:enemySerial});
      else audit.capacityDeferrals += 1;
    }
    if (!spawned) return false;
    addFloater(0, .5, 'ENEMY SURGE', '#ff8a5c', 26, 1.6);
    addTrauma(.25);
    audio.warning();
    return true;
  }
  if (event.kind === 'strafe') {
    addFloater(0, .5, 'STRAFING RUN', '#ffb25f', 24, 1.4);
    audio.warning();
    const order = [0, 1, 2];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    addTelegraph(order[0], .95, 'strafe', null, { speed: .5 * config.pressure, damage: 1 });
    addTelegraph(order[1], 1.2, 'strafe', null, { speed: .5 * config.pressure, damage: 1 });
    // The third lane fires late, after the first impacts, so the fair-play
    // invariant (one genuinely open lane at any moment) always holds.
    run.delayedStrikes.push({ lane: order[2], at: run.waveTime + 1.9, warn: .9, speed: .48 * config.pressure, fired: false });
  }
}

function spawnGateEncounter(options = makeGatePair(rng, run.wave, run.player), forcedY = -.04, forcedNeutralLane = null) {
  const laneRng = forcedNeutralLane == null ? rng : () => (forcedNeutralLane + .01) / 3;
  const encounter = makeGateEncounter(++gateSerial, options, forcedY, laneRng);
  for (const gate of encounter.gates) gate.encounter = encounter;
  run.gates.push(encounter);
  return encounter;
}

function spawnEnemyProjectile(enemy, options = {}) {
  const kind = options.kind ?? 'enemy';
  let reserved = 0;
  for (const warning of run.telegraphs) {
    if (!warning.fired && !warning.dead && warning !== options.reservation) reserved += 1;
  }
  const warned = kind === 'lane' || kind === 'hazard';
  const limit = Math.min(MAX_ENEMY_BULLETS - reserved,
    warned ? MAX_ENEMY_BULLETS : MAX_ENEMY_BULLETS - MAX_WARNED_LANES);
  if (run.enemyBullets.length >= limit) {
    const rejected = run.hostileCapacityRejections ||= Object.create(null);
    rejected[kind] = (rejected[kind] || 0) + 1;
    return null;
  }
  const lane = clamp(options.lane ?? enemy.lane ?? nearestLane(enemy.x), 0, 2);
  const startY = options.y ?? enemy.y + .025;
  const x = options.x ?? enemy.x;
  const bullet = pools.enemyBullets.take({
    kind, lane, x, y: startY, previousX: x, previousY: startY,
    originX: x, originY: startY,
    vx: options.vx ?? 0, vy: options.vy ?? (.35 + Math.log2(run.wave + 1) * .012) * config.pressure,
    radius: options.radius ?? .06, damage: options.damage ?? 1,
    color: options.color ?? '#ff6948', age: 0, collisionResolved: false, dead: false,
  });
  run.enemyBullets.push(bullet);
  enemy.shotFlash = .12;
  return bullet;
}

function warnedShotRadius(kind) {
  return kind === 'demolition' ? .17 : .13;
}

function addTelegraph(lane, time, kind, source = null, options = {}) {
  if (run.telegraphs.length >= 24) return null;
  // Fair-play invariant: at most two of the three lanes may be threatened at
  // once, counting overlaps between concurrent patterns. A third-lane warning
  // is refused so there is always a genuinely open escape lane.
  const covered = new Set();
  let reserved = 0;
  for (const active of run.telegraphs) if (!active.fired && !active.dead) {
    covered.add(active.lane);
    reserved += 1;
  }
  // Reserve a real slot before displaying the warning. Count allocated entries
  // until compaction, so admission can never exceed the physical pool bound.
  if (run.enemyBullets.length + reserved >= MAX_ENEMY_BULLETS) return null;
  for (const shot of run.enemyBullets) {
    if (!shot.dead && !shot.collisionResolved && shot.damage > 0 && (shot.kind === 'lane' || shot.kind === 'hazard')) covered.add(shot.lane);
  }
  // Never two alerts in one lane, even while both are still in the warning
  // stage -- a second warning in a threatened lane reads as stacking noise.
  if (covered.has(lane)) return null;
  if (covered.size >= MAX_WARNED_LANES) return null;
  // Fit the full shot in the painted lane at the squad line, not just its aim point.
  const targetBounds = laneBounds(lane, WARNING_LANE_INSET + warnedShotRadius(kind));
  const targetX = clamp(options.targetX ?? targetBounds.center, targetBounds.min, targetBounds.max);
  const warning = pools.telegraphs.take({
    lane, x: laneCenter(lane), targetX, time, maxTime: time, kind, source, sourceId: source?.id ?? null,
    damage: options.damage ?? 1, speed: options.speed ?? .48,
    muzzleX: source && Number.isFinite(source.x) ? source.x : null,
    fired: false, dead: false, capacityDeferred: false,
  });
  run.telegraphs.push(warning);
  if (source?.audit) {
    source.audit.warnings += 1;
    source.audit.firstWarningAt ??= run.bossTime;
  }
  return warning;
}

function spawnBoss() {
  clearPlayerVolley();
  const archetype = bossArchetypeForWave(run.wave);
  releaseAll(run.enemies, pools.enemies);
  run.pendingDescendants.length = 0;
  releaseAll(run.bullets, pools.bullets);
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.telegraphs, pools.telegraphs);
  run.gates.length = 0;
  run.hazards.length = 0;
  run.events = [];
  run.delayedStrikes = [];
  run.bossTime = 0;
  const audit = { wave: run.wave, archetype: archetype.id, maxHp: config.bossHp,
    startedAt: simulationTime, duration: null, outcome: null, damageApplied: 0, hits: 0, firstHitAt: null,
    warnings: 0, shots: 0, firstWarningAt: null, firstShotAt: null,
    phases: [{ phase: 1, time: 0 }] };
  (run.bossHistory ||= []).push(audit);
  if (run.bossHistory.length > 24) run.bossHistory.shift();
  run.boss = {
    id: ++enemySerial, type: 'boss', name: archetype.name, archetype: archetype.id,
    dmgGate: (run.wave === 3 && archetype.openingGate ? archetype.openingGate : archetype.gate)(run.player),
    lane: 1, x: 0, y: -.12, previousX: 0, previousY: -.12,
    hp: config.bossHp, maxHp: config.bossHp,
    phase: 1, attackTimer: 1.05, attackSerial: 0, hitFlash: 0, shotFlash: 0, invulnTimer: 0,
    vx: 0, stridePhase: 0, lastPlant: 0,
    rewarded: false, audit,
  };
  setState(GAME_STATE.BOSS);
  run.combatBanner = { title: `WAVE ${format(run.wave)} BOSS`, detail: archetype.name, life: 2.4, maxLife: 2.4 };
  setText(dom.bossHint, '');
  updateHud(true);
  reframeBoss();
}

function bossOccluders() {
  return [dom.hud, dom.floatingStats, dom.bossHud, dom.frenzyBadge]
    .filter(element => element && !element.hidden && !element.classList.contains('hidden'))
    .filter(element => {
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden';
    })
    .map(element => element.getBoundingClientRect())
    .filter(rect => rect.width > 0 && rect.height > 0);
}

function reframeBoss() {
  const boss = run.boss;
  if (!boss) return null;
  const rig = bossRigDefinition(boss.archetype);
  const image = runtimeAssets[rig?.asset || 'boss'] || runtimeAssets.boss;
  const entry = visibleBossEntry(y => bossPose(boss, y), image ? image.width / image.height : .9,
    { width: W, height: H }, bossOccluders(), { minimum: Math.max(.16, boss.y) });
  // No HP, phase, attack timer, resistance or immunity change. Reset both
  // positions so a viewport correction cannot become a swept collision.
  boss.y = boss.previousY = entry.y;
  boss.entry = { y: entry.y, bodyClear: entry.clear, bounds: entry.bounds, viewport: { width: W, height: H } };
  return boss.entry;
}

const BOSS_ARCHETYPES = [
  { id: 'juggernaut', name: 'REDLINE JUGGERNAUT', hint: 'ARMORED HULL - PIERCE + CRIT PUNCH THROUGH',
    advice: 'Pierce and Critical cut resistance.', counters: ['piercing', 'criticalChance'],
    openingGate: p => Math.min(1, .42 + (p.pierce || 0) * .075 + (p.criticalChance || 0) * .95),
    gate: p => Math.min(1, .45 + (p.pierce || 0) * .12 + (p.criticalChance || 0) * 1.4) },
  { id: 'reaper', name: 'BRIDGE REAPER', hint: 'FAST HULL - RATE + VELOCITY KEEP UP',
    advice: 'Fire Rate and Velocity cut resistance.', counters: ['fireRate', 'projectileSpeed'],
    gate: p => Math.min(1, .38 + (p.fireRate || 0) / 45 + (p.bulletSpeed || 1) / 14) },
  { id: 'marshal', name: 'IRON MARSHAL', hint: 'MULTISHOT WEAKENS SHIELD - WATCH RETURN FIRE',
    advice: 'Use Multishot. Watch return fire.', counters: ['multishot'],
    gate: p => Math.min(1, .5 + (p.projectiles || 1) * .09) },
  { id: 'engine', name: 'SCARLET ENGINE', hint: 'INTACT PLATES WEAKEN THE SIEGE HULL',
    advice: 'Intact Plates cut hull resistance.', counters: ['armor'],
    gate: p => Math.min(1, .5 + (p.plates || 0) * .04) },
];

function bossIndexForWave(wave) {
  return Math.max(1, Math.round(wave / 3));
}

function bossArchetypeForWave(wave) {
  return BOSS_ARCHETYPES[(bossIndexForWave(wave) - 1) % BOSS_ARCHETYPES.length];
}

function bossNameForWave(wave) {
  return bossArchetypeForWave(wave).name;
}

function updateBossPhase() {
  if (!run.boss) return;
  const fraction = run.boss.hp / run.boss.maxHp;
  const phase = config.bossPhaseCount === 2 ? (fraction <= .48 ? 2 : 1) : (fraction <= .28 ? 3 : fraction <= .64 ? 2 : 1);
  if (phase > run.boss.phase) {
    run.boss.phase = phase;
    run.boss.audit?.phases.push({ phase, time: run.bossTime });
    // A phase change may accelerate a distant attack, but must not postpone
    // readiness already earned, including the visible-entry opening warning.
    run.boss.attackTimer = Math.min(run.boss.attackTimer, .85);
    addFloater(run.boss.x, Math.max(.05, run.boss.y - .4), `PHASE ${phase}`, '#ffb25f', 25);
    burst(run.boss.x, run.boss.y, '#ff704e', 24);
    addTrauma(.7);
    triggerHitStop(.08);
    audio.bossPhase();
  }
}

function spawnBossAttack() {
  const boss = run.boss;
  if (!boss) return;
  const patternCount = bossAttackPatternCount(boss.phase, run.bossTime);
  const pattern = boss.attackSerial % patternCount;
  boss.attackSerial += 1;
  if (startBossSpecial(boss)) return;
  if (pattern === 0) {
    const targetLane = nearestLane(run.player.x);
    addTelegraph(targetLane, boss.phase === 1 ? .95 : .72, 'boss-aimed', boss, { targetX:run.player.x, damage: boss.phase >= 3 ? 2 : 1, speed: .47 * config.pressure });
  } else if (pattern === 1) {
    const safeLane = (boss.attackSerial + run.wave) % 3;
    for (let lane = 0; lane < 3; lane += 1) if (lane !== safeLane) addTelegraph(lane, boss.phase === 1 ? .9 : .68, 'lane-gap', boss, { damage: boss.phase >= 3 ? 2 : 1, speed: .43 * config.pressure });
  } else if (pattern === 2) {
    const safeLane = (boss.attackSerial * 2 + run.wave) % 3;
    for (let lane = 0; lane < 3; lane += 1) if (lane !== safeLane) addTelegraph(lane, .78, 'suppression', boss, { damage: boss.phase >= 3 ? 2 : 1, speed: .56 });
  } else if (pattern === 3) {
    spawnFormation(boss.phase >= 3 ? 'protected-core' : 'split-lane', Math.min(24, 10 + run.wave));
  } else {
    const safeLane = (boss.attackSerial + run.wave * 2) % 3;
    for (let lane = 0; lane < 3; lane += 1) if (lane !== safeLane) addTelegraph(lane, .64 + lane * .1, 'cascade', boss, { damage: 1, speed: .6 });
  }
  boss.attackWind = .3;
}

// The attack only this boss has. Its strikes are timed so that one lane is
// always open, and its weak spot opens once the last one is on its way.
function startBossSpecial(boss) {
  const serial = boss.attackSerial - 1, move = BOSS_MOVES[boss.archetype];
  if (!move || !isSpecialTurn(serial)) return false;
  const strikes = specialStrikes(boss.archetype, { lane: nearestLane(run.player.x), serial, phase: boss.phase });
  boss.special = { strikes: strikes.map(strike => ({ ...strike, at: run.bossTime + strike.wait })), opensAt: run.bossTime + opensAfter(strikes), serial };
  if (boss.archetype === 'reaper') boss.holdX = clamp(laneCenter(strikes[0].lane), -.42, .42);
  boss.attackHold = Math.max(0, opensAfter(strikes) - 1);
  boss.attackWind = .3;
  addFloater(boss.x, Math.max(.05, boss.y - .46), move.name, '#ff9d7a', 24, 1.5);
  audio.bossPhase();
  return true;
}

function updateBossSpecial(boss, dt) {
  const special = boss.special;
  if (special) {
    for (const strike of special.strikes) {
      if (strike.sent || run.bossTime < strike.at) continue;
      // Refused while two lanes are already marked: wait for one to clear.
      if (addTelegraph(strike.lane, strike.warn, 'special', boss, { damage: strike.damage, speed: .55 * config.pressure }) || run.bossTime > strike.at + 2) strike.sent = true;
    }
    if (run.bossTime >= special.opensAt && special.strikes.every(strike => strike.sent)) {
      boss.special = null;
      boss.weak = createWeakSpot(boss.archetype, special.serial);
      if (boss.archetype === 'marshal') { addTrauma(.35); burst(boss.x, boss.y, '#c9b8a4', 14); }
      addFloater(boss.x, Math.max(.05, boss.y - .46), BOSS_MOVES[boss.archetype].tell, '#8ff4ff', 23, 1.4);
      audio.gateGood();
    }
  }
  const weak = boss.weak;
  if (!weak) return;
  weak.flash = Math.max(0, weak.flash - dt);
  weak.life -= dt;
  if (weak.life <= 0) { boss.weak = null; boss.holdX = undefined; }
}

function staggerBoss(boss) {
  boss.attackTimer += STAGGER_SECONDS;
  boss.staggered = .7;
  countFeat('stagger');
  addFloater(boss.x, Math.max(.05, boss.y - .4), 'STAGGERED', '#fff3a6', 34, 1.3);
  const bounty = awardPoints(Math.round(config.bossReward * STAGGER_BOUNTY));
  addFloater(boss.x, Math.max(.1, boss.y - .33), `+${formatCompact(bounty)} SUPPLY`, '#8be28b', 20, 1.3);
  burst(boss.x, boss.y - .04, '#8ff4ff', 26);
  addTrauma(.5);
  triggerHitStop(.09);
  buzz([24, 30, 24]);
  audio.bossPhase();
}

// Where on the road a soldier lines up with the open spot.
function weakSpotX(boss, x = boss.x) {
  return x + boss.weak.spot.x * bossPose(boss).height / Math.max(1, roadHalfWidth(boss.y));
}

function finishBoss() {
  const boss = run.boss;
  if (!boss || boss.rewarded) return;
  boss.rewarded = true;
  if (boss.audit) { boss.audit.duration = run.bossTime; boss.audit.outcome = 'defeated'; }
  clearPlayerVolley();
  awardEcoInterest();
  awardPoints(config.bossReward);
  run.bossesDefeated += 1;
  if (!run.waveLosses) countFeat('flawless');
  // The boss kill is the run's biggest payoff: let it READ. Layered bursts +
  // banner + shake hold on the field for a beat before the armory opens
  // (before, the panel covered the explosion in the same frame).
  burst(boss.x, boss.y, '#ffc54a', 48);
  burst(boss.x - .09, boss.y - .03, '#ff8a3c', 30);
  burst(boss.x + .09, boss.y - .05, '#fff07a', 30);
  run.bossDefeatFx = { ...boss, life: 1.25, maxLife: 1.25 };
  run.combatBanner = { title: 'BOSS DOWN', detail: 'FREE UPGRADE EARNED', life: 1.45, maxLife: 1.45 };
  addTrauma(.85);
  audio.explosion();
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.telegraphs, pools.telegraphs);
  releaseAll(run.enemies, pools.enemies);
  run.pendingDescendants.length = 0;
  releaseAll(run.bullets, pools.bullets);
  run.gates.length = 0;
  run.hazards.length = 0;
  run.boss = null;
  run.pendingBossReward = 1.5;
  dom.bossHud.classList.add('hidden'); // bar hides at the kill; the beat plays clear of it
  updateHud(true);
}

function openBossRewards() {
  armoryMode = 'reward';
  armoryRewardPicked = false;
  run.armoryPicks = 0;
  setState(stateAfterBossDefeat());
  run.rewardChoices = pickBossRewards(rng, run);
  if (!run.rewardChoices.length) armoryMode = 'shop';
  showBossRewards(true);
  updateHud(true);
  saveRunCheckpoint('armory');
}

// Eco line payout: banked points earn supply when a wave is truly cleared
// (field empty - never off-screen cleanup) or a boss goes down. Visible as a
// floater so the income is felt, not hidden in the total.
function awardEcoInterest() {
  const tier = upgradeTier(run, 'logistics');
  if (tier <= 0) return;
  run.points = addSafeCounter(run.points);
  run.ecoUnspent = Math.min(run.points, addSafeCounter(run.ecoUnspent));
  const interest = Math.min(Number.MAX_SAFE_INTEGER - run.points, Math.floor(run.points * ECO_INTEREST_PER_TIER * tier));
  if (interest <= 0) return;
  awardPoints(interest);
  run.ecoUnspent = Math.min(run.points, addSafeCounter(run.ecoUnspent, interest));
  run.debugEco = addSafeCounter(run.debugEco, interest);
  addFloater(0, .52, `+${formatCompact(interest)} SUPPLY`, '#8be28b', 17, 1.1);
}

let armoryMode = 'shop';
let armoryRewardPicked = false;

// A cleared wave used to cut straight to a full panel in the same frame.
function celebrateWaveClear() {
  run.clearBeat = WAVE_CLEAR_SECONDS;
  run.gates.length = 0;
  run.delayedStrikes = [];
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.telegraphs, pools.telegraphs);
  const flawless = !run.waveLosses;
  if (flawless) countFeat('flawless');
  sendBorrowedHome();
  const bonus = flawless ? run.wave * 150 : 0;
  if (bonus) run.score = addSafeCounter(run.score, bonus);
  run.combatBanner = { title: `WAVE ${format(run.wave)} CLEARED`, detail: flawless ? `FLAWLESS · +${format(bonus)} SCORE` : 'ARMORY OPENING', life: WAVE_CLEAR_SECONDS + .1, maxLife: WAVE_CLEAR_SECONDS + .1, celebrate: true };
  audio.waveClear(flawless);
}

function openArmory() {
  clearPlayerVolley();
  armoryMode = 'shop';
  armoryRewardPicked = false;
  run.armoryPicks = 0;
  run.rewardChoices = null;
  setState(GAME_STATE.BOSS_REWARD);
  showBossRewards(true);
  saveRunCheckpoint('armory');
}

let upgradeInfoReturnFocus = null;
function isUpgradeInfoOpen() { return !dom.upgradeInfo.classList.contains('hidden'); }
function setUpgradeInfoBackgroundInert(inert) { for (const child of dom.upgradeInfo.parentElement.children) if (child !== dom.upgradeInfo) child.inert = inert; }
function closeUpgradeInfo() {
  if (!dom.upgradeInfo || dom.upgradeInfo.classList.contains('hidden')) return;
  dom.upgradeInfo.classList.add('hidden');
  setUpgradeInfoBackgroundInert(false);
  if (upgradeInfoReturnFocus && document.contains(upgradeInfoReturnFocus)) upgradeInfoReturnFocus.focus({ preventScroll: true });
  upgradeInfoReturnFocus = null;
}
function openUpgradeInfo(upgradeId, tierText, anchor) {
  const item = SHOP_BY_ID[upgradeId];
  if (!item) return;
  upgradeInfoReturnFocus = anchor || null;
  setText(dom.upgradeInfoTitle, item.title);
  setText(dom.upgradeInfoTier, tierText || '');
  setText(dom.upgradeInfoBody, item.info || item.synergy || item.short);
  dom.upgradeInfo.classList.remove('hidden');
  dom.upgradeInfoBody.scrollTop = 0;
  setUpgradeInfoBackgroundInert(true);
  dom.upgradeInfoClose.focus({ preventScroll: true });
  audio.uiClick();
}
function attachInfoControl(cell, upgradeId, tierText) {
  const info = document.createElement('button');
  info.type = 'button';
  info.className = 'info-btn';
  info.textContent = '?';
  info.setAttribute('aria-label', `About ${SHOP_BY_ID[upgradeId]?.title || 'this upgrade'}`);
  info.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    if (dom.upgradeInfo.classList.contains('hidden') || upgradeInfoReturnFocus !== info) openUpgradeInfo(upgradeId, tierText, info);
    else closeUpgradeInfo();
  });
  cell.append(info);
}

dom.upgradeInfoClose.addEventListener('click', () => closeUpgradeInfo());
dom.upgradeInfo.addEventListener('pointerdown', event => { if (event.target === dom.upgradeInfo) closeUpgradeInfo(); });

function appendArmoryCard(item, rank, detail, select, disabled = false, status = '', tag = '') {
  const cell = document.createElement('div');
  cell.className = 'reward-cell';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `reward-card tone-${item.tone}`;
  button.dataset.upgrade = item.id;
  button.disabled = disabled;
  const image = document.createElement('img');
  image.src = item.asset; image.alt = '';
  const copy = document.createElement('span'); copy.className = 'reward-copy';
  const title = document.createElement('b'); title.textContent = item.title;
  const description = document.createElement('span');
  description.className = 'description'; description.textContent = status || item.short;
  copy.append(title, description);
  if (tag) {
    const badge = document.createElement('span');
    badge.className = 'reward-tag'; badge.textContent = tag;
    copy.append(badge);
  }
  // Desktop shortcut: the digit on the card picks it.
  const position = dom.rewardCards.children.length + 1;
  if (position <= 9) { button.dataset.key = String(position); button.setAttribute('aria-keyshortcuts', String(position)); }
  const meta = document.createElement('span'); meta.className = 'reward-meta';
  const tier = document.createElement('span'); tier.className = 'tier'; tier.textContent = rank;
  const price = document.createElement('span'); price.className = 'synergy'; price.textContent = detail;
  meta.append(price, tier);
  button.append(image, copy, meta);
  button.onclick = () => select(item.id);
  cell.append(button);
  attachInfoControl(cell, item.id, rank);
  dom.rewardCards.append(cell);
}

// Which cards cut the next boss's resistance. The advice line named them; now
// the cards themselves do, from the Armory visit in which it still matters.
function bossCounterTag(id) {
  const next = Math.ceil((run.wave + (state === GAME_STATE.PAUSED_SHOP ? 0 : 1)) / 3) * 3;
  return bossArchetypeForWave(next).counters.includes(id) ? 'BEATS NEXT BOSS' : '';
}

function showBossRewards(resetScroll = false) {
  const focusedUpgrade = dom.rewardCards.contains(document.activeElement) ? document.activeElement.dataset.upgrade : null;
  const picksLocked = state === GAME_STATE.PAUSED_SHOP && run.armoryPicks === undefined;
  const shopOpen = armoryMode !== 'reward';
  const picksLeft = picksLocked ? 0 : Math.max(0, MAX_PICKS_PER_VISIT - (run.armoryPicks || 0));
  setText(dom.rewardWave, run.wave);
  setText(dom.rewardKind, state === GAME_STATE.PAUSED_SHOP ? 'PAUSED' : armoryMode === 'reward' ? 'BOSS DOWN' : 'WAVE CLEARED');
  setText(dom.rewardSub, !shopOpen ? 'Pick a free upgrade.' : picksLocked
    ? 'Clear a wave to earn two picks.'
    : `${picksLeft} ${picksLeft === 1 ? 'pick' : 'picks'} left · ${buildLines(run).length}/${MAX_BUILD_LINES} lines · ${buildItemCount(run)}/${itemCapFor(run)} items`);
  const unlock = shopOpen ? nextArmoryUnlock(run) : null;
  dom.rewardUnlock.hidden = !unlock;
  const mission = state === GAME_STATE.BOSS_REWARD ? nearestMission() : null;
  dom.rewardMission.hidden = !mission;
  if (mission) setText(dom.rewardMission, `Mission: ${mission.text}. ${format(mission.have)} so far.`);
  if (unlock) setText(dom.rewardUnlock, `Clear Wave ${unlock.wave} for ${unlock.items.map(item => item.title).join(', ')}.`);
  const nextBoss = shopOpen && (run.wave + 1) % 3 === 0 ? bossArchetypeForWave(run.wave + 1) : null;
  const nextFront = shopOpen && state === GAME_STATE.BOSS_REWARD ? waveFront(run.seed, run.wave + 1) : null;
  dom.upcomingBoss.hidden = !nextBoss && !nextFront;
  if (nextFront) {
    setText(dom.upcomingBossName, `NEXT WAVE: ${nextFront.name}`);
    setText(dom.upcomingBossAdvice, nextFront.advice);
  }
  if (nextBoss) {
    setText(dom.upcomingBossName, `NEXT: ${nextBoss.name}`);
    setText(dom.upcomingBossAdvice, nextBoss.advice);
  }
  dom.rewardBalance.hidden = !shopOpen;
  if (shopOpen) setText(dom.rewardBalanceValue, format(run.points));
  dom.rewardCards.replaceChildren();
  dom.rewardCards.classList.toggle('free-picks', !shopOpen);
  if (resetScroll) dom.rewardCards.scrollTop = 0;
  if (armoryMode === 'reward' && Array.isArray(run.rewardChoices) && run.rewardChoices.length) {
    for (const item of run.rewardChoices) {
      const rank = UNCAPPED_UPGRADES.includes(item.id) ? `Tier ${item.tier}` : `Tier ${item.tier}/${item.maxTier}`;
      appendArmoryCard(item, rank, 'FREE', chooseFreeReward, false, '', bossCounterTag(item.id));
    }
    const continueButton = document.createElement('button');
    continueButton.type = 'button'; continueButton.className = 'primary armory-continue';
    continueButton.textContent = 'CHOOSE A FREE UPGRADE';
    continueButton.disabled = true;
    dom.rewardFooter.replaceChildren(continueButton);
    return;
  }
  for (const item of armoryOptions(run)) {
    const tier = upgradeTier(run, item.id);
    const cost = shopPrice(item.id, run.purchaseCounts[item.id] || 0);
    const capped = isUpgradeCapped(run, item.id);
    const lineLocked = isLineLocked(run, item.id);
    const itemCapped = isItemCapped(run, item.id);
    const supplyBreak = itemCapped && (run.ecoUnspent || 0) >= cost;
    const visitCapped = picksLocked || (run.armoryPicks || 0) >= MAX_PICKS_PER_VISIT;
    const disabled = capped || lineLocked || (itemCapped && !supplyBreak) || visitCapped || run.points < cost;
    const rank = capped ? 'Maximum' : (UNCAPPED_UPGRADES.includes(item.id) ? `Tier ${tier}` : `Tier ${tier}/${item.maxTier}`);
    const exclusive = lineLocked && exclusiveLockFor(run, item.id);
    let status = '';
    if (picksLocked) status = 'Clear a wave';
    else if (capped) status = item.id === 'veteranTraining' ? 'Needs eligible recruits' : item.id === 'extraLife' ? 'Run limit reached' : 'Fully upgraded';
    else if (exclusive) status = `${SHOP_BY_ID[exclusive].title} already owned`;
    else if (lineLocked) status = 'Build lines full';
    else if (itemCapped && !supplyBreak) status = 'Item limit reached';
    else if (visitCapped) status = 'Picks used';
    else if (run.points < cost) status = `Need ${formatCompact(cost - run.points)} more`;
    else if (supplyBreak) status = 'Supply breaks item cap';
    appendArmoryCard(item, rank, `${formatCompact(cost)} pts`, chooseBossReward, disabled, status,
      capped || lineLocked ? '' : (nextFront?.counters.includes(item.id) ? 'GOOD NEXT WAVE' : '') || bossCounterTag(item.id) || (state === GAME_STATE.BOSS_REWARD && isNewThisVisit(run, item.id) ? 'NEW' : ''));
  }
  const continueButton = document.createElement('button');
  continueButton.type = 'button'; continueButton.className = 'primary armory-continue';
  if (state === GAME_STATE.PAUSED_SHOP) {
    continueButton.textContent = 'BACK TO PAUSE';
    continueButton.onclick = closePauseShop;
  } else {
    continueButton.textContent = run.wave % 3 === 0 ? 'START NEXT CHAPTER' : 'START NEXT WAVE';
    continueButton.onclick = continueFromArmory;
  }
  dom.rewardFooter.replaceChildren(continueButton);
  if (focusedUpgrade) {
    const nextFocus = [...dom.rewardCards.querySelectorAll('[data-upgrade]')].find(button => button.dataset.upgrade === focusedUpgrade && !button.disabled)
      || dom.rewardCards.querySelector('.reward-card:not([disabled])') || continueButton;
    nextFocus.focus();
  }
}

function chooseBossReward(id) {
  if (state !== GAME_STATE.BOSS_REWARD && state !== GAME_STATE.PAUSED_SHOP) return false;
  if (isUpgradeInfoOpen() || (state === GAME_STATE.PAUSED_SHOP && run.armoryPicks === undefined)) return false;
  const result = purchaseUpgrade(run, id);
  if (!result.ok) return false;
  run = result.session;
  syncQueuedRoster();
  audio.purchase(); updateHud(true); showBossRewards();
  confirmPurchase(id);
  if (state === GAME_STATE.BOSS_REWARD) saveRunCheckpoint('armory');
  return true;
}

// The card you bought answers, so a tap never leaves you wondering.
function confirmPurchase(id) {
  const card = [...dom.rewardCards.querySelectorAll('[data-upgrade]')].find(button => button.dataset.upgrade === id);
  if (REDUCED_MOTION) return;
  card?.animate?.([{ boxShadow: '0 0 0 3px #ffe06b', filter: 'brightness(1.5)', transform: 'scale(1.03)' }, { boxShadow: '0 0 0 3px rgba(255,224,107,0)', filter: 'brightness(1)', transform: 'none' }], { duration: 420, easing: 'ease-out' });
  dom.rewardBalance.animate?.([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
}

function chooseFreeReward(id) {
  if (state !== GAME_STATE.BOSS_REWARD || armoryMode !== 'reward' || armoryRewardPicked) return false;
  if (isUpgradeInfoOpen()) return false;
  const choice = (run.rewardChoices || []).find(item => item.id === id);
  if (!choice) return false;
  armoryRewardPicked = true;
  run = applyBossReward(run, id);
  syncQueuedRoster();
  run.rewardChoices = null;
  armoryMode = 'shop';
  audio.purchase(); updateHud(true); showBossRewards(true);
  saveRunCheckpoint('armory');
  return true;
}

function continueFromArmory() {
  if (state !== GAME_STATE.BOSS_REWARD || armoryMode === 'reward') return false;
  if (isUpgradeInfoOpen()) return false;
  run.wave += 1; startWave(); return true;
}

function admitDescendant(options) {
  const child = spawnEnemy('grunt', options);
  if (child && options.splitSource === 'transport') run.debugSpills = (run.debugSpills || 0) + 1;
  return child;
}

function spawnDescendants(enemy, offsets) {
  const rowGap = enemy.type === 'transport' ? .012 : 0;
  // Keep the front row behind the breach line long enough to engage it.
  const originY = Math.min(enemy.y, ENEMY_BREACH_Y - .06 - rowGap);
  for (let index = 0; index < offsets.length; index += 1) {
    const offset = offsets[index];
    const options = {
      lane: enemy.lane,
      x: clamp(enemy.x + offset, -LANE_LIMIT, LANE_LIMIT),
      y: originY + (index % 2) * rowGap,
      marchPhase: rng() * 1000,
      splitParentId: enemy.id,
      splitSide: Math.sign(offset),
      splitSource: enemy.type,
      splitOuter: enemy.type === 'transport' && Math.abs(offset) > .04,
    };
    // Preserve birth order. A nonempty queue implies the physical pool is
    // full. Only existing parents can then add work, at most four per parent.
    if (run.pendingDescendants.length || !admitDescendant(options)) run.pendingDescendants.push(options);
  }
}

function deliverPendingDescendants() {
  const pending = run.pendingDescendants;
  const count = Math.min(pending.length, MAX_ACTIVE_ENEMIES - run.enemies.length);
  for (let index = 0; index < count; index += 1) admitDescendant(pending[index]);
  if (count > 0) pending.splice(0, count);
}

function defeatEnemy(enemy, impactX, impactY) {
  if (enemy.dead) return;
  enemy.dead = true;
  enemy.instantSplitDeath = enemy.splitParentId != null && enemy.visibleDrawFrames === 0;
  if (enemy.instantSplitDeath) {
    enemy.deathFrame = enemyMarchFrame(enemy);
    enemy.deathContactX = impactX;
    enemy.deathContactY = impactY;
  }
  if (enemy.type === 'swarmer' && !enemy.noSplit) spawnDescendants(enemy, [-.05, .05]);
  if (enemy.type === 'transport') {
    spawnDescendants(enemy, [-.055, -.018, .018, .055]);
    burst(enemy.x, enemy.y, '#ffa23c', 14);
  }
  // Sapper detonation: shot down, it explodes into the surrounding ranks
  // (chains included). A sapper that breaches rams the line instead. The
  // same exposure rule as bullets keeps the blast from hitting hidden bodies.
  if (enemy.type === 'sapper') {
    const blastDamage = sapperBlastDamage(enemy);
    const chained = [];
    for (const other of run.enemies) {
      if (other.dead || other.charmed || other === enemy || other.damageEligible === false || other.y < engageWorldY) continue;
      if (Math.abs(other.x - enemy.x) <= SAPPER_BLAST.radiusX && Math.abs(other.y - enemy.y) <= SAPPER_BLAST.radiusY) {
        other.hp -= blastDamage;
        other.hitFlash = .08;
        if (other.hp <= 0) chained.push(other);
      }
    }
    explosionBurst(enemy.x, enemy.y);
    addTrauma(.18);
    audio.explosion();
    for (const victim of chained) defeatEnemy(victim);
  }
  enemy.deathLife = enemy.type === 'grunt' || enemy.type === 'gunner' ? .24 : .36;
  const heavyKill = enemy.type === 'heavy' || enemy.type === 'demolition' || enemy.type === 'shield' || enemy.type === 'transport' || enemy.type === 'sapper';
  {
    burst(enemy.x, enemy.y, enemy.type === 'shield' ? '#8fd8ff' : enemy.type === 'heavy' || enemy.type === 'demolition' ? '#ffb02f' : enemy.type === 'sprinter' ? '#9fffc8' : enemy.type === 'reflector' || enemy.type === 'gunner' ? '#ffd56a' : enemy.type === 'swarmer' ? '#e59bff' : '#ff8a5c', enemy.type === 'heavy' || enemy.type === 'demolition' ? 12 : 7);
    debrisBurst(enemy.x, enemy.y, enemy.type === 'shield' ? '#8fd8ff' : enemy.type === 'heavy' || enemy.type === 'demolition' ? '#ffb02f' : enemy.type === 'sprinter' ? '#9fffc8' : enemy.type === 'reflector' || enemy.type === 'gunner' ? '#ffd56a' : enemy.type === 'swarmer' ? '#e59bff' : '#ff8a5c', heavyKill);
    addScorch(enemy.x, enemy.y, heavyKill, enemy.deathLife);
  }
  if ((enemy.type === 'heavy' || enemy.type === 'demolition')) {
    addTrauma(.12);
    audio.explosion();
  } else {
    audio.kill(run.combo);
  }
  run.kills += 1;
  if (enemy.elite) {
    const bonus = enemy.eliteReward || 250;
    awardPoints(bonus);
    run.score = addSafeCounter(run.score, bonus * .5);
    run.frenzy += 4;
    addFloater(enemy.x, enemy.y - .05, `ELITE DOWN +${format(bonus)}`, '#ffd56a', 23, 1.7);
    addTrauma(.5);
    triggerHitStop(.1);
    audio.bossPhase();
    {
      burst(enemy.x, enemy.y, '#ffc54a', 30);
      burst(enemy.x + .06, enemy.y - .02, '#ff8a3c', 18);
    }
  }
  recordEnemyDeath(run, enemy, simulationTime);
  run.combo = run.comboTimer > 0 ? run.combo + 1 : 1;
  run.comboTimer = COMBO_SECONDS;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  const comboMultiplier = streakMultiplier(run.combo);
  const claim = claimKillReward(enemy, run.kills, config.density);
  enemy.rewarded = claim.enemy.rewarded;
  if (!claim.reward) return;
  // v2 economy fix: combo multiplies SCORE only. Spendable points pay the
  // density-normalized base so armory prices stay meaningful (before this,
  // kills paid base*(combo+1) to BOTH pools, inflating income ~2-6x past the
  // calibrated model and making every armory card affordable from wave ~4).
  awardPoints(claim.reward.points);
  if (comboMultiplier > 1) run.score = addSafeCounter(run.score, claim.reward.points * (comboMultiplier - 1));
  const milestone = streakMilestone(run.combo);
  if (milestone) {
    // Centre stage, above the squad: at the kill itself the text was too small
    // and too far up the road to read.
    // Under the FRENZY! title it would only be a smear, so it steps aside there.
    if (!(run.frenzyTimer > 0 && run.frenzyAge < 1)) addFloater(0, .47, `${milestone.name} ×${milestone.multiplier}`, milestone.level >= 4 ? '#ffb23e' : '#fff07a', 40 + Math.min(16, milestone.level * 2), 1.1);
    addTrauma(.07 + milestone.level * .02);
    audio.streak(milestone.multiplier);
  }
  // Frenzy never charges itself: the meter waits until the current one ends.
  if (run.frenzyTimer <= 0) run.frenzy += claim.reward.frenzy;
  if (claim.reward.points) addCombatFloater('points', enemy.x, enemy.y, claim.reward.points);
  if (run.frenzy >= frenzyChargeTarget(run.wave)) {
    run.frenzy = 0;
    run.frenzyTimer = run.player.frenzyDuration;
    countFeat('frenzy');
    run.frenzyAge = 0;
    run.frenzyFade = 0;
    for (const floater of run.floaters) if (floater.x === 0 && floater.y < .5 && floater.size >= 40) floater.life = 0;
    addTrauma(.45);
    triggerHitStop(.07);
    buzz([18, 40, 30]);
    audio.frenzy();
  }
}

function addSquadImpact(x, y, result) {
  const kind = result.lost ? 'loss' : result.protected ? 'protected' : result.absorbed ? 'plates' : null;
  if (!kind) return;
  const impacts = run.squadImpacts ||= [];
  if (impacts.length >= 8) {
    const index = impacts.findIndex(impact => impact.kind !== 'loss');
    if (index < 0 && kind !== 'loss') return;
    impacts.splice(Math.max(0, index), 1);
  }
  const impact = { x, y, kind, at: simulationTime };
  if (kind === 'loss') {
    // The projectile stopped at the interception line. Add a second, small
    // reaction on the closest affected body, even above the visual squad cap.
    const hit = projectToScreen(x, y, projectionScratchB);
    const formation = squadFormationGeometry();
    let closest = Infinity;
    for (const slot of formation.slots) {
      if (slot.veteran && run.player.veterans === result.player.veterans && run.player.troops > run.player.veterans) continue;
      const bodyX = run.player.x + formation.offsets[slot.index];
      const foot = projectToScreen(bodyX, slot.y, projectionScratchA);
      const height = soldierHeightAt(slot.y) * (slot.veteran ? VETERAN_SCALE : 1);
      const distance = (foot.x - hit.x) ** 2 + (foot.y - height * .44 - hit.y) ** 2;
      if (distance >= closest) continue;
      closest = distance;
      impact.bodyX = bodyX;
      impact.bodyY = slot.y;
      impact.bodyLift = height * .44 / foot.scale;
    }
  }
  impacts.push(impact);
}

function damageSquad(amount, x, y = SQUAD_INTERCEPT_Y, projectile = false) {
  const result = applyTroopDamage(run.player, amount);
  if (projectile) {
    addSquadImpact(x, y, result);
    if (!result.lost && (result.protected || result.absorbed)) audio.squadBlock(result.protected);
  }
  if (result.lost) dropSoldiers(result.lost, x);
  run.player = result.player;
  syncQueuedRoster();
  if (result.protected) {
    addCombatFloater('protected', x, y - .06);
    return false;
  }
  if (result.absorbed) addCombatFloater('plates', x, y - .035, result.absorbed);
  if (result.lost) {
    run.waveLosses = (run.waveLosses || 0) + result.lost;
    const causes = run.lossesBy ||= {}, cause = run.blow || 'breach';
    causes[cause] = (causes[cause] || 0) + result.lost;
    addCombatFloater('loss', x, y - .025, result.lost);
    addTrauma(.55);
    triggerHitStop(.08);
    buzz(result.lost > 3 ? 34 : 16);
    audio.damage();
  }
  burst(x, y, result.lost ? '#ff5757' : '#71d9ff', result.lost ? 9 : 5);
  const next = stateAfterTroopDamage(run.player, state, run.lives);
  if (next === GAME_STATE.RECOVERY) {
    triggerRevival();
    return true;
  }
  if (next === GAME_STATE.GAME_OVER) {
    gameOver();
    return true;
  }
  return false;
}

// A short tap in the hand for the few moments that matter, on phones that can.
// It follows the effects switch, and a run of losses never becomes a constant hum.
let buzzedAt = -1e9;
function buzz(pattern) {
  if (!TOUCH_SCREEN || REDUCED_MOTION || audio.isEffectsMuted() || !globalThis.navigator?.vibrate) return;
  const now = performance.now();
  if (now - buzzedAt < 260) return;
  buzzedAt = now;
  try { navigator.vibrate(pattern); } catch { /* some browsers refuse before the first tap */ }
}

// The soldiers nearest the blow go down where they stood. The head count is
// already right; this only shows who left.
function dropSoldiers(lost, x) {
  const formation = squadFormationGeometry(), fallen = run.fallen ||= [];
  const height = soldierHeightAt(1), pick = createSquadRoleSelector(run);
  const reach = slot => Math.abs(run.player.x + (formation.offsets[slot.index] || 0) - x) + (slot.y - formation.slots[0].y) * 1.5;
  // A big squad shows fewer bodies than it has, so a small loss drops one.
  const bodies = Math.min(6, Math.max(1, Math.round(lost * formation.slots.length / Math.max(1, run.player.troops))));
  for (const slot of formation.slots.slice().sort((a, b) => reach(a) - reach(b)).slice(0, bodies)) {
    if (fallen.length >= FALLEN_CAP) fallen.shift();
    const bodyX = run.player.x + (formation.offsets[slot.index] || 0);
    fallen.push({ x: bodyX, y: slot.y, height, role: pick(slot.index), side: bodyX < x ? -1 : 1, age: 0 });
  }
}

function drawFallen() {
  const step = clamp(ambientTime - fallenClock, 0, .1);
  fallenClock = ambientTime;
  if (!run.fallen?.length) return;
  // The last stand plays out behind the results, so bodies fall on the page's
  // own clock. A pause holds them where they are.
  if (ACTIVE_STATES.includes(state) || state === GAME_STATE.GAME_OVER) {
    for (const body of run.fallen) { body.age += step; if (state !== GAME_STATE.GAME_OVER) body.y += step * .13; }
    compactPlain(run.fallen, body => body.age < FALL_SECONDS && body.y < 1.12);
  }
  ctx.save();
  for (const body of run.fallen) {
    const screen = projectToScreen(body.x, body.y, projectionScratchA);
    const height = projectedPixels(sceneProjection, body.y, body.height);
    const name = body.role === 'rifleman' ? 'playerRun1' : `playerRun${body.role[0].toUpperCase()}${body.role.slice(1)}1`;
    const key = runtimeAssets[name] ? name : 'playerRun1';
    const image = height < 42 ? litMicroLodAssets[key] : height < 95 ? litLodAssets[key] : litAssets[key];
    if (!image || !screen.visible) continue;
    const pose = fallPose(body.age, body.side, REDUCED_MOTION, fallScratch);
    ctx.globalAlpha = pose.alpha;
    ctx.setTransform(DPR, 0, 0, DPR, screen.x * DPR, screen.y * DPR);
    ctx.rotate(pose.rotation); ctx.scale(1, pose.squash);
    drawSprite(image, 0, 0, height);
  }
  ctx.restore();
}

function triggerRevival() {
  clearPlayerVolley();
  recoveryReturnState = run.boss ? GAME_STATE.BOSS : GAME_STATE.PLAYING;
  const result = reviveSession(run);
  if (!result.revived) {
    gameOver();
    return;
  }
  run = result.session;
  run.player.borrowed = 0;
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.telegraphs, pools.telegraphs);
  run.hazards.length = 0;
  for (const enemy of run.enemies) if (!enemy.dead && !enemy.charmed && enemy.y > .52) enemy.dead = true;
  compactEntities(run.enemies, pools.enemies, enemy => !enemy.dead || enemy.deathLife > 0);
  compactPlain(run.pendingDescendants, options => options.y <= .52);
  deliverPendingDescendants();
  setState(GAME_STATE.RECOVERY);
  setText(dom.recoveryCount, '3');
  setText(dom.recoveryReserves, run.lives > 0 ? `${run.lives} RESERVE${run.lives === 1 ? '' : 'S'} LEFT` : 'LAST RESERVE');
  dom.recoveryReserves.classList.toggle('last', run.lives <= 0);
  updateHud(true);
}

// Name the nearest goal on the screen where the next run gets decided.
function renderRunHooks(best) {
  if (!dom.runHooks) return;
  const tracks = META_TRACKS.filter(track => metaTier(profile, track.id) < track.maxTier)
    .map(track => ({ title: track.title, cost: metaCost(track.id, metaTier(profile, track.id)) }));
  const hooks = runOverHooks({ wave: run.wave, score: run.score, ...best, salvage: profile.salvage, tracks, format });
  dom.runHooks.replaceChildren(...hooks.map(text => { const item = document.createElement('li'); item.textContent = text; return item; }));
  dom.runHooks.hidden = !hooks.length;
}

function gameOver() {
  if (state === GAME_STATE.GAME_OVER) return;
  // The run is over: nothing is left to resume.
  if (!saveIsolated()) clearRunCheckpoint();
  if (run.boss?.audit) { run.boss.audit.duration = run.bossTime; run.boss.audit.outcome = 'squad-defeated'; }
  clearPlayerVolley();
  run.player.troops = 0;
  run.pendingDescendants.length = 0;
  releaseAll(run.bullets, pools.bullets);
  releaseAll(run.enemyBullets, pools.enemyBullets);
  releaseAll(run.telegraphs, pools.telegraphs);
  setCounterText(dom.finalScore, run.score);
  setCounterText(dom.finalWave, run.wave);
  setCounterText(dom.finalKills, run.kills);
  setText(dom.finalDifficulty, run.daily ? 'Daily' : DIFFICULTIES[run.difficulty].label);
  setCounterText(dom.finalBestCombo, Math.max(1, run.bestCombo), 'BEST COMBO ×');
  const runEnd = recordRunEnd(latestProfile(), { score: run.score, wave: run.wave, bossesDefeated: run.bossesDefeated, missions: missionPay(run), pay: DIFFICULTIES[run.difficulty].salvage }, Date.now());
  if (!saveIsolated()) {
    profile = runEnd.profile;
    saveProfile(profile);
  }
  setCounterText(dom.finalScore, run.score);
  const salvageLine = document.querySelector('#finalSalvage');
  if (salvageLine) {
    if (runEnd.credited > 0) setCounterText(salvageLine, runEnd.credited, '+', ' SALVAGE');
    else {
      setText(salvageLine, 'SALVAGE BANK FULL');
      salvageLine.title = `${format(profile.salvage)} SALVAGE`;
      salvageLine.setAttribute('aria-label', `Salvage bank full: ${format(profile.salvage)}`);
    }
    salvageLine.hidden = false;
  }
  renderMetaPanel();
  const bestBefore = { bestWave: records.bestWave, bestScore: records.bestScore };
  const recordsHit = saveIsolated() ? {} : commitRunRecords();
  fillMissions(dom.finalMissions);
  let dailyHit = false;
  if (run.daily && !saveIsolated()) ({ daily, best: dailyHit } = recordDaily(daily, { date: run.daily, score: run.score, wave: run.wave }));
  setText(dom.retryBtn, run.daily ? 'PLAY DAILY AGAIN' : 'REDEPLOY');
  setText(dom.shareBtn, 'SHARE SCORE');
  renderRunHooks(bestBefore);
  setText(dom.endMessage, runLesson(run.lossesBy) || 'The bridge keeps going. This squad doesn’t.');
  const callout = recordsHit.score ? 'NEW HIGH SCORE' : recordsHit.wave ? 'NEW BEST WAVE' : recordsHit.combo ? 'NEW BEST COMBO' : dailyHit ? 'YOUR BEST TODAY' : '';
  setText(dom.recordCallout, callout);
  dom.recordCallout.hidden = !callout;
  // The light goes out with the squad instead of hanging over the results.
  run.frenzyTimer = run.frenzyFade = 0;
  setState(GAME_STATE.GAME_OVER);
  audio.gameOver();
  updateHud(true);
}

function rebuildBuckets() {
  clearEnemyBuckets(enemyBuckets);
  activeWardens.length = 0;
  collisionPadding = 0;
  const clock = state === GAME_STATE.BOSS ? run.bossTime : run.waveTime;
  const nearHeight = Math.min(122, H * .17, W * .28);
  const audit = run.waveAudit;
  if (audit && audit.hudBottom === null) audit.hudBottom = dom.hud.getBoundingClientRect().bottom;
  let active = 0, positiveDepth = 0, opaque = 0, exposedBody = 0, eligible = 0;
  for (const enemy of run.enemies) {
    if (enemy.dead || enemy.charmed) continue;
    enemy.hitGeometry = prepareEnemyHitGeometry(sceneProjection, enemy, nearHeight * (TYPE_STATS[enemy.type]?.scale || 1),
      clock, Math.max(0,clock-SIM_STEP), enemy.hitGeometry || {});
    enemy.visibility = measureEnemyVisibility(sceneProjection, enemy.hitGeometry.current, enemyOpacity(enemy.y), visibilityOccluders, enemy.visibility || {});
    recordEnemyExposure(enemy, enemy.visibility, simulationTime);
    if (enemy.type === 'warden' && enemy.damageEligible) activeWardens.push(enemy);
    // Both indexed queries reject an ineligible body. Keep geometry/exposure
    // current above so its first eligible step is indexed immediately, while
    // avoiding grid records that cannot produce an aim target or a hit.
    if (enemy.damageEligible !== false) indexEnemy(enemyBuckets, Y_BUCKETS, enemy);
    if (audit) {
      active += 1;
      if (enemy.y > 0) positiveDepth += 1;
      if (enemy.damageEligible ?? enemy.y >= engageWorldY) eligible += 1;
      if (horizonFade(sceneProjection, enemy.y) >= 1) {
        opaque += 1;
        const shape = enemy.hitGeometry.current;
        if (shape.y - shape.radiusY >= audit.hudBottom && shape.y + shape.radiusY <= H &&
            shape.x - shape.radiusX >= 0 && shape.x + shape.radiusX <= W) exposedBody += 1;
      }
    }
  }
  if (audit) {
    audit.peakActive = Math.max(audit.peakActive, active);
    audit.peakPositiveDepth = Math.max(audit.peakPositiveDepth, positiveDepth);
    audit.peakOpaque = Math.max(audit.peakOpaque, opaque);
    audit.peakExposedBody = Math.max(audit.peakExposedBody, exposedBody);
    audit.peakEligible = Math.max(audit.peakEligible, eligible);
  }
}

function resolveProjectileContacts(bullet,hits,bossTime,physicalPacket=bullet,historyCache=null,shockTargets=null) {
  let bounced = false;
  for (const { enemy, t } of hits) {
    if (t > bossTime || bullet.dead) break;
    if (enemy.dead || enemy.charmed || enemy.damageEligible === false) continue;
      const hitX = lerp(bullet.previousX, bullet.x, t);
      const hitY = lerp(bullet.previousY, bullet.y, t);
      const hpBefore=enemy.hp,shieldBefore=enemy.shield||0;
      const hit = packetHitDamage(enemy,bullet,collisionDamage);
      let damage = hit.damage;
      if (hit.absorbed > 0) {
        enemy.shield -= hit.absorbed;
        burst(hitX, hitY, '#6fe6ff', 3);
      }
      const auraFactor=damage>0?wardenAuraFactor(enemy,activeWardens):1;
      damage*=auraFactor;
      enemy.hp -= damage;
      enemy.hitFlash = .08;
      // Frost rounds chill: march slows for a beat, fresh hits refresh it.
      if (bullet.frost > 0) {
        enemy.chillFactor = Math.min(enemy.chillFactor ?? 1, 1 - .11 * bullet.frost);
        enemy.chillUntil = simulationTime + 1.6;
      }
      // Taming rounds: the first hit on an enemy can turn it. It holds its
      // ground and fires for the squad - a visible on-field ally, never an
      // off-screen removal. Bosses and elites resist; cap scales with tier.
      const firstDamage=bullet._lastLogicalDamage*auraFactor;
      if (bullet.taming > 0 && !enemy.tameRolled && !enemy.charmed && !enemy.elite && hpBefore-firstDamage>0) {
        enemy.tameRolled = true;
        const allies = run.enemies.reduce((n, e) => n + (!e.dead && e.charmed ? 1 : 0), 0);
        if (allies < 1 + bullet.taming && rng() < .06 * bullet.taming) {
          enemy.hp=hpBefore-firstDamage;
          enemy.shield=Math.max(0,shieldBefore-bullet._firstLogicalAbsorbed);
          bullet._impactMultiplicity=1;
          damage=firstDamage;
          enemy.charmed = true;
          enemy.charmedUntil = simulationTime + TAME_DURATION_SECONDS;
          enemy.charmedShot = .4;
          enemy.hitFlash = .12;
          burst(enemy.x, enemy.y, '#7dff8a', 8);
        }
      }
      // Shock rounds arc: lightning jumps to the nearest other visible enemy
      // and halts its march. The arc is drawn as a flash so the chain READS.
      if (bullet.shock > 0 && rollPacketShocks(bullet,rng)>0) {
        let arc = shockTargets?.get(enemy);
        if (arc === undefined || (arc && (arc.dead || arc.charmed || arc.damageEligible === false || arc.y < engageWorldY))) {
          arc = null;
          let arcBest = .42;
          for (const other of run.enemies) {
            if (other.dead || other.charmed || other.damageEligible === false || other.id === enemy.id || other.y < engageWorldY) continue;
            const d = Math.abs(other.x - enemy.x) + Math.abs(other.y - enemy.y) * .6;
            if (d < arcBest) { arcBest = d; arc = other; }
          }
          shockTargets?.set(enemy, arc);
        }
        if (arc) {
          arc.hp -= packetArcDamage(bullet,arc,auraFactor);
          arc.hitFlash = .08;
          arc.haltUntil = simulationTime + .35;
          const arcEnd = arc.hitGeometry?.aim || arc;
          // Repeated hits on the same pair refresh one visible connection.
          // Each logical arc has already applied its damage and stun above.
          const flashes = run.arcFlashes ||= new Map();
          const pair = `${enemy.id}:${arc.id}`;
          const flash = flashes.get(pair) || { x1: 0, y1: 0, x2: 0, y2: 0, until: 0 };
          flash.x1 = hitX;
          flash.y1 = hitY;
          flash.x2 = arcEnd.x;
          flash.y2 = arcEnd.y;
          flash.until = simulationTime + .12;
          flashes.set(pair, flash);
          if (arc.hp <= 0) defeatEnemy(arc, arcEnd.x, arcEnd.y);
        }
      }
      bullet.lastHitId = enemy.id;
      bullet.hitIds=historyCache ? appendContactHistory(bullet.hitIds,enemy.id,historyCache) : (bullet.hitIds||[]).concat(enemy.id);
      if (enemy.type === 'reflector' && !enemy.reflectedOnce) {
        enemy.reflectedOnce = true;
        bullet.dead = true;
        const returned=spawnEnemyProjectile(enemy, { kind: 'reflect', lane: nearestLane(run.player.x), x: hitX, y: hitY, damage: 1, color: '#ffd56a', vy: .5 * config.pressure });
        if(returned)burst(hitX, hitY, '#ffd56a', 5);
        if (enemy.hp <= 0) defeatEnemy(enemy, hitX, hitY);
        break;
      }
      bullet.hitsLeft -= 1;
      if (bullet.hitsLeft <= 0 && bullet.bouncesLeft > 0) {
        let target = null; let best = .35;
        for (const other of run.enemies) {
          if (other.dead || other.charmed || other.damageEligible === false || bullet.hitIds.includes(other.id) || other.y < engageWorldY) continue;
          const d = Math.abs(other.x - hitX) + Math.abs(other.y - hitY) * .6;
          if (d < best) { best = d; target = other; }
        }
        if (target) {
          bullet.bouncesLeft -= 1;
          rerollRicochetPacket(bullet,rng);
          bullet.hitsLeft = 1;
          bullet.x = hitX;
          bullet.y = hitY;
          bounced = true;
          const aim=target.hitGeometry?.aim||target;
          const dx = aim.x - bullet.x; const dy = aim.y - bullet.y;
          const len = Math.max(.001, Math.hypot(dx, dy));
          const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
          bullet.vx = dx / len * speed; bullet.vy = dy / len * speed;
          burst(bullet.x, bullet.y, '#9fd8ff', 3);
        } else bullet.dead = true;
      } else if (bullet.hitsLeft <= 0) bullet.dead = true;
      { burst(hitX, hitY, bullet.critical ? '#ffe75d' : '#ff685e', bullet.critical ? 5 : 2); audio.hit(); }
      if (enemy.hp <= 0) defeatEnemy(enemy, hitX, hitY);
      if (bullet.dead || bounced) break;
  }
  if (!bullet.dead && !bounced && run.boss) {
    const boss = run.boss;
    // Use the actual crossing point, including boss movement and oblique shots.
    if (bossTime !== Infinity) {
      const impactX = lerp(bullet.previousX,bullet.x,bossTime);
      const impactY = lerp(bullet.previousY,bullet.y,bossTime);
      bullet.dead = true;
      const onWeak = Boolean(boss.weak && physicalPacket.weakAim);
      const gate = (boss.dmgGate ?? 1) * (onWeak ? WEAK_DAMAGE : 1);
      if(boss.audit){
        boss.audit.firstHitAt ??= run.bossTime;
        boss.audit.damageApplied+=Math.min(Math.max(0,boss.hp),bullet.power*gate);
        boss.audit.hits+=1;
        if(!physicalPacket._bossCountedThisSweep)boss.audit.physicalHits=(boss.audit.physicalHits||0)+1;
      }
      physicalPacket._bossCountedThisSweep=true;
      boss.hp -= bullet.power * gate; // v2: no invuln window; archetype gate resists uncountered builds
      if (onWeak && hitWeakSpot(boss.weak, bullet.power * gate, boss.maxHp)) staggerBoss(boss);
      // Rounds into the open vent go in. The rest still hit the shield, but with
      // its guard half down only half as many come back, and none once staggered.
      if (boss.archetype === 'marshal' && !onWeak && !boss.weak?.staggered) {
        const returns=shieldReturns(boss,bullet.logicalMultiplicity||1,run.bossTime,config.pressure);
        run.logicalReturnsDue=(run.logicalReturnsDue||0)+returns;
        for(let i=0;i<returns;i++) {
          const returned=spawnEnemyProjectile(boss, { kind: 'reflect', lane: nearestLane(run.player.x), x: impactX, y: impactY, damage: Math.max(1, Math.round(run.wave / 9)), color: '#ffd56a', vy: .52 * config.pressure });
          if (returned) {
            run.logicalReturnsEmitted = (run.logicalReturnsEmitted || 0) + 1;
            burst(impactX, impactY, '#ffd56a', 4);
          } else run.logicalReturnsRejectedCapacity = (run.logicalReturnsRejectedCapacity || 0) + 1;
        }
      }

      boss.hitFlash = .085;
      const logicalHits=bullet.logicalMultiplicity||1;
      run.logicalBossHits=(run.logicalBossHits||0)+logicalHits;
      // Hits pay score. Supply follows the damage done instead, or one long
      // fight against a boss would pay for every card in the Armory.
      run.score=addSafeCounter(run.score,2*(logicalHits+(bullet.criticalCount??(bullet.critical?1:0))));
      const earned=Math.floor(config.bossReward*BOSS_DAMAGE_PAY*(1-Math.max(0,boss.hp)/boss.maxHp));
      if(earned>(boss.paid||0)){run.points=addSafeCounter(run.points,earned-(boss.paid||0));boss.paid=earned;}
      { burst(impactX, impactY, bullet.critical ? '#fff076' : '#ffad4a', bullet.critical ? 5 : 2); audio.bossHit(); }
      updateBossPhase();
      if (boss.hp <= 0) {
        finishBoss();
        return true;
      }
    }
  }
  return false;
}

// Repeated rounds may share their route only when every contacted body is
// guaranteed to survive the entire packet and no effect can redirect it. The
// actual hit/shield arithmetic and effects still execute round-first, in the
// original order. Nothing is aggregated into a stronger averaged hit.
function resolveStablePacketContacts(packet, hits, bossTime) {
  const count=packet.logicalMultiplicity||1,criticals=packet._criticalRolls;
  if(count<=1 || !Number.isInteger(count) || count>MAX_PACKET_VOLLEYS || bossTime!==Infinity ||
    packet.shock>0 || packet.taming>0 || !(packet.bodySources>0) || packet.basePower==null || !(packet.basePower>=0) ||
    !criticals || criticals.length<count || !canReuseLogicalRound(packet) || (packet.hitIds && !Array.isArray(packet.hitIds)))return false;
  const maximumDamage=packet.basePower*packet.bodySources*2*count*(1+count*Number.EPSILON*4);
  if(!Number.isFinite(maximumDamage))return false;
  let contacts=0;
  for(const {enemy} of hits){
    if(enemy.dead || enemy.charmed || enemy.damageEligible===false)continue;
    if(!(enemy.hp>maximumDamage) || (enemy.type==='reflector'&&!enemy.reflectedOnce))return false;
    contacts++;
  }
  if(!contacts || contacts>MAX_ACTIVE_ENEMIES || !(contacts<packet.hitsLeft))return false;
  const sources=packet.bodySources,normalPower=packet.basePower*sources,criticalPower=normalPower*2;
  const frost=packet.frost;
  // All rounds follow this route; copy the shared history only once.
  const history=packet.hitIds?packet.hitIds.slice():[];
  let prepared=0;
  for(const {enemy,t} of hits){
    if(enemy.dead || enemy.charmed || enemy.damageEligible===false)continue;
    const contact=stableContactScratch[prepared] || (stableContactScratch[prepared]={});
    prepared++;
    history.push(enemy.id);
    contact.enemy=enemy;contact.x=lerp(packet.previousX,packet.x,t);contact.y=lerp(packet.previousY,packet.y,t);
    contact.aura=wardenAuraFactor(enemy,activeWardens);
    let value=groupedHitDamage(enemy,normalPower,sources,0,collisionDamage).damage;
    contact.normalDamage=value>0?value*contact.aura:value;
    value=groupedHitDamage(enemy,criticalPower,sources,0,collisionDamage).damage;
    contact.criticalDamage=value>0?value*contact.aura:value;
  }
  for(let i=0;i<count;i++){
    const critical=!!criticals[i],power=critical?criticalPower:normalPower;
    for(let j=0;j<contacts;j++){
      const contact=stableContactScratch[j],enemy=contact.enemy;
      const hitX=contact.x,hitY=contact.y;
      let damage;
      if(enemy.shield>0){
        const hit=groupedHitDamage(enemy,power,sources,enemy.shield,collisionDamage);
        damage=hit.damage;
        if(hit.absorbed>0){enemy.shield-=hit.absorbed;burst(hitX,hitY,'#6fe6ff',3);}
        damage*=damage>0?contact.aura:1;
      }else damage=critical?contact.criticalDamage:contact.normalDamage;
      enemy.hp-=damage;enemy.hitFlash=.08;
      if(frost>0){
        enemy.chillFactor=Math.min(enemy.chillFactor??1,1-.11*frost);
        enemy.chillUntil=simulationTime+1.6;
      }
      burst(hitX,hitY,critical?'#ffe75d':'#ff685e',critical?5:2);audio.hit();
    }
  }
  packet.lastHitId=history[history.length-1];
  packet.hitIds=history;
  packet.hitsLeft-=contacts;
  packLogicalSurvivors(packet,packet,criticals,count);
  return true;
}

function collidePlayerBullets() {
  const bossShape=bossHitShape(run.boss),previousBossShape=bossHitShape(run.boss,true);
  const length=run.bullets.length,start=(run.collisionCursor||0)%Math.max(1,length);
  let budget=MAX_LOGICAL_COLLISION_WORK,firstDeferred=-1;
  let historyCache=null;
  // Positions stay fixed for this sweep; newly spawned enemies cannot be hit yet.
  let shockTargets=null;
  for(let offset=0;offset<length;offset++){
    const index=(start+offset)%length,bullet=run.bullets[index];
    if(bullet.dead)continue;
    const sweep=prepareProjectileSweep(sceneProjection,bullet,collisionSweep);
    const bossTime=projectedBossHitTime(bullet,sceneProjection,bossShape,previousBossShape,sweep);
    const hits=collectProjectileHits(enemyBuckets,Y_BUCKETS,bullet,engageWorldY,collisionPadding,collisionHits,sweep);
    const count=bullet.logicalMultiplicity||1;
    const cost=count*Math.min(hits.length+Number(bossTime!==Infinity),Math.max(1,bullet.hitsLeft||1));
    if(cost>budget){
      // Hold at the last rendered position; no teleport or collision against
      // stale target geometry. Retry a real sweep against the next live frame.
      const delay=Math.max(0,(bullet.age||0)-(bullet.previousAge??Math.max(0,(bullet.age||0)-SIM_STEP)));
      bullet.x=bullet.previousX;bullet.y=bullet.previousY;bullet.age=Math.max(0,(bullet.age||0)-delay);
      bullet.deliveryDelay=(bullet.deliveryDelay||0)+delay;
      run.maxCollisionDeliveryLag=Math.max(run.maxCollisionDeliveryLag||0,bullet.deliveryDelay);
      if(firstDeferred<0)firstDeferred=index;
      continue;
    }
    budget-=cost;
    bullet._bossCountedThisSweep=false;
    if(cost && bullet.shock>0)shockTargets ||= new Map();
    if(count===1){if(resolveProjectileContacts(bullet,hits,bossTime,bullet,null,shockTargets))return true;continue;}
    if(!cost)continue;
    if(resolveStablePacketContacts(bullet,hits,bossTime))continue;
    const reuseLogicalState=canReuseLogicalRound(bullet);
    // Initializing the complete record at once retains a stable property
    // layout for the hot per-round resets. Sparse legacy records still use
    // the original assign semantics, including properties absent on a carrier.
    const logical=reuseLogicalState?{...bullet}:{};
    historyCache ||= createContactHistoryCache();
    beginContactHistory(historyCache,bullet.hitIds);
    let firstGroup=null,survivors=null;
    for(let i=0;i<count;i++){
      if(reuseLogicalState)resetLogicalRound(bullet,i,logical);
      else unpackLogicalRound(bullet,i,logical);
      if(resolveProjectileContacts(logical,hits,bossTime,bullet,historyCache,shockTargets))return true;
      if(logical.dead)continue;
      let group=firstGroup;
      if(!group)firstGroup=group={state:{...logical},criticals:[]};
      else if(!sameSurvivorRoute(logical,group.state)){
        // Most packets retain one route. Allocate the canonical grouping map
        // only upon a possible divergence; its original keys preserve all
        // string-equivalent edge cases and first-seen A/B/A ordering.
        if(!survivors)survivors=new Map([[survivorRouteKey(firstGroup.state),firstGroup]]);
        const key=survivorRouteKey(logical);
        group=survivors.get(key);
        if(!group){group={state:{...logical},criticals:[]};survivors.set(key,group);}
      }
      group.criticals.push(Number(logical.critical));
    }
    if(!firstGroup){bullet.dead=true;continue;}
    packLogicalSurvivors(bullet,firstGroup.state,firstGroup.criticals);
    if(survivors){
      for(const group of survivors.values()){
        if(group===firstGroup)continue;
        const pending=packLogicalSurvivors({},group.state,group.criticals);
        pending.queuedAt=simulationTime;
        // A divergent route starts at its actual impact/end position. It is
        // suspended until a physical slot is available, with its state intact.
        pending.previousX=pending.x;pending.previousY=pending.y;
        (run.pendingTrajectories||=[]).push(pending);
      }
    }
  }
  run.collisionCursor=firstDeferred<0?0:firstDeferred;
  run.logicalCollisionWorkPeak=Math.max(run.logicalCollisionWorkPeak||0,MAX_LOGICAL_COLLISION_WORK-budget);
  run.peakPendingTrajectories=Math.max(run.peakPendingTrajectories||0,run.pendingTrajectories?.length||0);
  return false;
}

function drainProjectileTrajectories() {
  const pending=run.pendingTrajectories;
  if(!pending?.length)return 0;
  const count=Math.min(pending.length,MAX_PLAYER_BULLETS-run.bullets.length);
  for(let i=0;i<count;i++){
    const source=pending[i],bullet=pools.bullets.take({weakAim:false});
    const criticals=source.logicalMultiplicity>1?source._criticalRolls.subarray(0,source.logicalMultiplicity):[Number(source.critical)];
    packLogicalSurvivors(bullet,source,criticals);
    bullet.previousX=bullet.x;bullet.previousY=bullet.y;bullet.previousAge=bullet.age;
    const delay=simulationTime-source.queuedAt;
    bullet.deliveryDelay=(bullet.deliveryDelay||0)+delay;
    run.maxTrajectoryDeliveryLag=Math.max(run.maxTrajectoryDeliveryLag||0,delay);
    run.bullets.push(bullet);
  }
  pending.splice(0,count);
  return count;
}

function updateTelegraphs(dt) {
  for (const warning of run.telegraphs) {
    warning.time -= dt;
    if (warning.time > 0 || warning.fired || warning.dead) continue;
    if (warning.source && (warning.source.id !== warning.sourceId || warning.source.dead || warning.source.charmed || warning.source.rewarded)) {
      warning.fired = true;
      continue;
    }
    const source = warning.source || run.boss || { x: warning.x, y: .18, lane: warning.lane, shotFlash: 0, type: null };
    const fromBoss = source === run.boss || source.type === 'boss';
    if (!fromBoss && warning.source && !source.visibility?.fireEligible) {
      warning.fired = true;
      continue;
    }
    const muzzleSide = warning.lane === 0 ? -1 : warning.lane === 2 ? 1 : ((source.attackSerial || 0) % 2 ? -1 : 1);
    let origin;
    if (fromBoss) origin = bossMuzzle(source, muzzleSide);
    else if (warning.source) origin = enemyMuzzle(source);
    else origin = { x: warning.x, y: .18 };
    // Solve from the real muzzle to the warned lane at the squad line.
    // Speed is a scalar world speed, preserved for diagonal paths as well.
    const targetX = warning.targetX ?? laneCenter(warning.lane);
    const velocity = aimedHostileVelocity(origin, targetX, warning.speed);
    const shot = spawnEnemyProjectile(source, {
      kind: warning.kind === 'demolition' ? 'hazard' : 'lane', lane: warning.lane,
      x: origin.x, y: origin.y, vx: velocity.vx, vy: velocity.vy,
      radius: warnedShotRadius(warning.kind),
      damage: warning.damage, color: '#ff543f', reservation: warning,
    });
    if (shot) {
      warning.fired = true;
      if (warning.capacityDeferred) run.maxWarnedShotCapacityDelay = Math.max(run.maxWarnedShotCapacityDelay || 0, -warning.time);
      if (source.audit) { source.audit.shots += 1; source.audit.firstShotAt ??= run.bossTime; }
      shot.targetX = targetX;
      shot.targetY = SQUAD_INTERCEPT_Y;
      shot.flightTime = velocity.flightTime;
      // Compact fading sparks are clearly decorative; the former zero-damage
      // escort missiles looked like additional damaging rounds.
      burst(origin.x, origin.y, '#ffb45e', 3);
    } else {
      // Reservation prevents this in normal play. Retain and retry an accepted
      // promise if an external fixture or future producer violates admission.
      if (!warning.capacityDeferred) run.warnedShotsCapacityDeferred = (run.warnedShotsCapacityDeferred || 0) + 1;
      warning.capacityDeferred = true;
      run.warnedShotCapacityDeferrals = (run.warnedShotCapacityDeferrals || 0) + 1;
      run.maxWarnedShotCapacityDelay = Math.max(run.maxWarnedShotCapacityDelay || 0, -warning.time);
    }
  }
}

function updateEnemyAttacks(enemy, dt) {
  if (!enemy.visibility?.fireEligible || !enemy.canShoot || enemy.y < .1 || enemy.y > .61 || run.enemyBullets.length >= MAX_ENEMY_BULLETS) return;
  enemy.shotTimer -= dt;
  if (enemy.shotTimer > 0) return;
  if (enemy.elite) {
    const targetLane = nearestLane(run.player.x);
    if (enemy.shells) addTelegraph(targetLane, .82, 'demolition', enemy, { targetX:run.player.x, speed: .42 * config.pressure, damage: 2 });
    else addTelegraph(targetLane, .66, 'elite-aimed', enemy, { targetX:run.player.x, speed: .54 * config.pressure, damage: 2 });
    enemy.shotTimer = (enemy.volleyCadence || 3.4) / config.pressure + rng() * 1.1;
    return;
  }
  // Aimed warnings lock to the squad's lane at windup. All attackers share
  // the same lane and projectile caps, so ranged infantry leave an escape lane.
  const targetLane = nearestLane(run.player.x);
  const targetX = run.player.x;
  let cadence = 5;
  if (enemy.type === 'gunner') {
    addTelegraph(targetLane, .46, 'gunner', enemy, { targetX, speed: .4 * config.pressure, damage: 1 });
    cadence = 3.4;
  } else if (enemy.type === 'heavy') {
    addTelegraph(targetLane, .66, 'heavy-rifle', enemy, { targetX, speed: .46 * config.pressure, damage: 1 });
    cadence = 5.5;
  } else if (enemy.type === 'bulwark') {
    addTelegraph(targetLane, .86, 'demolition', enemy, { targetX, speed: .34 * config.pressure, damage: 2 });
    cadence = 6.5;
  } else if (enemy.type === 'technical') {
    addTelegraph(targetLane, .85, 'demolition', enemy, { targetX, speed: .31 * config.pressure, damage: run.wave >= 10 ? 2 : 1 });
  } else {
    addTelegraph(enemy.lane, .85, 'demolition', enemy, { speed: .31 * config.pressure, damage: run.wave >= 10 ? 2 : 1 });
  }
  enemy.shotTimer = cadence / config.pressure + rng() * 2.1;
}

function updateRecovery(dt) {
  roadScroll += dt * 90;
  run.recoveryTime = Math.max(0, run.recoveryTime - dt);
  run.player.protectedFor = Math.max(0, run.player.protectedFor - dt);
  setText(dom.recoveryCount, Math.max(1, Math.ceil(run.recoveryTime)));
  if (run.recoveryTime <= 0) {
    run.player.protectedFor = .35;
    setState(recoveryReturnState);
  }
  updateEffects(dt);
  hudUpdateTimer -= dt;
  if (hudUpdateTimer <= 0) updateHud();
}

function update(dt) {
  if (!ACTIVE_STATES.includes(state)) return;
  simulationTime += dt;
  run.logicalWorkRemaining=MAX_LOGICAL_ROUND_WORK;
  if (run.comboTimer > 0) {
    run.comboTimer = Math.max(0, run.comboTimer - dt);
    if (run.comboTimer <= 0) run.combo = 0;
  }
  if (state === GAME_STATE.RECOVERY) {
    updateRecovery(dt);
    return;
  }
  // The road itself runs faster under a Frenzy. Picture only: nobody marches faster.
  const roadStep = dt * (102 + Math.log2(run.wave + 1) * 8) * (run.frenzyTimer > 0 ? 1.9 : 1);
  roadScroll += roadStep;
  // Scorch marks are on the road, so the road carries them.
  if (run.decals) for (const decal of run.decals) decal.y += roadStep / 720;
  updateBoatFleet(boatFleet, dt, {
    wave: run.wave,
    worldScroll: (102 + Math.log2(run.wave + 1) * 8) / 720,
    onDeliver: deliverBoatReinforcements,
  });
  if (state === GAME_STATE.PLAYING) run.waveTime += dt;
  else run.bossTime += dt;
  if (run.frenzyTimer > 0) {
    run.frenzyAge = (run.frenzyAge || 0) + dt;
    run.frenzyTimer = Math.max(0, run.frenzyTimer - dt);
    if (run.frenzyTimer === 0) { run.frenzyAge = 0; run.frenzyFade = FRENZY_RELEASE; audio.frenzyEnd(); }
  } else if (run.frenzyFade > 0) run.frenzyFade = Math.max(0, run.frenzyFade - dt);
  if (run.player.protectedFor > 0) run.player.protectedFor = Math.max(0, run.player.protectedFor - dt);
  // v2 plating: broken plates regenerate one per PLATE_REGEN_SECONDS up to the purchased max
  run.player.platesMax = Math.max(run.player.platesMax ?? 2, run.player.plates ?? 0);
  run.plateRegenTimer = (run.plateRegenTimer || 0) + dt;
  if (run.plateRegenTimer >= PLATE_REGEN_SECONDS) {
    run.plateRegenTimer %= PLATE_REGEN_SECONDS;
    if ((run.player.plates ?? 0) < run.player.platesMax) {
      run.player.plates += 1;
      run.player.armor = run.player.plates;
    }
  }

  const direction = (keys.ArrowLeft || keys.a ? -1 : 0) + (keys.ArrowRight || keys.d ? 1 : 0);
  if (direction) run.player.targetX = clamp(run.player.targetX + direction * dt * run.player.speed, -LANE_LIMIT, LANE_LIMIT);
  constrainSquadPosition();
  const previousX = run.player.x;
  run.player.x = lerp(run.player.x, run.player.targetX, Math.min(1, dt * 9));
  // Hold-to-compact: mouse compacts while the button is held (drag still steers);
  // touch compacts on a press-and-hold that stays roughly still, so ordinary
  // drag-steering on phones never triggers it. Release eases the formation back.
  const compactHold = steeringPointerId !== null && (pointerTypeName === 'mouse' || (!pointerMovedFar && performance.now() - pointerDownAt > 160));
  run.compact = (run.compact || 0) + ((compactHold ? 1 : 0) - (run.compact || 0)) * Math.min(1, dt * 7);
  constrainSquadPosition();
  const velocity = dt ? (run.player.x - previousX) / dt : 0;
  run.player._visualLean = lerp(run.player._visualLean || 0, clamp(velocity * .04, -.075, .075), Math.min(1, dt * 12));

  advancePlayerFire(dt);

  if (state === GAME_STATE.PLAYING) {
    run.gateTimer -= dt;
    run.spawnTimer -= dt;
    const gatePending = run.gateTimer <= 0;
    const active = run.enemies.reduce((total, enemy) => total + (!enemy.dead ? 1 : 0), 0);
    // The next pulse sets off once a gate is close enough to have been read, so
    // the road is not empty for seconds after every gate.
    // Pay existing child and wave-event obligations before the regular refill.
    // A later event reserves no capacity.
    const spawningEventDue = run.events?.some(event => (event.kind === 'elite' || event.kind === 'surge') && event.at <= run.waveTime);
    if (!run.pendingDescendants.length && !spawningEventDue && !gatePending && run.gates.every(gate => gate.y > .5) && run.spawnTimer <= 0 && active < config.activeTarget && run.waveTime < config.duration - 5) {
      if (spawnFormation() > 0) run.spawnTimer = config.spawnInterval * (.88 + rng() * .2);
    }
    const decisionZoneClear = !run.enemies.some(enemy => !enemy.dead && enemy.y > -.02 && enemy.y < .38);
    if (gatePending && run.gates.length === 0 && decisionZoneClear && run.waveTime < config.duration - 5) {
      spawnGateEncounter(dealGates());
      run.gateTimer = 7.4 + rng() * 1.4;
      run.spawnTimer = 2.4;
    }
    if (run.delayedStrikes?.length) {
      for (const strike of run.delayedStrikes) {
        if (strike.fired || run.waveTime < strike.at) continue;
        if (run.waveTime > strike.at + 4) { strike.fired = true; continue; }
        if (addTelegraph(strike.lane, strike.warn, 'strafe', null, { speed: strike.speed, damage: 1 })) strike.fired = true;
      }
      run.delayedStrikes = run.delayedStrikes.filter(strike => !strike.fired);
    }
    if (run.events?.length) {
      // Keep already-due spawning events until real actors enter, including
      // cleanup. A refused spawn must not block other scheduled event kinds.
      for (let index = 0; index < run.events.length;) {
        const event = run.events[index];
        if (event.at > run.waveTime) break;
        if (event.kind !== 'elite' && event.kind !== 'surge' && run.waveTime >= config.duration - 2) { index += 1; continue; }
        if (triggerWaveEvent(event) === false) index += 1;
        else run.events.splice(index, 1);
      }
    }
    if (run.waveTime >= config.duration) {
      // A wave is cleared only when every enemy of that wave is actually down.
      // The spawn schedule stops at duration-5; survivors must be shot down or
      // break through the line (which removes them via the breach path) before
      // the armory or boss may start. No off-screen cleanup, no early banner.
      // Charmed allies do not hold the wave open: they already turned, they
      // are visible on the field, and their burnout plays out on its own.
      // Counting them here parked the armory behind up to 8s of dead air
      // whenever a tame landed near the end of a wave.
      const remaining = run.enemies.reduce((total, enemy) => total + (!enemy.dead && !enemy.charmed ? 1 : 0), 0);
      const pendingSpawn = run.events?.some(event => (event.kind === 'elite' || event.kind === 'surge') && event.at <= run.waveTime);
      if (remaining === 0 && !pendingSpawn && !run.pendingDescendants.length) {
        if (run.waveAudit && run.waveAudit.clearedAt === undefined) Object.assign(run.waveAudit, {
          clearedAt: simulationTime, clearWaveTime: run.waveTime, normalEnemiesSpawned: run.enemiesSpawned,
          // Boss escorts share this wave's observer. Pin the normal phase now
          // while retaining the later combined peaks separately.
          normalPeaks: {
            active: run.waveAudit.peakActive, positiveDepth: run.waveAudit.peakPositiveDepth,
            opaque: run.waveAudit.peakOpaque, exposedBody: run.waveAudit.peakExposedBody,
            eligible: run.waveAudit.peakEligible,
          },
        });
        if (run.wave % 3 === 0) { awardEcoInterest(); spawnBoss(); return; }
        // Let the last kill land before the panel covers it.
        if (run.clearBeat == null) { awardEcoInterest(); celebrateWaveClear(); }
        run.clearBeat -= dt;
        if (run.clearBeat <= 0) { openArmory(); return; }
      }
    }
  }

  for (const encounter of run.gates) encounter.y += dt * .205;
  if (updateGateChoices()) refreshEngagementY();
  for (const enemy of run.enemies) {
    enemy.previousX = enemy.x;
    enemy.previousY = enemy.y;
    if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    if (enemy.shotFlash > 0) enemy.shotFlash = Math.max(0, enemy.shotFlash - dt);
    if (enemy.dead) {
      enemy.deathLife -= dt;
      enemy.y -= dt * .012;
      continue;
    }
    // Charmed allies hold their ground and fight for the squad until they
    // burn out - the burnout is a visible collapse on the field (no reward:
    // a tamed enemy was never killed), never an off-screen cleanup.
    if (enemy.charmed) {
      if (simulationTime >= (enemy.charmedUntil || 0)) {
        enemy.dead = true;
        enemy.deathLife = .28;
        burst(enemy.x, enemy.y, '#7dff8a', 10);
        continue;
      }
      enemy.charmedShot = (enemy.charmedShot || 0) - dt;
      if (enemy.charmedShot <= 0) fireCharmedShot(enemy);
      continue; // charmed allies never march, shoot back, or breach
    }
    // Gunners weave laterally and demolition units alternate a charge/lurch rhythm --
    // both stay strictly inside their lane via clampToLaneLocal, same containment the
    // validator enforces everywhere else.
    const marchFactor = (enemy.haltUntil || 0) > simulationTime ? 0
      : (enemy.chillUntil || 0) > simulationTime ? (enemy.chillFactor ?? 1) : 1;
    if (enemy.type === 'demolition') {
      const charging = Math.sin(enemy.y * 5.5 + (enemy.bob || 0)) > .55;
      enemy.y += dt * enemy.speed * marchFactor * (charging ? 1.9 : .85);
      enemy.x = enemy.lineX;
    } else if (enemy.type === 'gunner') {
      enemy.y += dt * enemy.speed * marchFactor;
      enemy.x = clampToLaneLocal(enemy.lineX + Math.sin(enemy.y * 13 + (enemy.bob || 0) * 3) * .05, enemy.lane);
    } else {
      enemy.y += dt * enemy.speed * marchFactor;
      enemy.x = enemy.lineX;
    }
  }
  rebuildBuckets();
  for (const enemy of run.enemies) if (!enemy.dead && !enemy.charmed) updateEnemyAttacks(enemy, dt);

  if (state === GAME_STATE.BOSS && run.pendingBossReward > 0) {
    run.pendingBossReward -= dt;
    if (run.pendingBossReward <= 0) openBossRewards();
  }
  if (run.boss) {
    const boss = run.boss;
    boss.previousX = boss.x;
    boss.previousY = boss.y;
    boss.previousStridePhase = boss.stridePhase;
    boss.previousVx = boss.vx;
    boss.y = Math.min(.75, boss.y + dt * .19);
    updateBossSpecial(boss, dt);
    if (boss.archetype === 'reaper') {
      const stride = Math.sin(run.bossTime * 1.1) * .42;
      // The lunge takes it to your lane, where it stays while its core is open.
      if (boss.holdX !== undefined) { boss.x = lerp(boss.x, boss.holdX, Math.min(1, dt * 6)); boss.rejoin = 1; }
      else if (boss.rejoin > 0) { boss.rejoin = Math.max(0, boss.rejoin - dt * 1.4); boss.x = lerp(stride, boss.x, boss.rejoin); }
      else boss.x = stride;
    }
    if (boss.staggered > 0) boss.staggered = Math.max(0, boss.staggered - dt);
    boss.vx = dt > 0 ? (boss.x - boss.previousX) / dt : 0;
    // March rig: stride phase drives the stomp bob, alternating boot lift and
    // footfall dust. Heavy but quick paces while marching in; a slow weight-shift
    // once in position so the boss never freezes; faster scramble while strafing.
    const marching = boss.y < .749;
    const strideRate = marching ? 6.6 : clamp(Math.abs(boss.vx) * 9, 1.5, 8);
    boss.stridePhase = (boss.stridePhase || 0) + dt * strideRate;
    const plant = Math.floor(boss.stridePhase / Math.PI);
    if (plant !== (boss.lastPlant ?? 0)) {
      boss.lastPlant = plant;
      if (boss.y > .02 && (marching || Math.abs(boss.vx) > .1)) {
        burst(boss.x + (plant % 2 === 0 ? -.085 : .085), boss.y, '#8b979e', 4);
      }
    }
    if (run.boss.invulnTimer > 0) run.boss.invulnTimer = Math.max(0, run.boss.invulnTimer - dt);
    if (run.boss.hitFlash > 0) run.boss.hitFlash = Math.max(0, run.boss.hitFlash - dt);
    if (run.boss.shotFlash > 0) run.boss.shotFlash = Math.max(0, run.boss.shotFlash - dt);
    if (!run.boss.enraged && run.bossTime >= BOSS_ENRAGE_AT) {
      run.boss.enraged = true;
      addFloater(run.boss.x, Math.max(.05, run.boss.y - .4), 'ENRAGED', '#ff5a4e', 30, 2.4);
      addTrauma(.5);
      audio.bossPhase();
    }
    // Every layout gets the existing 1.05-second first-warning countdown from
    // visible spawn. Responsive staging depth must not change attack readiness.
    run.boss.attackTimer -= dt;
    if (run.boss.attackTimer <= 0) {
      spawnBossAttack();
      const enrage = run.boss.phase === 3 ? .92 : run.boss.phase === 2 ? 1.02 : 1.12;
      const archetypePace = run.boss.archetype === 'engine' ? .78 : run.boss.archetype === 'reaper' ? .9 : 1;
      const over = Math.max(0, run.bossTime - BOSS_ENRAGE_AT);
      const timeEnrage = Math.max(BOSS_ENRAGE_MIN, 1 - over / BOSS_ENRAGE_RAMP);
      run.boss.attackTimer = config.bossCadence * enrage * archetypePace * timeEnrage + (run.boss.attackSerial % 3) * .07 + (run.boss.attackHold || 0);
      run.boss.attackHold = 0;
    }
  }

  updateTelegraphs(dt);
  for (const bullet of run.bullets) moveProjectile(bullet, dt);
  for (const bullet of run.enemyBullets) moveProjectile(bullet, dt);

  for (const encounter of run.gates) {
    if (encounter.resolved || encounter.y <= .855) continue;
    const result = resolveGateEncounter(encounter, run.player.x);
    Object.assign(encounter, result.encounter);
    if (result.gate) {
      const troopsBefore = run.player.troops;
      run.player = applyGate(run.player, result.gate);
      countFeat('gates');
      if (result.gate.borrowed) { run.player.borrowed = run.player.troops - troopsBefore; run.borrowedAt = run.waveLosses || 0; }
      if (result.gate.id === 'double' || result.gate.id === 'triple') { addTrauma(.3); buzz([20, 30, 20]); audio.streak(5); }
      syncQueuedRoster();
      addFloater(result.gate.x, Math.min(.83, squadFrontY() - .075), gateText(result.gate), result.gate.tone === 'red' ? '#ff8780' : '#91ebff', 23);
      burst(result.gate.x, encounter.y, result.gate.tone === 'red' ? '#ff5158' : '#43d6ff', 15);
      addTrauma(.08);
      result.gate.tone === 'red' ? audio.gateBad() : audio.gateGood();
    }
  }

  if (updateGateChoices()) refreshEngagementY();
  constrainSquadPosition();
  if (collidePlayerBullets()) return;
  for (const enemy of run.enemies) {
    if (enemy.dead || enemy.charmed || enemy.y <= ENEMY_BREACH_Y) continue;
    enemy.dead = true;
    enemy.deathLife = .12;
    const radius = .16 + enemy.scale * .035;
    // Loss pressure: a breach is never free. Overlapping enemies still deal
    // full contact; leaks past the line deal half (the squad scatters to
    // cover); sappers and elites always ram for full contact.
    const overlap = Math.abs(enemy.x - run.player.x) < radius;
    const breachDamage = overlap ? enemy.contact : breachDamageFor(enemy);
    if (breachDamage <= 0) continue;
    if (!overlap) addCombatFloater('breach', enemy.x, .79);
    run.blow = 'breach';
    if (damageSquad(breachDamage, enemy.x)) return;
  }
  for (const bullet of run.enemyBullets) {
    if (bullet.dead) continue;
    const crossing = hostileLineCrossing(bullet, previousX, run.player.x);
    if (crossing) {
      bullet.collisionResolved = true;
      if (crossing.hit) {
        bullet.x = crossing.x;
        bullet.y = crossing.y;
        bullet.dead = true;
        if (bullet.kind === 'lane' || bullet.kind === 'hazard') explosionBurst(bullet.x, bullet.y);
        run.blow = bullet.kind;
        if (damageSquad(bullet.damage, crossing.x, crossing.y, true)) return;
      }
    }
    if (bullet.y > 1.04) {
      bullet.dead = true;
      if (bullet.kind === 'lane' || bullet.kind === 'hazard') explosionBurst(bullet.x, 1.0);
    }
  }

  compactEntities(run.bullets, pools.bullets, playerProjectileAlive);
  compactEntities(run.enemyBullets, pools.enemyBullets, bullet => !bullet.dead && bullet.y < 1.07 && Math.abs(bullet.x) < 1.25 && bullet.age < 8);
  drainProjectileTrajectories();
  drainPlayerVolley();

  compactEntities(run.enemies, pools.enemies, enemy => enemy.dead ? enemy.deathLife > 0 : enemy.y < 1.03);
  if (run.pendingDescendants.length) deliverPendingDescendants();
  compactPlain(run.gates, encounter => encounter.y < 1.04);
  compactEntities(run.telegraphs, pools.telegraphs, warning => !warning.fired);
  if (stressMode) maintainStressPressure();
  updateEffects(dt);
  hudUpdateTimer -= dt;
  if (hudUpdateTimer <= 0) updateHud();
}

function maintainStressPressure() {
  let active = run.enemies.reduce((total, enemy) => total + (!enemy.dead ? 1 : 0), 0);
  while (active < 180 && run.enemies.length < MAX_ACTIVE_ENEMIES) {
    const index = enemySerial % 180;
    const lane = index % 3;
    const local = Math.floor(index / 3);
    const column = local % 4;
    const row = Math.floor(local / 4);
    const bounds = laneBounds(lane, .025);
    const type = index % 23 === 0 ? 'demolition' : index % 17 === 0 ? 'heavy' : index % 13 === 0 ? 'shield' : index % 11 === 0 ? 'gunner' : 'grunt';
    spawnEnemy(type, {
      lane,
      x: lerp(bounds.min, bounds.max, column / 3),
      y: .02 + row * .034,
      hordeId: 1000 + Math.floor(index / 45),
      hordeRow: row,
      formation: 'stress',
    });
    active += 1;
  }
}

function updateEffects(dt) {
  if (run.arcFlashes?.size) {
    for (const [pair, flash] of run.arcFlashes) {
      if (flash.until <= simulationTime) run.arcFlashes.delete(pair);
    }
  }
  if (run.combatBanner) {
    run.combatBanner.life -= dt;
    if (run.combatBanner.life <= 0) run.combatBanner = null;
  }
  if (run.bossDefeatFx) {
    run.bossDefeatFx.life -= dt;
    if (run.bossDefeatFx.life <= 0) run.bossDefeatFx = null;
  }
  for (const particle of run.particles) {
    particle.previousX = particle.x;
    particle.previousY = particle.y;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
    particle.vx *= .975;
    particle.vy *= .975;
    if (particle.z !== undefined) {
      particle.z += particle.vz * dt;
      particle.vz -= 520 * dt;
      if (particle.z < 0) { particle.z = 0; particle.vz *= -.32; particle.vx *= .6; particle.vy *= .6; }
    }
  }
  compactEntities(run.particles, pools.particles, particle => particle.life > 0);
  if (run.squadImpacts?.length) {
    compactPlain(run.squadImpacts, impact => simulationTime - impact.at < SQUAD_IMPACT_SECONDS);
  }
  if (run.decals) {
    for (const decal of run.decals) decal.life -= dt;
    compactPlain(run.decals, decal => decal.life > 0 && decal.y < 1.1);
  }
  if (run.killPops) {
    for (const pop of run.killPops) pop.life -= dt;
    compactPlain(run.killPops, pop => pop.life > 0);
  }
  for (const floater of run.floaters) { floater.y -= dt * .055; floater.life -= dt; }
  compactEntities(run.floaters, pools.floaters, floater => floater.life > 0);
  advanceMuzzleFlashes(run.muzzleFlashes, dt);
}

function compactEntities(array, pool, keep) {
  let write = 0;
  for (let read = 0; read < array.length; read += 1) {
    const object = array[read];
    if (keep(object)) array[write++] = object;
    else pool.release(object);
  }
  array.length = write;
}

function compactPlain(array, keep) {
  let write = 0;
  for (const object of array) if (keep(object)) array[write++] = object;
  array.length = write;
}

function pauseGame() {
  if (!ACTIVE_STATES.includes(state)) return;
  resumeState = state;
  setState(GAME_STATE.PAUSED);
  // The HUD refreshes on a 100 ms timer; force it so it matches the dashboard.
  updateHud(true);
}

function openPauseShop() {
  if (state !== GAME_STATE.PAUSED) return;
  armoryMode = 'shop';
  armoryRewardPicked = false;
  run.rewardChoices = null;
  setState(GAME_STATE.PAUSED_SHOP);
  showBossRewards(true);
}

function closePauseShop() {
  if (state !== GAME_STATE.PAUSED_SHOP) return;
  if (isUpgradeInfoOpen()) return;
  setState(GAME_STATE.PAUSED);
  renderPauseDashboard();
}

function resumeGame() {
  if (state !== GAME_STATE.PAUSED || !ACTIVE_STATES.includes(resumeState)) return;
  const next = resumeState;
  resumeState = null;
  setState(next);
  if (run.boss) reframeBoss();
  lastTimestamp = performance.now();
}

function returnHome() {
  clearTransient();
  resetRunTiming();
  stressMode = false;
  run = createCleanRun(0, selectedDifficulty);
  config = getWaveConfig(1, selectedDifficulty);
  resumeState = null;
  roadScroll = 0;
  setState(GAME_STATE.HOME);
  updateDifficultyPicker();
  updateHud(true);
}

function renderPauseDashboard() {
  setCounterText(dom.pausePoints, run.points);
  const brief = [
    ['WAVE', run.wave], ['SCORE', run.score], ['KILLS', run.kills],
  ];
  dom.runBrief.replaceChildren(...brief.map(([label, value]) => {
    const item = document.createElement('div');
    item.className = 'brief-item';
    const small = document.createElement('small');
    small.textContent = label;
    const bold = document.createElement('b');
    setCounterText(bold, value);
    item.append(small, bold);
    return item;
  }));
  const build = [
    ['SQUAD', format(run.player.troops)], ['POWER', format(run.player.power)],
    ['RATE', run.player.fireRate.toFixed(1)], ['MULTI', `×${run.player.projectiles}`],
    ['PIERCE', format(run.player.pierce)], ['CRIT', `${Math.round(run.player.criticalChance * 100)}%`],
    ['PLATES', `${run.player.plates ?? 0}/${run.player.platesMax ?? 0}`], ['RESERVES', `${run.lives}/2`],
  ];
  dom.buildSummary.replaceChildren(...build.map(([label, value]) => {
    const item = document.createElement('div');
    item.className = 'build-chip';
    const small = document.createElement('small');
    small.textContent = label;
    const bold = document.createElement('b');
    bold.textContent = value;
    item.append(small, bold);
    return item;
  }));
}

function renderPauseMissions() { fillMissions(dom.pauseMissions); }

function updateDifficultyPicker() {
  for (const option of dom.difficultyPicker.querySelectorAll('[data-difficulty]')) {
    const selected = option.dataset.difficulty === selectedDifficulty;
    option.classList.toggle('selected', selected);
    option.setAttribute('aria-checked', String(selected));
  }
  const fresh = dom.continueRunBtn && !dom.continueRunBtn.hidden ? 'NEW ' : '';
  setText(dom.playDifficulty, `${fresh}${DIFFICULTIES[selectedDifficulty].label.toUpperCase()} RUN`);
}

function selectDifficulty(value) {
  selectedDifficulty = normalizeDifficulty(value);
  updateDifficultyPicker();
}

// Far end of the drawn bridge, in world units. Negative worldY sits beyond the
// gameplay plane; depthScale floors at .02, which projects above the top edge of
// the screen for both camera profiles, so the deck reads as truly endless instead
// of stopping at a visible cutoff against the water.
const BRIDGE_FAR = -12;

function traceGroundStrip(target, innerHalfWidth, outerHalfWidth, yEnd = 1.04, yStart = 0) {
  const segments = 96;
  target.beginPath();
  for (let index = 0; index <= segments; index += 1) {
    const y = yStart + (yEnd - yStart) * index / segments;
    const x = W / 2 - outerHalfWidth(y);
    index ? target.lineTo(x, perspectiveY(y)) : target.moveTo(x, perspectiveY(y));
  }
  for (let index = segments; index >= 0; index -= 1) {
    const y = yStart + (yEnd - yStart) * index / segments;
    target.lineTo(W / 2 - innerHalfWidth(y), perspectiveY(y));
  }
  target.closePath();
}

function traceDeck(target, halfWidth, yEnd = 1.04, yStart = 0) {
  const segments = 96;
  target.beginPath();
  for (let index = 0; index <= segments; index += 1) {
    const y = yStart + (yEnd - yStart) * index / segments;
    const x = W / 2 - halfWidth(y);
    index ? target.lineTo(x, perspectiveY(y)) : target.moveTo(x, perspectiveY(yStart));
  }
  for (let index = segments; index >= 0; index -= 1) {
    const y = yStart + (yEnd - yStart) * index / segments;
    target.lineTo(W / 2 + halfWidth(y), perspectiveY(y));
  }
  target.closePath();
}

function drawRoadFinish(target) {
  // Resolve the pinhole projection for each screen row. The grain is sampled
  // from one original material, with a mirrored vertical repeat so no tile
  // boundary appears across the road. This runs only when the environment
  // cache is rebuilt; combat frames still draw the same cached surface.
  const texture = runtimeAssets.asphalt;
  target.save();
  traceDeck(target, roadHalfWidth, 1.04, BRIDGE_FAR);
  target.clip();
  if (texture) {
    const span = sceneProjection.deckBottom - sceneProjection.horizon;
    const ratio = sceneProjection.profile.depthRatio;
    const period = texture.height * 2;
    target.globalAlpha = .32;
    for (let row = 0; row < H; row += 1) {
      const scale = (row + .5 - sceneProjection.horizon) / span;
      if (scale <= .02) continue;
      const worldY = (ratio - 1 / scale) / (ratio - 1);
      const repeat = ((worldY * texture.width * 2.8) % period + period) % period;
      const sourceY = Math.min(texture.height - 1, repeat < texture.height ? repeat : period - repeat - 1);
      const half = W * sceneProjection.profile.nearRoadHalf * scale;
      target.drawImage(texture, 0, Math.max(0, sourceY), texture.width, 1, W / 2 - half, row, half * 2, 1.15);
    }
    target.globalAlpha = 1;
  }
  const ribbon = (left, right, color) => {
    const a = worldToScreen(left, BRIDGE_FAR), b = worldToScreen(right, BRIDGE_FAR);
    const c = worldToScreen(right, 1.04), d = worldToScreen(left, 1.04);
    target.fillStyle = color;
    target.beginPath(); target.moveTo(a.x, a.y); target.lineTo(b.x, b.y);
    target.lineTo(c.x, c.y); target.lineTo(d.x, d.y); target.closePath(); target.fill();
  };
  // Worn wheel paths and contact shade follow the same rigid ground plane.
  for (const center of [-.61, -.43, .43, .61]) {
    for (let band = -3; band <= 3; band += 1) {
      const start = center + band * .016;
      ribbon(start, start + .016, `rgba(21,26,29,${.012 + .009 * (3 - Math.abs(band))})`);
    }
  }
  for (const side of [-1, 1]) {
    for (let band = 0; band < 6; band += 1) {
      ribbon(side * (.935 + band * .011), side * (.946 + band * .011), `rgba(20,23,26,${.025 + band * .018})`);
    }
    ribbon(side * .915, side * .925, 'rgba(229,192,118,.62)');
    ribbon(side * .925, side * .93, 'rgba(53,45,34,.42)');
  }
  target.restore();
}

function traceWaterRegions(target) {
  const horizon = sceneHorizon();
  const nearY = perspectiveY(1.04);
  const nearHalf = bridgeHalfWidth(1.04) * 1.025;
  // The deck edge and height share the same perspective scale, so the edge
  // from the vanishing point to the near plane is a straight screen line.
  target.beginPath();
  for (const side of [-1, 1]) {
    const outsideX = side < 0 ? 0 : W;
    target.moveTo(outsideX, horizon);
    target.lineTo(W / 2, horizon);
    target.lineTo(W / 2 + side * nearHalf, nearY);
    target.lineTo(outsideX, H * 1.08);
    target.closePath();
  }
}

function drawPerspectiveOceanTexture(target, ocean, horizon) {
  if (!ocean) return;
  target.save();
  const bands = 14;
  // One full-width, unrepeated drawImage per band -- no horizontal tiling. Tiling a
  // narrow strip of a photographic texture edge-to-edge is what produced the visible
  // repeating diamond/scale seam; stretching one sample across the whole band avoids
  // any seam by construction. Nearer bands sample more of the source height (bigger,
  // more detailed ripples); far bands compress toward a thin strip. A 1px vertical
  // overlap between bands hides any residual seam there.
  for (let index = 0; index < bands; index += 1) {
    const depth0 = index / bands;
    const depth1 = (index + 1) / bands;
    const y0 = lerp(horizon, H, depth0);
    const y1 = lerp(horizon, H, depth1);
    const sourceHeight = Math.max(28, Math.round(ocean.height * lerp(.07, .4, depth1)));
    const sourceY = Math.round((ocean.height - sourceHeight) * (.28 + .22 * Math.sin(index * 2.6)));
    target.globalAlpha = lerp(.3, .58, depth1);
    target.drawImage(ocean, 0, sourceY, ocean.width, sourceHeight, 0, y0 - 1, W, y1 - y0 + 2);
  }
  target.globalAlpha = 1;
  target.restore();
}

function drawTower(target, tower, { red, mid, dark, deep, light }) {
  const beamH = tower.beamHeight;
  for (const [index, x] of tower.xs.entries()) {
    const side = index ? 1 : -1;
    const width = tower.pillarWidth;
    const lean = side * width * .09;
    const topL = x - width * .43 + lean;
    const topR = x + width * .43 + lean;
    const baseL = x - width * .62;
    const baseR = x + width * .62;
    const baseY = tower.baseY + beamH * .24;
    const gradient = target.createLinearGradient(x - width, tower.topY, x + width, tower.baseY);
    gradient.addColorStop(0, light);
    gradient.addColorStop(.28, red);
    gradient.addColorStop(.7, mid);
    gradient.addColorStop(1, deep);
    target.fillStyle = gradient;
    target.beginPath();
    target.moveTo(baseL, baseY);
    target.lineTo(baseR, baseY);
    target.lineTo(topR, tower.topY);
    target.lineTo(topL, tower.topY);
    target.closePath();
    target.fill();

    // Shadow face on the side away from the upper-left key light -- gives the
    // pillar real volume instead of one flat painted trapezoid.
    target.fillStyle = 'rgba(18,7,6,.26)';
    target.beginPath();
    target.moveTo(lerp(topL, topR, .55), tower.topY);
    target.lineTo(topR, tower.topY);
    target.lineTo(baseR, baseY);
    target.lineTo(lerp(baseL, baseR, .34), baseY);
    target.closePath();
    target.fill();

    // Key-light streak, upper-left face.
    target.fillStyle = 'rgba(255,158,119,.48)';
    target.beginPath();
    target.moveTo(topL, tower.topY);
    target.lineTo(lerp(topL, topR, .43), tower.topY);
    target.lineTo(lerp(baseL, baseR, .29), baseY);
    target.lineTo(lerp(baseL, baseR, .08), baseY);
    target.closePath();
    target.fill();

    // Riveted segment seams along the pillar height so it reads as built steel
    // plate sections rather than one smooth gradient fill top to bottom.
    const segments = 6;
    for (let s = 1; s < segments; s += 1) {
      const t = s / segments;
      const yy = lerp(tower.topY, baseY, t);
      const left = lerp(topL, baseL, t);
      const right = lerp(topR, baseR, t);
      target.strokeStyle = s % 2 ? 'rgba(30,10,8,.3)' : 'rgba(255,214,190,.2)';
      target.lineWidth = Math.max(.6, width * .045);
      target.beginPath();
      target.moveTo(left, yy);
      target.lineTo(right, yy);
      target.stroke();
    }

    target.fillStyle = '#777d7d';
    target.beginPath();
    target.roundRect(x - width * .86, tower.baseY - beamH * .16, width * 1.72, beamH * .64, Math.max(1, beamH * .12));
    target.fill();
    target.fillStyle = dark;
    target.fillRect(x - width * .68, tower.baseY - beamH * .28, width * 1.36, beamH * .43);
  }
  const left = tower.xs[0] - tower.pillarWidth * .25;
  const width = tower.xs[1] - tower.xs[0] + tower.pillarWidth * .5;
  target.fillStyle = deep;
  target.fillRect(left, tower.topY - beamH * .18, width, beamH * 1.22);
  const beam = target.createLinearGradient(0, tower.topY, 0, tower.topY + beamH);
  beam.addColorStop(0, light);
  beam.addColorStop(.28, red);
  beam.addColorStop(1, mid);
  target.fillStyle = beam;
  target.fillRect(tower.xs[0], tower.topY, tower.xs[1] - tower.xs[0], beamH * .72);
  target.fillStyle = 'rgba(255,186,140,.55)';
  target.fillRect(tower.xs[0] + tower.pillarWidth * .16, tower.topY + beamH * .08, tower.xs[1] - tower.xs[0] - tower.pillarWidth * .32, Math.max(.6, beamH * .12));

  // A second, thinner crossbeam partway down the tower -- real suspension towers
  // carry multiple horizontal struts, not just the one at deck level.
  const midBeamY = lerp(tower.topY, tower.baseY, .42);
  target.fillStyle = dark;
  target.fillRect(tower.xs[0], midBeamY - beamH * .18, tower.xs[1] - tower.xs[0], beamH * .36);
  target.fillStyle = 'rgba(255,158,119,.3)';
  target.fillRect(tower.xs[0] + tower.pillarWidth * .12, midBeamY - beamH * .05, tower.xs[1] - tower.xs[0] - tower.pillarWidth * .24, Math.max(.5, beamH * .07));
}

const towerColors = { red: '#e54a38', mid: '#c74329', dark: '#7e2823', deep: '#4a1a16', light: '#ff9772' };

function drawBridgeStructure(target, geometry) {
  // Rails only. Discrete furniture (posts, pickets, lamps) lives in
  // drawBridgeFurniture so it can scroll with the world; a continuous rail is
  // featureless along its length, so baking it once carries no treadmill cue.
  const railHeight = y => projectedPixels(sceneProjection, y, 60);
  const edgePoint = (side, y, factor = 1.02) => ({ x: W / 2 + side * bridgeHalfWidth(y) * factor, y: perspectiveY(y) });
  const railSegments = 120;
  for (const side of [-1, 1]) {
    // Rails: stacked strokes read as a beveled steel beam -- dark underside,
    // body, sky highlight.
    target.lineCap = 'round';
    for (const [level, nearWidth] of [[1, 7], [.45, 4]]) {
      const passes = [
        ['#5f211d', 1, .22],
        ['#d94b3f', .82, 0],
        ['rgba(255,158,126,.8)', .3, -.34],
      ];
      for (const [color, widthFactor, lift] of passes) {
        let previous = null, before = null;
        for (let i = 0; i <= railSegments; i += 1) {
          const y = BRIDGE_FAR + (1.04 - BRIDGE_FAR) * i / railSegments;
          const p = edgePoint(side, y);
          const w = Math.max(.5, projectedPixels(sceneProjection, y, nearWidth)) * widthFactor;
          const point = { x: p.x, y: p.y - railHeight(y) * level + w * lift };
          if (previous) {
            target.strokeStyle = color;
            target.lineWidth = w;
            target.beginPath(); target.moveTo(previous.x, previous.y); target.lineTo(point.x, point.y); target.stroke();
          }
          before = previous; previous = point;
        }
        // On a phone held sideways the rail stands so tall that its near end was
        // still in view, cut off over the water. Run it out of the picture.
        if (previous.y < H + 20 && previous.y > before.y) {
          const reach = (H + 20 - previous.y) / (previous.y - before.y);
          target.beginPath(); target.moveTo(previous.x, previous.y);
          target.lineTo(previous.x + (previous.x - before.x) * reach, H + 20); target.stroke();
        }
      }
    }
  }
}

// Shared scratch geometry is bounded by the fixed post spacing; no per-frame
// arrays, gradients or sprite surfaces are created for the scrolling fence.
const bridgePostGeometry = new Float64Array(400);
const bridgeLampScratch = {};

function drawBridgeFurniture(target) {
  // Discrete furniture scrolls with the world (same phase as the road dashes) so
  // the bridge reads as ground being covered. When posts and lamps were baked
  // into the static environment while the road scrolled, playtesters read the
  // deck as a treadmill. Solid fills instead of per-frame gradients keep the
  // per-frame cost flat.
  const railHeight = y => projectedPixels(sceneProjection, y, 60);
  const edgePoint = (side, y, factor = 1.02) => ({ x: W / 2 + side * bridgeHalfWidth(y) * factor, y: perspectiveY(y) });
  const disp = roadScroll / 720;
  const postSpacing = .024;
  const postOffset = disp % postSpacing;
  const picketSpacing = .011;
  const picketOffset = disp % picketSpacing;
  const alpha = target.globalAlpha, lamps = SKY_CHAPTERS[skyChapter].lamps;
  // Nothing shows above the mist, and a post thinner than a couple of pixels
  // has no visible bevel, foot plate or shadow, so those passes skip it.
  const farPost = -.74 - ((-.74 + 1.1) % postSpacing), farPicket = -.74 - ((-.74 + 1.1) % picketSpacing);
  for (const side of [-1, 1]) {
    // Batch the identical materials across the posts. Geometry and scroll phase
    // are unchanged; six compound paths replace more than a thousand tiny fills.
    let postCount = 0, detailFrom = 0;
    for (let y = farPost + postOffset; y < 1.07; y += postSpacing) {
      const ground = perspectiveY(y), height = railHeight(y), width = Math.max(.9, projectedPixels(sceneProjection, y, 5.4));
      if (ground + Math.max(1.4, width * .7) < -2 || ground - height > H + 2) continue;
      if (width < (plainDraw ? 6 : 2.1)) detailFrom = (postCount + 1) * 4;
      const offset = postCount++ * 4;
      bridgePostGeometry[offset] = W / 2 + side * bridgeHalfWidth(y) * 1.02;
      bridgePostGeometry[offset + 1] = ground;
      bridgePostGeometry[offset + 2] = height;
      bridgePostGeometry[offset + 3] = width;
    }
    target.fillStyle = 'rgba(16,26,33,.3)';
    target.beginPath();
    for (let i = detailFrom; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], w = bridgePostGeometry[i + 3];
      target.moveTo(x + w * 1.9, y + w * .28);
      target.ellipse(x + w * .3, y + w * .28, w * 1.6, Math.max(.5, w * .42), 0, 0, Math.PI * 2);
    }
    target.fill();
    target.fillStyle = '#767f85';
    target.beginPath();
    for (let i = detailFrom; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], h = bridgePostGeometry[i + 2], w = bridgePostGeometry[i + 3];
      target.rect(x - w * .9, y - Math.max(1, h * .07), w * 1.8, Math.max(1.4, h * .13));
    }
    target.fill();
    target.fillStyle = 'rgba(255,255,255,.25)';
    target.beginPath();
    for (let i = detailFrom; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], h = bridgePostGeometry[i + 2], w = bridgePostGeometry[i + 3];
      target.rect(x - w * .9, y - Math.max(1, h * .07), w * 1.8, Math.max(.6, h * .03));
    }
    target.fill();
    target.fillStyle = '#a8463c';
    target.beginPath();
    for (let i = 0; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], h = bridgePostGeometry[i + 2], w = bridgePostGeometry[i + 3];
      target.moveTo(x - w / 2, y);
      target.lineTo(x - w * .29, y - h);
      target.lineTo(x + w * .29, y - h);
      target.lineTo(x + w / 2, y);
    }
    target.fill();
    target.fillStyle = 'rgba(255,151,114,.5)';
    target.beginPath();
    for (let i = detailFrom; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], h = bridgePostGeometry[i + 2], w = bridgePostGeometry[i + 3];
      target.moveTo(x - w / 2, y);
      target.lineTo(x - w * .29, y - h);
      target.lineTo(x - w * .058, y - h);
      target.lineTo(x - w * .2, y);
    }
    target.fill();
    target.fillStyle = 'rgba(40,14,12,.45)';
    target.beginPath();
    for (let i = detailFrom; i < postCount * 4; i += 4) {
      const x = bridgePostGeometry[i], y = bridgePostGeometry[i + 1], h = bridgePostGeometry[i + 2], w = bridgePostGeometry[i + 3];
      target.moveTo(x + w / 2, y);
      target.lineTo(x + w * .29, y - h);
      target.lineTo(x + w * .174, y - h);
      target.lineTo(x + w * .25, y);
    }
    target.fill();
    // Rounded rectangles exactly preserve the old vertical strokes and their
    // round end caps, while all pickets share one material submission.
    target.fillStyle = 'rgba(52,60,66,.85)';
    target.beginPath();
    for (let y = farPicket + picketOffset; y < 1.07; y += picketSpacing) {
      const p = edgePoint(side, y);
      const rh = railHeight(y);
      const w = Math.max(.4, projectedPixels(sceneProjection, y, 1.1));
      const top = p.y - rh * .92 - w / 2, height = rh * .82 + w;
      if (top + height < -2 || top > H + 2) continue;
      // Round ends only where they are big enough to see.
      if (w < (plainDraw ? 9 : 1.6)) target.rect(p.x - w / 2, top + w * .2, w, height - w * .4);
      else target.roundRect(p.x - w / 2, top, w, height, w / 2);
    }
    target.fill();
    // Repeat the spacing rather than moving a visible lamp back to the horizon.
    for (const base of BRIDGE_LAMP_BASES) {
      for (let y = bridgeLampFirstDepth(base, disp); y < 1.6; y += BRIDGE_LAMP_SPAN) {
        const p = bridgeLampPose(sceneProjection, side, y, bridgeLampScratch);
        if (!p) continue;
        target.globalAlpha = alpha * p.alpha;
        const h = p.height;
        const pw = p.width;
        const inward = -side;
        // Contact shadow.
        target.fillStyle = 'rgba(16,26,33,.32)';
        target.beginPath();
        target.ellipse(p.x + pw * .3, p.y + pw * .3, pw * 2, Math.max(.6, pw * .5), 0, 0, Math.PI * 2);
        target.fill();
        // Base flange.
        target.fillStyle = '#141d21';
        target.fillRect(p.x - pw * .85, p.y - Math.max(1.2, h * .02), pw * 1.7, Math.max(1.6, h * .05));
        // Tapered pole with a sky-side highlight stripe.
        target.fillStyle = '#31434b';
        target.beginPath();
        target.moveTo(p.x - pw / 2, p.y);
        target.lineTo(p.x - pw * .28, p.y - h);
        target.lineTo(p.x + pw * .28, p.y - h);
        target.lineTo(p.x + pw / 2, p.y);
        target.fill();
        target.fillStyle = 'rgba(148,176,190,.4)';
        target.beginPath();
        target.moveTo(p.x - pw / 2, p.y);
        target.lineTo(p.x - pw * .28, p.y - h);
        target.lineTo(p.x - pw * .12, p.y - h);
        target.lineTo(p.x - pw * .3, p.y);
        target.fill();
        // Arm + head.
        const armLen = pw * 2.7;
        const lx = p.x + inward * armLen;
        const ly = p.y - h;
        target.strokeStyle = '#24333a';
        target.lineWidth = Math.max(1, pw * .4);
        target.lineCap = 'round';
        target.beginPath(); target.moveTo(p.x, ly + h * .03); target.lineTo(lx, ly); target.stroke();
        target.fillStyle = '#1a272d';
        target.beginPath();
        if (target.roundRect) target.roundRect(lx - pw * .85, ly - pw * .55, pw * 1.7, pw * .95, pw * .3);
        else target.rect(lx - pw * .85, ly - pw * .55, pw * 1.7, pw * .95);
        target.fill();
        // Street lamps burn from sunset to moonlight. By day the lens is plain glass.
        if (!lamps) {
          target.fillStyle = '#c9d6db';
          target.fillRect(lx - pw * .5, ly + pw * .25, pw, Math.max(1, pw * .3));
          continue;
        }
        const glowR = p.glow;
        target.globalAlpha = alpha * p.alpha * lamps;
        const glow = fxSprite('lamp-glow', 64, sprite => {
          const light = sprite.createRadialGradient(32, 32, 0, 32, 32, 32);
          light.addColorStop(0, 'rgba(255,216,120,.8)');
          light.addColorStop(.4, 'rgba(255,196,92,.26)');
          light.addColorStop(1, 'rgba(255,196,92,0)');
          sprite.fillStyle = light; sprite.fillRect(0, 0, 64, 64);
        });
        target.drawImage(glow, lx - glowR, ly + pw * .4 - glowR, glowR * 2, glowR * 2);
        target.fillStyle = '#ffe9ad';
        target.beginPath(); target.arc(lx, ly + pw * .4, Math.max(1.4, pw * .48), 0, Math.PI * 2); target.fill();
        // Pooled light on the deck below the head.
        target.globalCompositeOperation = 'lighter';
        target.globalAlpha = alpha * p.alpha * lamps * .3;
        target.drawImage(glow, lx + inward * glowR * .5 - glowR * 2.3, p.y - glowR * .85, glowR * 4.6, glowR * 1.7);
        target.globalCompositeOperation = 'source-over';
      }
    }
    target.globalAlpha = alpha;
  }
}

function drawStaticEnvironment(target) {
  const horizon = sceneHorizon();
  const palette = SKY_CHAPTERS[skyChapter];
  target.clearRect(0, 0, W, H);

  const water = target.createLinearGradient(0, horizon, 0, H);
  water.addColorStop(0, '#1c9cd8');
  water.addColorStop(.5, '#0291d4');
  water.addColorStop(1, '#0196d6');
  target.fillStyle = water;
  target.fillRect(0, horizon, W, H - horizon);
  drawPerspectiveOceanTexture(target, runtimeAssets.oceanSurface, horizon);
  paintSeaLight(target, W, H, skylineRow(), palette);

  // The bridge and its shadow converge to the same single vanishing point.
  target.save();
  target.translate(projectedPixels(sceneProjection, .7, 26), projectedPixels(sceneProjection, .7, 18));
  traceDeck(target, y => bridgeHalfWidth(y) * 1.075, 1.04, BRIDGE_FAR);
  target.fillStyle = 'rgba(13,54,67,.24)';
  target.fill();
  target.restore();
  // Water loses itself in the mist sooner than the bridge does. The deck stays
  // readable as a silhouette after the sea behind it has gone.
  const seaMist = document.createElement('canvas');
  const mistTop = mistTopRow(), mistEnd = Math.ceil(perspectiveY(.5));
  seaMist.width = Math.max(1, Math.round(W * backgroundDpr));
  seaMist.height = Math.max(1, Math.round((mistEnd - mistTop) * backgroundDpr));
  const mist = seaMist.getContext('2d');
  if (mist) {
    mist.setTransform(backgroundDpr, 0, 0, backgroundDpr, 0, 0);
    mist.translate(0, -mistTop);
    paintMistySky(mist, W, H, skylineRow(), mistEnd, palette);
    fadeDown(mist, W, mistTop, mistEnd);
    target.drawImage(seaMist, 0, mistTop, W, mistEnd - mistTop);
  }

  traceDeck(target, y => bridgeHalfWidth(y) * 1.045, 1.04, BRIDGE_FAR);
  const deckSide = target.createLinearGradient(0, horizon, 0, H);
  deckSide.addColorStop(0, '#999994');
  deckSide.addColorStop(1, '#666b6b');
  target.fillStyle = deckSide;
  target.fill();

  // Raised concrete sidewalks occupy only the shoulder outside the road.
  for (const side of [-1, 1]) {
    traceGroundStrip(
      target,
      y => side < 0 ? roadHalfWidth(y) : -bridgeHalfWidth(y) * 1.025,
      y => side < 0 ? bridgeHalfWidth(y) * 1.025 : -roadHalfWidth(y),
      1.04,
      BRIDGE_FAR,
    );
    const walk = target.createLinearGradient(0, horizon, 0, H);
    walk.addColorStop(0, '#e2d8d2');
    walk.addColorStop(1, '#bcafa2');
    target.fillStyle = walk;
    target.fill();
  }

  traceDeck(target, roadHalfWidth, 1.04, BRIDGE_FAR);
  const road = target.createLinearGradient(W * .25, horizon, W * .72, H);
  road.addColorStop(0, '#7d7c74');
  road.addColorStop(.55, '#696b6b');
  road.addColorStop(1, '#5f6267');
  target.fillStyle = road;
  target.fill();
  drawRoadFinish(target);

  // Tapered fill ribbon instead of a constant-width stroke: the edge line converges
  // to the vanishing point exactly like everything else instead of staying one width
  // from horizon to foreground (C2).
  for (const side of [-1, 1]) {
    const left = [];
    const right = [];
    for (let index = 0; index <= 160; index += 1) {
      const y = BRIDGE_FAR + (1.03 - BRIDGE_FAR) * index / 160;
      const point = worldToScreen(side, y);
      const halfWidth = Math.max(.6, projectedPixels(sceneProjection, y, 1.9));
      left.push({ x: point.x - halfWidth, y: point.y });
      right.push({ x: point.x + halfWidth, y: point.y });
    }
    target.beginPath();
    left.forEach((point, index) => index ? target.lineTo(point.x, point.y) : target.moveTo(point.x, point.y));
    for (let index = right.length - 1; index >= 0; index -= 1) target.lineTo(right[index].x, right[index].y);
    target.closePath();
    target.fillStyle = '#eee5d3';
    target.fill();
  }

  cachedGeometry = buildBridgeGeometry(sceneProjection);
  drawBridgeStructure(target, cachedGeometry);
  paintAmbientLight(target, W, H, palette);
  target.save();
  target.beginPath(); target.rect(0, 0, W, mistTopRow()); target.clip();
  paintMistySky(target, W, H, skylineRow(), mistTopRow(), palette);
  target.restore();
}

const hazeSurface = document.createElement('canvas');
let hazeKey = '';
// A phone under memory pressure can drop a cached surface: repaint it.
hazeSurface.addEventListener?.('contextrestored', () => { hazeKey = ''; });
let hazeTop = 0;
let hazeRows = 0;
let skyChapter = 0;

function visibleSkyChapter() { return state === GAME_STATE.HOME ? 0 : skyChapterForWave(run.wave); }

// Where sea and sky meet, hidden inside the mist. The sky is composed on it.
function skylineRow() { return Math.max(1, Math.floor(perspectiveY(-.13)) + 1); }
// The bridge runs on past the skyline and thins out in the mist, so there is no
// row where it stops. Above this one nothing of it is left.
function mistTopRow() { return Math.max(1, Math.floor(perspectiveY(-.72))); }

// The mist: the same sky, painted again and dissolved downwards over the moving
// scene. One cached strip, stamped once a frame.
function ensureHaze() {
  const key = `${W}:${H}:${sceneProjection.profile.name}:${backgroundDpr}:${skyChapter}`;
  if (key === hazeKey) return;
  const target = hazeSurface.getContext('2d');
  if (!target) return;
  hazeKey = key;
  hazeTop = mistTopRow();
  hazeRows = Math.max(1, Math.min(H, Math.ceil(perspectiveY(.46))) - hazeTop);
  hazeSurface.width = Math.max(1, Math.round(W * backgroundDpr));
  hazeSurface.height = Math.max(1, Math.round(hazeRows * backgroundDpr));
  target.setTransform(backgroundDpr, 0, 0, backgroundDpr, 0, 0);
  target.translate(0, -hazeTop);
  paintMistySky(target, W, H, skylineRow(), hazeTop + hazeRows, SKY_CHAPTERS[skyChapter]);
  fadeDown(target, W, hazeTop, hazeTop + hazeRows);
}

function drawDistanceFog() {
  ensureHaze();
  ctx.drawImage(hazeSurface, 0, hazeTop, W, hazeRows);
}

function ensureEnvironment() {
  const chapter = visibleSkyChapter();
  if (chapter !== skyChapter) { skyChapter = chapter; environmentDirty = true; }
  setShadowStrength(SKY_CHAPTERS[skyChapter].shadow);
  if (!environmentDirty) return;
  const target = environmentCanvas.getContext('2d', { alpha: false });
  if (!target) return;
  target.setTransform(backgroundDpr, 0, 0, backgroundDpr, 0, 0);
  drawStaticEnvironment(target);
  environmentDirty = false;
  void environmentSnapshot.refresh(environmentCanvas);
}

const glintBands = [[], [], [], []];
function drawDynamicEnvironment() {
  const horizon = sceneHorizon();
  const waterClock = ambientTime * 18;
  ctx.save();
  traceWaterRegions(ctx);
  ctx.clip();
  ctx.lineCap = 'round';
  const glintCount = 34;
  for (let index = 0; index < glintCount; index += 1) {
    const depth = ((index * 37 + waterClock * (1 + index % 3) * .1) % 100) / 100;
    const y = horizon + depth * (H - horizon);
    const side = index % 2 ? -1 : 1;
    const center = W / 2 + side * lerp(W * .19, W * .47, ((index * 53) % 97) / 97);
    const width = lerp(5, 34, depth) * (.75 + (index % 5) * .09);
    // Four depth bands share one stroke each instead of thirty-four of their own.
    const path = glintBands[Math.min(3, Math.floor(depth * 4))];
    path.push(center - width / 2, y, center, y - lerp(.5, 3, depth), center + width / 2);
  }
  glintBands.forEach((path, band) => {
    const depth = (band + .5) / 4;
    ctx.strokeStyle = `rgba(225,251,255,${lerp(.14,.44,depth)})`;
    ctx.lineWidth = lerp(.6, 1.8, depth);
    ctx.beginPath();
    for (let i = 0; i < path.length; i += 5) { ctx.moveTo(path[i], path[i + 1]); ctx.quadraticCurveTo(path[i + 2], path[i + 3], path[i + 4], path[i + 1]); }
    ctx.stroke();
    path.length = 0;
  });
  const whitecaps = runtimeAssets.oceanWhitecaps;
  if (whitecaps) {
    ctx.globalCompositeOperation = 'screen';
    for (let index = 0; index < 8; index += 1) {
      const depth = .16 + ((index * .117 + ambientTime * .006 * (index % 2 ? 1 : -1) + 1) % .78);
      const scale = lerp(.16, .72, depth);
      const width = Math.min(W * .13, whitecaps.width * scale * .34);
      const height = width * whitecaps.height / whitecaps.width;
      const side = index % 2 ? -1 : 1;
      const outer = lerp(W * .32, W * .48, ((index * 43) % 91) / 91);
      const x = W / 2 + side * outer - width / 2;
      const y = lerp(horizon + H * .035, H * .88, depth) - height / 2;
      ctx.globalAlpha = lerp(.1, .3, depth);
      ctx.drawImage(whitecaps, x, y, width, height);
    }
  }
  ctx.restore();

  drawBridgeFurniture(ctx);

  // Expansion joints cross the whole deck, as on any long bridge. The grain is
  // painted once, so these are what the eye uses to feel the road going by.
  const jointGap = .36, jointPhase = (roadScroll / 720) % jointGap;
  for (const [offset, colour, thickness] of [[0, 'rgba(18,20,22,.27)', 4.4], [.006, 'rgba(255,250,235,.10)', 2.4]]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let index = 0; index < 4; index += 1) {
      const y = index * jointGap + jointPhase - .06 + offset;
      if (y <= .02 || y >= 1.06) continue;
      const row = perspectiveY(y), half = roadHalfWidth(y), tall = Math.max(.5, projectedPixels(sceneProjection, y, thickness));
      ctx.rect(W / 2 - half, row, half * 2, tall);
    }
    ctx.fill();
  }

  const phase = (roadScroll / 720) % .12;
  ctx.fillStyle = 'rgba(247,248,239,.9)';
  ctx.beginPath();
  for (const separator of [-.29, .29]) {
    // Dashes continue past the far gameplay plane (worldY 0) toward the horizon;
    // stopping at 0 leaves a long bare strip of road on tall screens (Bryan).
    // Beyond -.74 the mist covers them.
    for (let index = -7; index < 11; index += 1) {
      const y0 = index * .12 + phase;
      const y1 = y0 + .05;
      if (y0 >= 1) continue;
      const a = y0;
      const b = Math.min(1, y1);
      const start = worldToScreen(separator, a);
      const end = worldToScreen(separator, b);
      const w0 = Math.max(.6, projectedPixels(sceneProjection, a, 3.4));
      const w1 = Math.max(.6, projectedPixels(sceneProjection, b, 3.4));
      ctx.moveTo(start.x - w0, start.y);
      ctx.lineTo(start.x + w0, start.y);
      ctx.lineTo(end.x + w1, end.y);
      ctx.lineTo(end.x - w1, end.y);
      ctx.closePath();
    }
  }
  ctx.fill();
}

function deliverBoatReinforcements(boat) {
  run.player.troops = clamp(Math.round(run.player.troops + boat.troops), 1, MAX_TROOPS);
  syncQueuedRoster();
  addFloater(boat.side * .7, .68, `+${boat.troops} SQUAD BY SEA`, '#91ebff', 27, 1.5);
  burst(boat.side * .97, .64, '#59d6e8', 8);
  audio.gateGood();
  updateHud(true);
}

function drawBoats() {
  if (!boatFleet.boats.length) return;
  ctx.save();
  traceWaterRegions(ctx);
  ctx.clip();
  drawBoatFleet(ctx, boatFleet, {
    sprites: runtimeAssets,
    passenger: litMicroLodAssets.playerRun1 || runtimeAssets.playerRun1,
    perspectiveY,
    bridgeHalfWidth,
    scale: (y, nearPixels) => projectedPixels(sceneProjection, y, nearPixels),
    width: W,
    height: H,
    ambientTime,
  });
  ctx.restore();
}

// Reinforcements come over the rail and run to the squad instead of only
// appearing in its ranks. The head count has already grown; this is the picture.
function drawBoarders() {
  if (REDUCED_MOTION) return;
  for (const boat of boatFleet.boats) {
    const since = BOAT_TUNING.unloadSeconds - boat.unloadTimer;
    if (boat.phase !== 'unloading' || since > 1.2) continue;
    const from = { x: W / 2 + boat.side * bridgeHalfWidth(boat.y) * .99, y: perspectiveY(boat.y) };
    const landed = projectToScreen(clamp(run.player.x + boat.side * .16, -.8, .8), .8, projectionScratchA);
    const toX = landed.x, toY = landed.y, height = soldierHeightAt(boat.y + .08) * 1.05;
    for (let index = 0; index < Math.min(5, boat.troops); index += 1) {
      const t = (since - index * .1) / .62;
      if (t <= 0 || t >= 1) continue;
      const image = height < 42 ? litMicroLodAssets[`playerRun${1 + Math.floor(since * 11 + index) % 4}`] : litLodAssets[`playerRun${1 + Math.floor(since * 11 + index) % 4}`];
      if (!image) continue;
      const hop = t < .3 ? Math.sin(t / .3 * Math.PI) * height * .32 : 0;
      ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 6);
      drawSprite(image, lerp(from.x, toX, t), lerp(from.y, toY, t) - hop, height * lerp(1, 1.12, t));
    }
  }
  ctx.globalAlpha = 1;
}

function drawHomeHero() {
  const image = runtimeAssets.homeHero;
  if (!image || !homeHeroSpace) return;
  const { x, y, height } = homeHeroSpace;
  const width = height * image.width / image.height;
  ctx.fillStyle = 'rgba(7,33,43,.24)';
  ctx.beginPath();
  ctx.ellipse(x, y, width * .34, height * .032, 0, 0, Math.PI * 2);
  ctx.fill();
  drawSprite(image, x, y, height);
}

function drawSprite(image, x, y, height) {
  const width = height * image.width / image.height;
  ctx.drawImage(image, x - width / 2, y - height, width, height);
}

function gateVisual(gate) {
  const y = gate.encounter.y;
  // Gates must stay fully inside their own lane at every depth -- frame, sign, glow,
  // feet and shadows included. The untouched lane reads as open road (Bryan, V6).
  const bounds = laneBounds(gate.lane, .016);
  const worldLeft = bounds.min;
  const worldRight = bounds.max;
  const center = worldToScreen(gate.x, y);
  const left = worldToScreen(worldLeft, y);
  const right = worldToScreen(worldRight, y);
  const scale = center.scale;
  const width = right.x - left.x;
  const panelHeight = Math.min(width * .54, projectedPixels(sceneProjection, y, H * .30));
  const frameHeight = panelHeight * 1.42;
  const horizonAlpha = entryOpacity(y, -.04, .07);
  const resolvedAlpha = gate.encounter.resolved ? clamp((1.04 - y) / .16, 0, 1) : 1;
  return { y, scale, center, left, right, width, panelHeight, frameHeight, deckY: center.y, topY: center.y - frameHeight, fade: horizonAlpha * resolvedAlpha };
}

function gatePalette(tone) {
  if (tone === 'red') return ['#f34f4d', '#ff7b65', '#911d27', '#60151d'];
  if (tone === 'gold') return ['#f3b52d', '#ffe069', '#a96208', '#6d3c05'];
  if (tone === 'purple') return ['#a65ae5', '#d69aff', '#643092', '#3d1b61'];
  if (tone === 'steel') return ['#699bb4', '#b7d8e6', '#385c70', '#233e4e'];
  return ['#168fe8', '#42d5ff', '#07538f', '#06345b'];
}

function drawGate(gate, foreground = false) {
  const visual = gateVisual(gate);
  if (visual.fade <= 0 || visual.scale <= .008 || (foreground && (visual.y < .78 || visual.y > .99))) return;
  if (!foreground && visual.y > .78) return;
  const [main, bright, dark, deep] = gatePalette(gate.tone);
  const postWidth = visual.width * .15;
  // Inset the structure from the strict lane bounds so the widest elements
  // (pedestal feet at .75x post width past the post centers, the beam overhang,
  // and the ground shadow) still finish inside the lane.
  const laneInset = postWidth * .8;
  const gateLeft = visual.left.x + laneInset;
  const gateRight = visual.right.x - laneInset;
  const gateWidth = gateRight - gateLeft;
  const beamHeight = visual.panelHeight * .17;
  const panelTop = visual.topY + beamHeight * .55;
  const panelBottom = visual.deckY - visual.frameHeight * .055;
  const panelLeft = gateLeft + postWidth * .42;
  const panelRight = gateRight - postWidth * .42;
  const panelRadius = Math.min(postWidth * .5, (panelBottom - panelTop) * .16);
  const frameColor = foreground ? dark : main;
  const frameBright = foreground ? deep : bright;
  ctx.save();
  ctx.globalAlpha = visual.fade;
  if (!foreground) {
    // Ground contact shadow -- without this the gate reads as floating above the deck (V4).
    ctx.save();
    ctx.globalAlpha = visual.fade * .4;
    ctx.fillStyle = 'rgba(10,20,26,.5)';
    ctx.beginPath();
    ctx.ellipse(visual.center.x, visual.deckY + beamHeight * .16, gateWidth * .5, beamHeight * .26, 0, 0, Math.PI * 2);
    ctx.fill();
    // The light comes from the upper left, so an upright sign throws its own
    // shape down the road to the right, inside its lane.
    const reach = Math.min(visual.right.x - gateRight, visual.frameHeight * .2), fall = visual.frameHeight * .1;
    ctx.globalAlpha = visual.fade * .2 * SKY_CHAPTERS[skyChapter].shadow;
    ctx.beginPath();
    ctx.moveTo(gateLeft, visual.deckY); ctx.lineTo(gateRight, visual.deckY);
    ctx.lineTo(gateRight + reach, visual.deckY + fall); ctx.lineTo(gateLeft + reach, visual.deckY + fall);
    ctx.fill();
    ctx.restore();
    // Energy panel: glassy gradient with a bright inner rim and diagonal sheen,
    // set INTO the frame -- the posts and beam overlap its edges so it reads mounted.
    const fill = ctx.createLinearGradient(0, panelTop, 0, panelBottom);
    fill.addColorStop(0, main);
    fill.addColorStop(.45, bright);
    fill.addColorStop(1, main);
    ctx.globalAlpha = visual.fade * .84;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(panelLeft, panelTop, panelRight - panelLeft, panelBottom - panelTop, panelRadius);
    ctx.fill();
    ctx.globalAlpha = visual.fade;
    // Diagonal sheen streaks sell the glass.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(panelLeft, panelTop, panelRight - panelLeft, panelBottom - panelTop, panelRadius);
    ctx.clip();
    ctx.globalAlpha = visual.fade * .16;
    ctx.fillStyle = '#ffffff';
    for (const off of [.28, .52]) {
      const sx = panelLeft + (panelRight - panelLeft) * off;
      ctx.beginPath();
      ctx.moveTo(sx, panelBottom);
      ctx.lineTo(sx + (panelBottom - panelTop) * .5, panelTop);
      ctx.lineTo(sx + (panelBottom - panelTop) * .5 + (panelRight - panelLeft) * .09, panelTop);
      ctx.lineTo(sx + (panelRight - panelLeft) * .09, panelBottom);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Scan line sweeping the panel keeps it alive without hiding the value.
    const scanY = lerp(panelTop, panelBottom, (ambientTime * .45 + gate.lane * .33) % 1);
    ctx.globalAlpha = visual.fade * .3;
    ctx.fillStyle = bright;
    ctx.fillRect(panelLeft + panelRadius * .4, scanY, panelRight - panelLeft - panelRadius * .8, Math.max(1, beamHeight * .1));
    ctx.globalAlpha = visual.fade;
  }
  // Pedestal bases: gray plinths anchor each post to the deck (matches the
  // established gate sheet -- stone-grey feet under glossy colored frames).
  for (const x of [gateLeft, gateRight]) {
    ctx.fillStyle = 'rgba(10,18,24,.5)';
    ctx.beginPath();
    ctx.ellipse(x, visual.deckY + beamHeight * .1, postWidth * 1.2, beamHeight * .16, 0, 0, Math.PI * 2);
    ctx.fill();
    const pedW = postWidth * 1.5;
    const pedH = beamHeight * .5;
    const pedGrad = ctx.createLinearGradient(x - pedW / 2, 0, x + pedW / 2, 0);
    pedGrad.addColorStop(0, '#5c6675');
    pedGrad.addColorStop(.45, '#a9b4c4');
    pedGrad.addColorStop(1, '#4a5361');
    ctx.fillStyle = pedGrad;
    ctx.beginPath();
    ctx.moveTo(x - pedW * .32, visual.deckY - pedH);
    ctx.lineTo(x + pedW * .32, visual.deckY - pedH);
    ctx.lineTo(x + pedW / 2, visual.deckY);
    ctx.lineTo(x - pedW / 2, visual.deckY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(x - pedW * .3, visual.deckY - pedH, pedW * .6, Math.max(1, pedH * .12));
  }
  // Glossy rounded frame: tapered posts with a glow strip on the inner edge and a
  // thick rounded beam with elbow corners, per the established gate art sheet.
  for (const x of [gateLeft, gateRight]) {
    const postGrad = ctx.createLinearGradient(x - postWidth / 2, 0, x + postWidth / 2, 0);
    postGrad.addColorStop(0, deep);
    postGrad.addColorStop(.4, frameColor);
    postGrad.addColorStop(.75, frameBright);
    postGrad.addColorStop(1, deep);
    ctx.fillStyle = postGrad;
    ctx.beginPath();
    ctx.roundRect(x - postWidth / 2, visual.topY + beamHeight * .3, postWidth, visual.deckY - visual.topY - beamHeight * .3, [postWidth * .32, postWidth * .32, 0, 0]);
    ctx.fill();
    const towardCenter = x === gateLeft ? 1 : -1;
    ctx.fillStyle = frameBright;
    ctx.globalAlpha = visual.fade * .8;
    ctx.fillRect(x + towardCenter * postWidth * .3 - postWidth * .06, visual.topY + beamHeight * .8, postWidth * .12, visual.deckY - visual.topY - beamHeight * 1.1);
    ctx.globalAlpha = visual.fade;
    // Bolt rows sell the plating at decision depth. Skipped in the near
    // pass-through pass, where they read as floating lights instead of rivets.
    if (!foreground) {
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      for (let bolt = 1; bolt <= 4; bolt += 1) {
        const by = visual.topY + (visual.frameHeight * bolt) / 5;
        ctx.beginPath();
        ctx.arc(x, by, Math.max(.7, postWidth * .07), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Beam with rounded elbow corners overlapping the post tops.
  const beamLeft = gateLeft - postWidth * .3;
  const beamRight = gateRight + postWidth * .3;
  const beamGrad = ctx.createLinearGradient(0, visual.topY, 0, visual.topY + beamHeight);
  beamGrad.addColorStop(0, frameBright);
  beamGrad.addColorStop(.5, frameColor);
  beamGrad.addColorStop(1, deep);
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.roundRect(beamLeft, visual.topY, beamRight - beamLeft, beamHeight, beamHeight * .45);
  ctx.fill();
  // Gloss highlight along the beam top and a shadow line where the panel hangs.
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.beginPath();
  ctx.roundRect(beamLeft + beamHeight * .12, visual.topY + beamHeight * .1, beamRight - beamLeft - beamHeight * .24, beamHeight * .2, beamHeight * .1);
  ctx.fill();
  ctx.fillStyle = 'rgba(8,14,20,.4)';
  ctx.fillRect(gateLeft + postWidth * .4, visual.topY + beamHeight * .82, gateRight - gateLeft - postWidth * .8, beamHeight * .12);
  if (!foreground) {
    // Fixture glow under the beam -- a soft light bar washing the panel top.
    const glowX = visual.center.x;
    const glow = ctx.createRadialGradient(glowX, visual.topY + beamHeight, 0, glowX, visual.topY + beamHeight, beamHeight * 1.4);
    glow.addColorStop(0, 'rgba(255,240,190,.5)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(glowX, visual.topY + beamHeight, beamHeight * 1.6, beamHeight * .9, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const fx of [gateLeft, visual.center.x, gateRight]) {
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(fx, visual.topY + beamHeight * .92, Math.max(.8, beamHeight * .1), 0, Math.PI * 2);
      ctx.fill();
    }
    // Panel rim: dark outer edge plus a bright inner line, like a mounted sign.
    ctx.strokeStyle = 'rgba(8,14,20,.8)';
    ctx.lineWidth = Math.max(1, beamHeight * .14);
    ctx.beginPath();
    ctx.roundRect(panelLeft, panelTop, panelRight - panelLeft, panelBottom - panelTop, panelRadius);
    ctx.stroke();
    ctx.strokeStyle = frameBright;
    ctx.globalAlpha = visual.fade * .5;
    ctx.lineWidth = Math.max(.8, beamHeight * .06);
    ctx.beginPath();
    ctx.roundRect(panelLeft + beamHeight * .08, panelTop + beamHeight * .08, panelRight - panelLeft - beamHeight * .16, panelBottom - panelTop - beamHeight * .16, panelRadius * .8);
    ctx.stroke();
    ctx.globalAlpha = visual.fade;
  }
  if (!foreground) {
    // At spawn depth a gate pair still overlaps on screen, so both labels render on top
    // of each other as one garbled cluster. Fade text in with depth: by the time it is
    // visible the panels have physically separated and each label sits inside its own gate.
    const textAlpha = clamp((gate.encounter.y - .06) / .08, 0, 1);
    if (textAlpha > 0) {
      ctx.globalAlpha *= textAlpha;
      // Match the values to the full lane-labelled effects in the readable
      // status panel without letting the physical sign spill across its lane.
      const lines = gateSignLines(gateText(gate));
      let fontSize = Math.min(64, visual.panelHeight * (lines.length > 1 ? .5 : /^×/.test(lines[0]) ? .72 : .56));
      const limit = Math.max(2, (panelRight - panelLeft) * .94);
      // Widths grow in step with the size, so one measurement fits any distance.
      ctx.font = '1000 40px system-ui';
      const widest = Math.max(...lines.map(line => ctx.measureText(line).width)) / 40;
      if (widest > 0) fontSize = Math.min(fontSize, limit / widest);
      ctx.font = `1000 ${fontSize}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = clamp(fontSize * .14, 2, 5);
      ctx.strokeStyle = 'rgba(20,23,28,.78)';
      ctx.fillStyle = '#fff';
      const textY = lerp(panelTop, panelBottom, .47);
      lines.forEach((line, index) => {
        const lineY = lines.length > 1 ? textY + (index - .5) * fontSize * 1.02 : textY;
        ctx.strokeText(line, visual.center.x, lineY);
        ctx.fillText(line, visual.center.x, lineY);
      });
    }
  }
  ctx.restore();
}

function drawGates() {
  for (const encounter of run.gates) {
    for (const gate of encounter.gates) drawGate(gate, false);
  }
}

function drawGateForeground() {
  for (const encounter of run.gates) for (const gate of encounter.gates) drawGate(gate, true);
}

// The near tower's above-deck portion is redrawn on the game canvas after entities:
// it lives on the cached environment canvas underneath everything else, so distant
// enemies would otherwise render in front of a structure that is visually much closer.
function drawTowerForeground() {
  const nearTower = cachedGeometry?.towers.at(-1);
  if (!nearTower) return;
  drawTower(ctx, nearTower, towerColors);
}

function enemyHeightAt(y, type = 'grunt') {
  const nearHeight = Math.min(122, H * .17, W * .28);
  return projectedPixels(sceneProjection, y, nearHeight) * (TYPE_STATS[type]?.scale || 1);
}

function enemyMarchFrame(enemy) {
  const clock = state === GAME_STATE.BOSS ? run.bossTime : run.waveTime;
  return ((Math.floor(clock * (enemy.type === 'heavy' ? 6 : 8) + enemy.bob) % 4) + 4) % 4;
}

function enemySpriteName(enemy) {
  const frame = (enemy.dead && enemy.instantSplitDeath ? enemy.deathFrame : enemyMarchFrame(enemy)) + 1;
  if (enemy.type === 'heavy' || enemy.type === 'bulwark') return `enemyElite${frame}`;
  if (enemy.type === 'shield' || enemy.type === 'demolition' || enemy.type === 'warden') return `enemySpecial${frame}`;
  return `enemyGrunt${frame}`;
}

// Original vehicle sprites keep their existing ground, weapon and state
// anchors. Missing artwork retains a procedural body with the same silhouette.
function drawVehicle(enemy, screen, baseline, height, clock) {
  const art = vehicleArtDefinition(enemy.type);
  const fullImage = litAssets[art.name] || runtimeAssets[art.name];
  const bodyHeight = height * (art.bottom - art.top);
  const image = bodyHeight < 36 ? litMicroLodAssets[art.name] || microLodAssets[art.name] || fullImage
    : bodyHeight < 90 ? litLodAssets[art.name] || lodAssets[art.name] || fullImage : fullImage;
  if (!image) return drawVehicleFallback(enemy, screen, baseline, height, clock);
  const layout = vehicleArtLayout(enemy.type, screen.x, baseline, height, image.width, image.height, vehicleArtScratch);
  const health = clamp(enemy.hp / Math.max(1, enemy.maxHp), 0, 1);
  const alpha = ctx.globalAlpha;
  if (enemy.dead) ctx.globalAlpha *= clamp(enemy.deathLife / .28, 0, 1);
  // Ground contact does not move with suspension bob.
  if (!enemy.dead) {
    ctx.fillStyle = 'rgba(14,18,22,.4)';
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y + 2, height * (enemy.type === 'transport' ? .372 : .3), height * .048, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const sprite = enemy.dead ? vehicleWreckSprites.get(image) || image : image;
  ctx.drawImage(sprite, layout.x, layout.y, layout.width, layout.height);
  if (!enemy.dead) {
    const overlay = (name, amount) => {
      const mask = actorMask(image, name);
      if (!mask) return;
      ctx.globalAlpha = alpha * amount;
      ctx.drawImage(mask, layout.x, layout.y, layout.width, layout.height);
    };
    if (enemy.charmed) overlay('charm', .24 + .08 * Math.sin(clock * 4.1 + enemy.bob));
    if ((enemy.haltUntil || 0) > simulationTime) overlay('halt', .38);
    else if ((enemy.chillUntil || 0) > simulationTime) overlay('chill', .27);
    if (enemy.hitFlash > 0) overlay('hit', clamp(enemy.hitFlash / .08, 0, 1) * .4);
    ctx.globalAlpha = alpha;
  }
  const weapon = vehicleWeaponGeometry(enemy.type, screen.x, baseline, height, enemy.charmed, vehicleWeaponScratch);
  if (weapon.active) {
    // A raised collar and offset contact shadow make the forward barrel sit
    // above the cab/hood, rather than looking like a line through the body.
    const drop = Math.max(.5, height * .012);
    ctx.strokeStyle = 'rgba(8,14,19,.56)'; ctx.lineWidth = weapon.width * 1.65;
    ctx.beginPath(); ctx.moveTo(weapon.baseX + drop, weapon.baseY + drop); ctx.lineTo(weapon.tipX + drop, weapon.tipY + drop); ctx.stroke();
    ctx.fillStyle = enemy.dead ? '#252c30' : '#303a41';
    ctx.beginPath(); ctx.ellipse(weapon.baseX, weapon.baseY, height * .046, height * .024, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = enemy.dead ? '#252c30' : '#18242d'; ctx.lineWidth = weapon.width * 1.35;
    ctx.beginPath(); ctx.moveTo(weapon.baseX, weapon.baseY); ctx.lineTo(weapon.tipX, weapon.tipY); ctx.stroke();
    ctx.strokeStyle = enemy.dead ? '#485055' : enemy.charmed ? '#8ee3ae' : '#aeb9bd'; ctx.lineWidth = weapon.width * .46;
    ctx.beginPath(); ctx.moveTo(weapon.baseX - weapon.width * .16, weapon.baseY); ctx.lineTo(weapon.tipX - weapon.width * .16, weapon.tipY); ctx.stroke();
    ctx.fillStyle = enemy.dead ? '#171e24' : enemy.charmed ? '#5bc48b' : '#26333b';
    ctx.beginPath(); ctx.ellipse(weapon.baseX, weapon.baseY, height * .027, height * .015, 0, 0, Math.PI * 2); ctx.fill();
    if (!enemy.charmed && height > 20) {
      // Looking straight into it: a steel ring around a dark bore.
      ctx.fillStyle = enemy.dead ? '#3a4146' : '#7d8a91';
      ctx.beginPath(); ctx.arc(weapon.tipX, weapon.tipY, weapon.width * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0a0f13';
      ctx.beginPath(); ctx.arc(weapon.tipX, weapon.tipY, weapon.width * .62, 0, Math.PI * 2); ctx.fill();
    }
  }
  const h = height * (enemy.type === 'transport' ? .5 : .4), w = height * (enemy.type === 'transport' ? .62 : .5);
  const hullTop = baseline - h;
  if (health < .5 || enemy.dead) {
    const pulse = .5 + .5 * Math.sin(clock * 6 + enemy.bob);
    ctx.fillStyle = `rgba(60,64,68,${.3 + .2 * pulse})`;
    ctx.beginPath(); ctx.arc(screen.x + w * .18, hullTop - h * (.12 + .1 * pulse), h * (.16 + .06 * pulse), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(screen.x - w * .12, hullTop - h * (.22 + .12 * pulse), h * (.12 + .05 * pulse), 0, Math.PI * 2); ctx.fill();
  }
  if (health < .25 || enemy.dead) {
    const flick = .6 + .4 * Math.sin(clock * 17 + enemy.bob * 2);
    ctx.fillStyle = `rgba(255,${Math.round(120 + 60 * flick)},40,${.5 + .3 * flick})`;
    ctx.beginPath(); ctx.arc(screen.x, hullTop + h * .1, h * .16 * flick, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = alpha;
}

function drawVehicleFallback(enemy, screen, baseline, height, clock) {
  const isCarrier = enemy.type === 'transport';
  const w = height * (isCarrier ? .62 : .5);
  const h = height * (isCarrier ? .5 : .4);
  const x = screen.x;
  const yb = baseline;
  const health = clamp(enemy.hp / Math.max(1, enemy.maxHp), 0, 1);
  const dead = enemy.dead;
  if (dead) {
    ctx.save();
    ctx.globalAlpha *= clamp(enemy.deathLife / .28, 0, 1);
  }
  // footprint shadow
  if (!dead) {
    ctx.fillStyle = 'rgba(14,18,22,.4)';
    ctx.beginPath();
    ctx.ellipse(x, screen.y + 2, w * .6, height * .048, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // wheels: four dark drums, slightly squashed, hint of rotation from the bob
  ctx.fillStyle = '#14191d';
  const roll = Math.sin(clock * 10 + enemy.bob) * h * .02;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(x + side * w * .4, yb - h * .05 + roll * side, w * .13, h * .17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + side * w * .17, yb - h * .03 - roll * side, w * .11, h * .15, 0, 0, Math.PI * 2); ctx.fill();
  }
  // hull + front plate facing the line
  const hullTop = yb - h;
  ctx.save();
  ctx.beginPath();
  const body = vehicleCollisionModel(enemy.type);
  for (const polygon of body.polygons) {
    for (let i = 0; i < polygon.vertices.length; i++) {
      const point = polygon.vertices[i];
      const px = x + point.x * height, py = yb + (point.y + body.centerY) * height;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  ctx.clip();
  ctx.fillStyle = dead ? '#2c2c28' : isCarrier ? '#49523f' : '#5c5040';
  ctx.fillRect(x - w / 2, hullTop, w, h * .86);
  ctx.fillStyle = dead ? '#33332e' : isCarrier ? '#566048' : '#6b5d48';
  ctx.fillRect(x - w / 2, yb - h * .3, w, h * .3);
  // slab seams on the carrier's armor
  if (isCarrier && height > 16) {
    ctx.strokeStyle = 'rgba(18,22,18,.55)';
    ctx.lineWidth = 1;
    for (const fx of [-.25, 0, .25]) {
      ctx.beginPath(); ctx.moveTo(x + fx * w, hullTop + h * .04); ctx.lineTo(x + fx * w, yb - h * .32); ctx.stroke();
    }
  }
  // cab window band (far edge)
  ctx.fillStyle = dead ? '#101315' : '#1f262c';
  ctx.fillRect(x - w * .32, hullTop + h * .07, w * .64, h * .15);
  // headlamps glaring down-lane at the squad
  if (!dead) {
    ctx.fillStyle = '#ffb03c';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(x + side * w * .33, yb - h * .13, Math.max(1.2, height * .02), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  // Converted vehicles visibly reverse their weapon toward the opposing ranks.
  // The exact tip is shared with enemyMuzzle, including the vehicle's bob.
  if (!isCarrier) {
    ctx.strokeStyle = enemy.charmed ? '#63c58c' : '#20262b';
    ctx.lineWidth = Math.max(1.6, height * .032);
    ctx.beginPath(); ctx.moveTo(x, hullTop + h * .12); ctx.lineTo(x, yb + height * enemyMuzzleAnchor('technical', 0, enemy.charmed).y); ctx.stroke();
  } else if (enemy.charmed) {
    ctx.fillStyle = '#243a30';
    ctx.fillRect(x-w*.11,hullTop+h*.08,w*.22,h*.19);
    ctx.strokeStyle = '#63c58c';
    ctx.lineWidth = Math.max(1.6,height*.032);
    ctx.beginPath();ctx.moveTo(x,hullTop+h*.12);ctx.lineTo(x,yb-height*.62);ctx.stroke();
    ctx.fillStyle = '#a6ffb6';
    ctx.beginPath();ctx.arc(x,hullTop+h*.18,Math.max(1,height*.018),0,Math.PI*2);ctx.fill();
  }
  // damage states: smoke past half, flame past quarter - the melt reads.
  if ((health < .5 || dead)) {
    const pulse = .5 + .5 * Math.sin(clock * 6 + enemy.bob);
    ctx.fillStyle = `rgba(60,64,68,${.3 + .2 * pulse})`;
    ctx.beginPath(); ctx.arc(x + w * .18, hullTop - h * (.12 + .1 * pulse), h * (.16 + .06 * pulse), 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x - w * .12, hullTop - h * (.22 + .12 * pulse), h * (.12 + .05 * pulse), 0, Math.PI * 2); ctx.fill();
  }
  if ((health < .25 || dead)) {
    const flick = .6 + .4 * Math.sin(clock * 17 + enemy.bob * 2);
    ctx.fillStyle = `rgba(255,${Math.round(120 + 60 * flick)},40,${.5 + .3 * flick})`;
    ctx.beginPath(); ctx.arc(x, hullTop + h * .1, h * .16 * flick, 0, Math.PI * 2); ctx.fill();
  }
  if (dead) ctx.restore();
}

function drawEnemy(enemy) {
  const y = lerp(enemy.previousY ?? enemy.y, enemy.y, renderAlpha);
  const horizonAlpha = Math.max(enemyOpacity(y), enemy.deathAudit?.alpha ?? 0);
  if (horizonAlpha === 0) return;
  const x = lerp(enemy.previousX ?? enemy.x, enemy.x, renderAlpha);
  const screen = projectToScreen(x, y, projectionScratchA);
  const height = enemyHeightAt(y, enemy.type);
  if (!screen.visible || height < .65) return;
  const clock = state === GAME_STATE.BOSS ? run.bossTime : run.waveTime;
  const bob = Math.sin(clock * 8 + enemy.bob) * height * .006;
  const baseline = screen.y + bob;
  if (!enemy.dead) {
    const hull = enemyHull(enemy.type), shape = enemy.drawVisibilityShape || (enemy.drawVisibilityShape = {});
    shape.x = screen.x + hull.x * height;shape.y = baseline + hull.y * height;
    shape.radiusX = hull.radiusX * height;shape.radiusY = hull.radiusY * height;
    const visibility = enemy.drawVisibility = measureEnemyVisibility(sceneProjection, shape, horizonAlpha, visibilityOccluders, enemy.drawVisibility || {});
    if (!visibility.visible) return;
    recordEnemyDraw(enemy, visibility, simulationTime, frameCounter);
  }
  const fade = enemy.dead ? clamp(enemy.deathLife / .28, 0, 1) : 1;
  const imageName = enemySpriteName(enemy);
  const fullImage = litAssets[imageName] || runtimeAssets[imageName];
  const baseImage = height < 36
    ? litMicroLodAssets[imageName] || microLodAssets[imageName] || fullImage
    : height < 75 ? litLodAssets[imageName] || lodAssets[imageName] || fullImage : fullImage;
  const image = enemyIdentity(baseImage, enemy.type, enemy.reflectedOnce);
  const horizonFaded = horizonAlpha < .999;
  if (horizonFaded) {
    ctx.save();
    ctx.globalAlpha *= horizonAlpha;
  }
  if (enemy.type === 'transport' || enemy.type === 'technical') {
    drawVehicle(enemy, screen, baseline, height, clock);
  } else if (!enemy.dead && image) {
    if (height > (plainDraw ? 40 : 23) && !drawActorShadow(ctx, image, screen.x, screen.y, height,
      sceneProjection.centerX - roadHalfWidth(y), sceneProjection.centerX + roadHalfWidth(y))) {
      ctx.fillStyle = 'rgba(14,18,22,.34)';
      ctx.beginPath();
      ctx.ellipse(screen.x, screen.y + 2, height * .19, height * .042, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSprite(image, screen.x, baseline, height);
    if (enemy.type === 'sapper') {
      // Pulsing fuse charge on the back - reads as "shoot me first".
      const pulse = .5 + .5 * Math.sin(clock * 9 + enemy.bob);
      ctx.fillStyle = `rgba(255,${Math.round(140 + 60 * pulse)},54,${.75 + .25 * pulse})`;
      ctx.beginPath();
      ctx.arc(screen.x + height * .16, baseline - height * .5, height * (.055 + .02 * pulse), 0, Math.PI * 2);
      ctx.fill();
    }
    if (enemy.type === 'warden' && height > 14) {
      // Support aura shimmer: the cyan ring marks the damage-reduction field
      // allies inside it enjoy until the warden drops.
      const pulse = .5 + .5 * Math.sin(clock * 3.2 + enemy.bob);
      const rx = height * (enemy.auraRadiusX ? .62 : .48);
      ctx.strokeStyle = `rgba(125,232,255,${.22 + .18 * pulse})`;
      ctx.lineWidth = Math.max(1, height * .016);
      ctx.beginPath();
      ctx.ellipse(screen.x, baseline - height * .4, rx, height * .46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const baseAlpha = ctx.globalAlpha;
    const overlay = (name, alpha) => {
      const mask = actorMask(image, name);
      if (!mask) return;
      ctx.globalAlpha = baseAlpha * alpha;
      drawSprite(mask, screen.x, baseline, height);
    };
    if (enemy.charmed) {
      const pulse = .5 + .5 * Math.sin(clock * 4.1 + enemy.bob);
      overlay('charm', .22 + .1 * pulse);
      ctx.globalAlpha = baseAlpha;
      ctx.strokeStyle = '#8aff9b';
      ctx.lineWidth = Math.max(1.2, height * .022);
      ctx.beginPath();
      ctx.moveTo(screen.x - height * .11, baseline - height * 1.02);
      ctx.lineTo(screen.x, baseline - height * 1.14);
      ctx.lineTo(screen.x + height * .11, baseline - height * 1.02);
      ctx.stroke();
    }
    if ((enemy.haltUntil || 0) > simulationTime) overlay('halt', .38);
    else if ((enemy.chillUntil || 0) > simulationTime) overlay('chill', .27);
    if (enemy.hitFlash > 0) overlay('hit', clamp(enemy.hitFlash / .08, 0, 1) * .34);
    ctx.globalAlpha = baseAlpha;
  } else {
    ctx.save();
    if (enemy.dead && enemy.instantSplitDeath) {
      const deathLife = Math.min(.24, enemy.deathLife + (1 - renderAlpha) * SIM_STEP);
      const pose = splitDeathPose(enemy, sceneProjection, {x:screen.x,y:baseline}, height, image ? image.width / image.height : .55,
        enemy.splitDeathPose || (enemy.splitDeathPose = {}), deathLife);
      const opacity = ctx.globalAlpha;
      if (pose.traceAlpha > 0) {
        ctx.globalAlpha = opacity * pose.traceAlpha;
        ctx.strokeStyle = enemy.splitSource === 'transport' ? '#ffd09a' : '#e9b0ff';
        ctx.lineWidth = Math.max(.75, height * .018);
        ctx.beginPath();
        ctx.moveTo(pose.traceFromX, pose.traceFromY);
        ctx.lineTo(pose.traceToX, pose.traceToY);
        ctx.stroke();
      }
      if (pose.impactAlpha > 0 && Number.isFinite(enemy.deathContactX) && Number.isFinite(enemy.deathContactY)) {
        const contact = projectToScreen(enemy.deathContactX, enemy.deathContactY, projectionScratchB);
        const diameter = Math.max(3, height * .24);
        ctx.globalAlpha = opacity * pose.impactAlpha;
        ctx.drawImage(getMuzzleGlow(), contact.x - diameter / 2, contact.y - diameter / 2, diameter, diameter);
      }
      ctx.globalAlpha = opacity * pose.opacity;
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.rotation);
    } else {
      ctx.globalAlpha *= enemy.dead ? Math.min(1, fade * 2.2) : fade;
      // Hit from the front, a body goes over backwards: it shortens onto the road
      // and keeps its colour until it is down.
      ctx.translate(screen.x, baseline);
      if (enemy.dead) {
        ctx.rotate((1 - fade) * (enemy.x >= 0 ? .34 : -.34));
        ctx.scale(1, 1 - .58 * (1 - fade) * (2 - (1 - fade)));
      }
    }
    if (image) drawSprite(image, 0, 0, height);
    else drawEnemyCombatant(ctx, enemy, { x: 0, y: 0 }, height, clock);
    ctx.restore();
  }
  // An untouched distant shield needs no bar: thirty of them made a cyan smear
  // across the front rank on phones. It appears on damage or at close range.
  if (!enemy.dead && (enemy.showBar || enemy.hp < enemy.maxHp || (enemy.shield > 0 && (enemy.shield < enemy.maxShield || height >= 60)))) {
    const width = height * (enemy.elite ? .78 : .52);
    const vehicleArt = vehicleArtDefinition(enemy.type);
    const barY = vehicleArt ? baseline + height * (vehicleArt.top - .06) : screen.y - height * 1.02;
    ctx.fillStyle = 'rgba(17,18,22,.7)';
    ctx.fillRect(screen.x - width / 2, barY, width, height * .045);
    ctx.fillStyle = enemy.elite ? '#ffc54a' : enemy.shield > 0 ? '#5de4ff' : '#ff6758';
    const total = enemy.maxHp + enemy.maxShield;
    ctx.fillRect(screen.x - width / 2, barY, width * clamp((enemy.hp + enemy.shield) / total, 0, 1), height * .045);
    if (enemy.elite && height > 22) {
      ctx.font = `950 ${Math.max(8, height * .075)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,16,14,.75)';
      ctx.fillText(enemy.eliteName, screen.x + 1, barY - height * .05 + 1);
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(enemy.eliteName, screen.x, barY - height * .05);
      ctx.textAlign = 'left';
    }
  }
  if (!enemy.dead && enemy.shotFlash > 0) {
    const muzzle = enemyMuzzle(enemy,y,x);
    ctx.fillStyle = enemy.charmed ? '#a6ffb6' : '#fff0a1';
    ctx.beginPath();
    ctx.arc(muzzle.screenX, muzzle.screenY, height * .04, 0, Math.PI * 2);
    ctx.fill();
  }
  if (horizonFaded) ctx.restore();
}

function drawBossRig(image, height, liftL, liftR, strideAmp, target = ctx) {
  const bw = image.width, bh = image.height;
  const width = height * bw / bh;
  target.drawImage(image, 0, 0, bw, bh * .8, -width / 2, -height, width, height * .8);
  const bootLift = height * .016 * strideAmp;
  const bootSpread = height * .007 * strideAmp;
  target.drawImage(image, 0, bh * .78, bw * .5, bh * .22,
    -width / 2 - liftL * bootSpread, -height * .22 - liftL * bootLift, width * .5, height * .22);
  target.drawImage(image, bw * .5, bh * .78, bw * .5, bh * .22,
    liftR * bootSpread, -height * .22 - liftR * bootLift, width * .5, height * .22);
}

function bossRenderImage(height, key = 'boss') {
  return height < 210
    ? (height < 100 ? litMicroLodAssets[key] || microLodAssets[key] : null) || litLodAssets[key] || lodAssets[key] || litAssets[key] || runtimeAssets[key]
    : litAssets[key] || runtimeAssets[key];
}

function drawBoss() {
  const boss = run.boss;
  if (!boss) return;
  const y = lerp(boss.previousY ?? boss.y, boss.y, renderAlpha);
  const x = lerp(boss.previousX ?? boss.x, boss.x, renderAlpha);
  const pose = bossPose(boss, y, x, renderAlpha);
  const { screen, height, bob, sway, lean, liftL, liftR, strideAmp } = pose;
  if (!screen.visible || height < 1) return;
  const bossImage = bossRenderImage(height, pose.rig?.asset);
  if (bossImage) {
    ctx.save();
    ctx.globalAlpha *= horizonFade(sceneProjection, y);
    const baseAlpha = ctx.globalAlpha;
    if (!drawActorShadow(ctx, bossImage, screen.x, screen.y, height,
      sceneProjection.centerX - roadHalfWidth(y), sceneProjection.centerX + roadHalfWidth(y))) {
      ctx.fillStyle = 'rgba(20,22,25,.3)';
      ctx.beginPath();
      ctx.ellipse(screen.x, screen.y + 4, height * .31, height * .065, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(screen.x + sway, screen.y + bob);
    if (Math.abs(lean) > .001) ctx.rotate(lean);
    // Phase heat is baked into the actual armor. It cannot wash over nearby
    // troops or turn the surrounding air into a large translucent ellipse.
    const phaseImage = bossPhaseSprites.get(bossImage)?.[boss.phase - 1] || bossImage;
    if (pose.rig) drawArticulatedBoss(ctx, phaseImage, pose); else drawBossRig(phaseImage, height, liftL, liftR, strideAmp);
    if (boss.hitFlash > 0) {
      const mask = actorMask(bossImage, BOSS_IMPACT_MASK);
      if (mask) {
        ctx.globalAlpha = baseAlpha * bossImpactAlpha(boss.hitFlash);
        if (pose.rig) drawArticulatedBoss(ctx, mask, pose); else drawBossRig(mask, height, liftL, liftR, strideAmp);
      }
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha *= horizonFade(sceneProjection, y);
    drawBossCombatant(ctx, screen, height, boss.hitFlash, run.bossTime);
    ctx.restore();
  }
  if (boss.weak) drawWeakSpot(boss, pose, x, y);
  const armed = run.telegraphs.some(warning => !warning.fired && !warning.dead && warning.source === boss);
  if (armed || boss.shotFlash > 0) {
    const glow = getMuzzleGlow();
    const firing = boss.shotFlash > 0;
    const pulse = .65 + .2 * Math.sin(simulationTime * 14);
    const radius = height * (firing ? .13 : .10);
    ctx.save();
    ctx.globalAlpha = firing ? clamp(boss.shotFlash / .12, 0, 1) : pulse;
    // The glow and damaging shell use the same measured, asymmetric anchors,
    // transformed by the same body lean and marching pose.
    for (const side of [-1, 1]) {
      const muzzle = bossMuzzle(boss, side, pose, x, y);
      ctx.drawImage(glow, muzzle.screenX - radius, muzzle.screenY - radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }
}

// A cold blue light: the one colour on the bridge that says "shoot here". The
// ring closes in as the time runs out, so it is also the clock.
function drawWeakSpot(boss, pose, x, y) {
  const weak = boss.weak, spot = spriteMuzzle(sceneProjection, x, y, pose.height, weak.spot.x, weak.spot.y, pose);
  const left = clamp(weak.life / weak.maxLife, 0, 1), size = pose.height * weak.size;
  const glow = fxSprite('weak-glow', 64, target => {
    const light = target.createRadialGradient(32, 32, 1, 32, 32, 31);
    light.addColorStop(0, 'rgba(255,255,255,.95)'); light.addColorStop(.16, 'rgba(150,244,255,.7)'); light.addColorStop(.5, 'rgba(70,205,255,.28)'); light.addColorStop(1, 'rgba(40,180,255,0)');
    target.fillStyle = light; target.fillRect(0, 0, 64, 64);
  });
  const beat = REDUCED_MOTION ? 0 : Math.sin(simulationTime * 11) * .12, reach = size * (1.7 + beat + (weak.flash > 0 ? .8 : 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, left * 5);
  ctx.drawImage(glow, spot.screenX - reach, spot.screenY - reach, reach * 2, reach * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'round';
  for (const [colour, width] of [['rgba(3,28,44,.75)', 5], ['#a9f6ff', 2.4]]) {
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.beginPath(); ctx.arc(spot.screenX, spot.screenY, size * (.62 + left * .75), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// Where to stand: the strip of road from which rounds reach the open spot.
function drawWeakLane() {
  const boss = run.boss;
  if (!boss?.weak) return;
  const x = weakSpotX(boss), lit = Math.abs(run.player.x - x) <= WEAK_REACH;
  // Red always reads as red: over a marked lane only the outline of the strip stays.
  const danger = run.telegraphs.some(mark => { const lane = laneBounds(mark.lane, 0); return lane.min < x + WEAK_REACH && lane.max > x - WEAK_REACH; });
  const alpha = Math.min(1, boss.weak.life / boss.weak.maxLife * 5);
  const near = .985, far = Math.min(near - .05, boss.y + .03);
  const nearLeft = worldToScreen(x - WEAK_REACH, near), nearRight = worldToScreen(x + WEAK_REACH, near);
  const farLeft = worldToScreen(x - WEAK_REACH, far), farRight = worldToScreen(x + WEAK_REACH, far);
  ctx.save();
  ctx.globalAlpha = alpha * (danger ? 0 : lit ? .3 : .18);
  ctx.fillStyle = '#4fe3ff';
  ctx.beginPath(); ctx.moveTo(farLeft.x, farLeft.y); ctx.lineTo(farRight.x, farRight.y); ctx.lineTo(nearRight.x, nearRight.y); ctx.lineTo(nearLeft.x, nearLeft.y); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = alpha * (lit ? .95 : .6);
  ctx.strokeStyle = '#9df4ff'; ctx.lineWidth = lit ? 3 : 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(farLeft.x, farLeft.y); ctx.lineTo(nearLeft.x, nearLeft.y); ctx.moveTo(farRight.x, farRight.y); ctx.lineTo(nearRight.x, nearRight.y); ctx.stroke();
  ctx.restore();
}

function drawEnemies() {
  for (const actor of orderActors(run.enemies, run.boss, renderAlpha, actorDrawOrder)) {
    if (actor === run.boss) drawBoss(); else drawEnemy(actor);
  }
}

function drawDecals() {
  if (!run.decals || !run.decals.length) return;
  for (const decal of run.decals) {
    const screen = projectToScreen(decal.x, decal.y, projectionScratchA);
    if (!screen.visible) continue;
    const t = decal.life / decal.maxLife;
    ctx.globalAlpha = .22 * t * t * horizonFade(sceneProjection, decal.y);
    ctx.fillStyle = '#0c0a09';
    const rx = projectedPixels(sceneProjection, decal.y, decal.r);
    ctx.beginPath();
    ctx.ellipse(screen.x, screen.y, rx, rx * .42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTelegraphs(foreground = false) {
  for (const warning of run.telegraphs) {
    const bounds = laneBounds(warning.lane, WARNING_LANE_INSET);
    const farLeft = worldToScreen(bounds.min, Math.max(.1, warning.source?.y || .17));
    const farRight = worldToScreen(bounds.max, Math.max(.1, warning.source?.y || .17));
    const nearLeft = worldToScreen(bounds.min, .99);
    const nearRight = worldToScreen(bounds.max, .99);
    const urgency = clamp(1 - warning.time / warning.maxTime, 0, 1);
    ctx.save();
    // Keep the warned lane visible continuously; the wash strengthens and the
    // chevrons move faster as the shot approaches instead of strobing.
    const imminent = warning.time <= Math.min(.3, warning.maxTime * .34);
    if (!foreground) {
      ctx.globalCompositeOperation = 'lighten';
      ctx.globalAlpha = .24 + urgency * .34;
      ctx.fillStyle = '#ff3f38';
      ctx.beginPath();
      ctx.moveTo(farLeft.x, farLeft.y);
      ctx.lineTo(farRight.x, farRight.y);
      ctx.lineTo(nearRight.x, nearRight.y);
      ctx.lineTo(nearLeft.x, nearLeft.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }
    // Lane edge rails: the warning owns the whole lane silhouette, not just a
    // centre stripe, so it reads at a glance even in a crowded fight.
    ctx.globalAlpha = .78 + urgency * .18;
    ctx.strokeStyle = '#ff5347';
    ctx.lineWidth = Math.max(1.2, projectedPixels(sceneProjection, .55, 3.4));
    ctx.beginPath();
    ctx.moveTo(farLeft.x, farLeft.y);
    ctx.lineTo(nearLeft.x, nearLeft.y);
    ctx.moveTo(farRight.x, farRight.y);
    ctx.lineTo(nearRight.x, nearRight.y);
    ctx.stroke();
    // Chevron volley marching down the lane toward the squad: direction and
    // imminence in one read, replacing the faint dashed centre line.
    const farCx = (farLeft.x + farRight.x) / 2;
    const nearCx = (nearLeft.x + nearRight.x) / 2;
    const laneLen = Math.hypot(nearCx - farCx, nearLeft.y - farLeft.y);
    const ux = (nearCx - farCx) / Math.max(1, laneLen);
    const uy = (nearLeft.y - farLeft.y) / Math.max(1, laneLen);
    const px = -uy;
    const py = ux;
    const chevrons = 5;
    const march = REDUCED_MOTION ? 0 : (ambientTime * (imminent ? 2.6 : 1.15)) % 1;
    ctx.lineCap = 'round';
    for (let c = 0; c < chevrons; c += 1) {
      const t = ((c + march) / chevrons) * .92 + .05;
      const cx = lerp(farCx, nearCx, t);
      const cy = lerp(farLeft.y, nearLeft.y, t);
      const depth = lerp(.17, .99, t);
      const arm = Math.max(4, projectedPixels(sceneProjection, depth, 20));
      const width = Math.max(1.6, projectedPixels(sceneProjection, depth, 4.6));
      ctx.beginPath();
      ctx.moveTo(cx - px * arm - ux * arm * .72, cy - py * arm - uy * arm * .72);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + px * arm - ux * arm * .72, cy + py * arm - uy * arm * .72);
      ctx.strokeStyle = '#3a1914';
      ctx.lineWidth = width + 2;
      ctx.stroke();
      ctx.strokeStyle = '#ffe16a';
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
  }
}

const bulletRenderScratch = { head: {}, tail: {} };
function drawEnemyBullets() {
  ctx.save();
  ctx.lineCap = 'round';
  for (const bullet of run.enemyBullets) {
    if (bullet.dead) continue;
    const geometry = projectileRenderGeometry(sceneProjection, bullet, renderAlpha, bulletRenderScratch);
    const { head, tail, radius } = geometry;
    // A near miss has no further collision. Let it dissipate instead of
    // showing an intact damaging core reappear behind the formation.
    const missed = bullet.collisionResolved && geometry.y >= SQUAD_INTERCEPT_Y;
    const opacity = missed ? .85 * (1 - entryOpacity(geometry.y, SQUAD_INTERCEPT_Y, .965)) : 1;
    if (!head.visible || opacity <= 0) continue;
    // Only the opaque core is a gameplay object. Its transverse size is the
    // same radius used at the squad's interception line. Exhaust is faint.
    ctx.globalAlpha = .22 * opacity;
    ctx.strokeStyle = bullet.color || '#ff6b3b';
    ctx.lineWidth = Math.max(.7, radius * 1.3);
    ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); ctx.stroke();
    if (missed) continue; // Only a fading trail passes the squad line after a miss.
    ctx.globalAlpha = opacity;
    ctx.fillStyle = bullet.kind === 'hazard' ? '#ff6049' : '#ff8663';
    ctx.beginPath(); ctx.arc(head.x, head.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6d251a'; ctx.lineWidth = Math.max(.6, radius * .13); ctx.stroke();
    const sprite = bullet.kind === 'reflect' ? runtimeAssets.reflectedShot
      : bullet.kind === 'hazard' || bullet.kind === 'lane' ? runtimeAssets.hostileShell : null;
    if (!drawHostileShotCore(ctx, geometry, sprite)) {
      ctx.fillStyle = '#fff4ca';
      ctx.beginPath(); ctx.arc(head.x - radius * .16, head.y - radius * .19, radius * .38, 0, Math.PI * 2); ctx.fill();
    }
    // Hazard shells have a distinct ring, independent of colour perception.
    if (bullet.kind === 'hazard') {
      ctx.strokeStyle = '#ffed9d'; ctx.lineWidth = Math.max(.6, radius * .12);
      ctx.beginPath(); ctx.arc(head.x, head.y, radius * .72, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}

// Reuse depth groups so every projectile is visited once for grouping and
// once for drawing, instead of scanning the entire array for each depth band.
const playerBulletGroupsPerBand = PLAYER_PROJECTILE_TINTS.length * 2;
const playerBulletDrawGroups = Array.from({ length: 8 * playerBulletGroupsPerBand }, () => []);
// One reusable record per admitted physical projectile. The later core and
// Ordnance glint passes use precisely the same projection as the trail pass.
const playerBulletDrawGeometry = [];
function drawPlayerBullets() {
  for (const group of playerBulletDrawGroups) group.length = 0;
  for (const bullet of run.bullets) {
    if (bullet.dead) continue;
    const y = lerp(bullet.previousY, bullet.y, renderAlpha);
    if (y <= -.1 || y >= 1.08) continue;
    const band = clamp(Math.floor(y * 8), 0, 7);
    const kindOffset = bullet.kind === 'ordnance' ? PLAYER_PROJECTILE_TINTS.length : 0;
    playerBulletDrawGroups[band * playerBulletGroupsPerBand + kindOffset + playerProjectileTintIndex(bullet)].push(bullet);
  }
  ctx.save();
  ctx.lineCap = 'round';
  // Frenzy fire burns electric blue, a colour no enemy shot uses.
  const hot = run.frenzyTimer > 0;
  const crowded = run.bullets.length > 260;
  let geometryCount = 0;
  for (let index = 0; index < playerBulletDrawGroups.length; index += 1) {
    const group = playerBulletDrawGroups[index];
    if (!group.length) continue;
    const visualGroup = index % playerBulletGroupsPerBand;
    const ordnance = visualGroup >= PLAYER_PROJECTILE_TINTS.length;
    const tint = PLAYER_PROJECTILE_TINTS[visualGroup % PLAYER_PROJECTILE_TINTS.length];
    // One baked streak per colour, glow and hot centre together, stretched along
    // each round's own path. Stamping it costs less than stroking two paths.
    const colour = visualGroup % PLAYER_PROJECTILE_TINTS.length;
    const streak = fxSprite(hot ? 'tracer-hot' : `tracer-${colour}`, 64, target => paintTracer(target, 64,
      hot ? '#e2fbff' : PLAYER_TRACER_CORES[colour], hot ? '#1f8dff' : PLAYER_TRACER_GLOWS[colour]));
    ctx.globalCompositeOperation = 'lighter';
    const bandHalf = roadHalfWidth((Math.floor(index / playerBulletGroupsPerBand) + .5) / 8);
    const glowHalf = Math.max(2.8, bandHalf * (ordnance ? .03 : .019)) * (hot ? 1.45 : 1) * .75;
    const groupStart = geometryCount;
    // With hundreds of rounds in the air the far ones are a few pixels each. One
    // path for a whole band, stroked twice, looks the same and costs a fraction.
    const batched = crowded && !ordnance && index < playerBulletGroupsPerBand * 5;
    if (batched) { ctx.beginPath(); ctx.lineCap = 'butt'; }
    for (const bullet of group) {
      const record = (playerBulletDrawGeometry[geometryCount] ??= { head: {}, tail: {} });
      geometryCount += 1;
      const { head, tail } = projectileRenderGeometry(sceneProjection, bullet, renderAlpha, record);
      if (!head.visible) continue;
      const length = Math.hypot(head.x - tail.x, head.y - tail.y);
      if (length < .5) continue;
      if (batched) { ctx.moveTo(tail.x, tail.y); ctx.lineTo(head.x, head.y); continue; }
      const ux = (head.x - tail.x) / length, uy = (head.y - tail.y) / length;
      // The streak's own axis is up; turn it onto the flight path without a save and restore.
      ctx.setTransform(-uy * DPR, ux * DPR, -ux * DPR, -uy * DPR, head.x * DPR, head.y * DPR);
      ctx.drawImage(streak, -glowHalf, -glowHalf, glowHalf * 2, length + glowHalf * 2);
    }
    if (batched) {
      ctx.globalAlpha = hot ? .7 : .5; ctx.lineWidth = glowHalf * (hot ? .95 : .62);
      ctx.strokeStyle = hot ? '#1f8dff' : PLAYER_TRACER_GLOWS[colour]; ctx.stroke();
      ctx.globalAlpha = hot ? .85 : .8; ctx.lineWidth = glowHalf * (hot ? .42 : .26);
      ctx.strokeStyle = hot ? '#bfeeff' : PLAYER_TRACER_CORES[colour]; ctx.stroke();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round';
      continue;
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    if ((plainDraw || (hot && crowded)) && !ordnance) continue;
    ctx.fillStyle = hot ? '#eaffff' : tint;
    ctx.beginPath();
    for (let i = groupStart; i < geometryCount; i += 1) {
      const { head, radius } = playerBulletDrawGeometry[i];
      if (!head.visible) continue;
      ctx.moveTo(head.x + radius, head.y); ctx.arc(head.x, head.y, radius, 0, Math.PI * 2);
    }
    ctx.fill();
    if (ordnance) {
      ctx.fillStyle = '#fff2b9'; ctx.beginPath();
      for (let i = groupStart; i < geometryCount; i += 1) {
        const { head, radius } = playerBulletDrawGeometry[i];
        if (!head.visible) continue;
        ctx.moveTo(head.x + radius * .45, head.y); ctx.arc(head.x, head.y, radius * .45, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  // Shock arcs: jagged lightning between the hit enemy and the arc target,
  // kept to a short life so the chain reads without lingering clutter.
  if (run.arcFlashes?.size) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = '#ffe98f';
    ctx.lineWidth = 2;
    for (const flash of run.arcFlashes.values()) {
      const a = projectToScreen(flash.x1, flash.y1, projectionScratchA);
      const b = projectToScreen(flash.x2, flash.y2, projectionScratchB);
      const jitter = Math.sin(flash.x1 * 91.7 + flash.y2 * 57.3 + flash.until * 431);
      const midX = (a.x + b.x) / 2 + jitter * 7;
      const midY = (a.y + b.y) / 2 + Math.sin(jitter * 13.1) * 5;
      ctx.globalAlpha = clamp((flash.until - simulationTime) / .12, 0, 1) * .9;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

let muzzleGlowSprite = null;
// Reuse bounded lookups and projected flash points instead of allocating Sets,
// Maps and duplicate muzzle projections on every draw. At most three slots per
// visible body are retained; only the barrels that fired are drawn.
const playerMuzzleSlots = [];
const playerMuzzlePoints = [];
function getMuzzleGlow() {
  if (muzzleGlowSprite) return muzzleGlowSprite;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,244,190,.95)');
  grad.addColorStop(.28, 'rgba(255,196,90,.5)');
  grad.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  muzzleGlowSprite = c;
  return c;
}

function drawPlayer() {
  if (run.player.troops <= 0) return;
  const slots = squadLogicalSlots();
  const veteranSlotsForDraw = veteranSlotSet(slots, run.player.veterans);
  playerMuzzleSlots.length = slots.length;
  playerMuzzleSlots.fill(null);
  playerMuzzlePoints.length = slots.length * 3;
  for (const point of playerMuzzlePoints) if (point) point.power = 0;
  for (const flash of run.muzzleFlashes) {
    if (flash.life > 0 && flash.slot < slots.length && veteranSlotsForDraw.has(flash.slot) === flash.veteran) playerMuzzleSlots[flash.slot] = flash;
  }
  // Additive pass first: deck light pools + muzzle glow halos sit UNDER the
  // soldier sprites so the flash lights the squad instead of covering it.
  // A crowd covers its own halos completely, so big squads skip them.
  if (run.muzzleFlashes.length) {
    const glow = getMuzzleGlow();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // One soft warm wash under the whole squad (not per-soldier pools, which
    // overlap into a heavy carpet), flickering with the strongest live flash.
    let squadPower = 0;
    let cx = 0, cy = 0, n = 0;
    for (const slot of slots) {
      const flash = playerMuzzleSlots[slot.index];
      const power = flash ? clamp(flash.life / MUZZLE_FLASH_LIFETIME, 0, 1) : 0;
      if (!power) continue;
      squadPower = Math.max(squadPower, power);
      const screen = projectToScreen(squadSlotWorldX(slot), slot.y, projectionScratchA);
      cx += screen.x; cy += screen.y; n += 1;
    }
    if (n && squadPower > 0) {
      cx /= n; cy /= n;
      const washR = Math.max(60, W * .16);
      // Scale the complete radial falloff into the ellipse. Clipping a circular
      // gradient at .42 of its radius left an opaque, hard-edged beige disk.
      ctx.globalAlpha = .14 * squadPower * (run.frenzyTimer > 0 ? 1.35 : 1);
      ctx.drawImage(glow, cx - washR, cy - washR * .42, washR * 2, washR * .84);
    }
    const haloed = slots.length <= 36 && !plainDraw;
    for (const slot of slots) {
      const flash = playerMuzzleSlots[slot.index];
      if (!flash) continue;
      const height = soldierHeightAt(slot.y) * (veteranSlotsForDraw.has(slot.index) ? VETERAN_SCALE : 1);
      for (let barrel = -1; barrel <= 1; barrel++) {
        const power = muzzleFlashPower(flash, barrel);
        if (!power) continue;
        const muzzle = squadMuzzle(slot, veteranSlotsForDraw.has(slot.index), barrel);
        const index = slot.index * 3 + barrel + 1;
        const point = playerMuzzlePoints[index] || (playerMuzzlePoints[index] = { x: 0, y: 0, power: 0 });
        point.x = muzzle.screenX; point.y = muzzle.screenY; point.power = power;
        // The same projected barrel point supplies the halo and bright core.
        if (!haloed) continue;
        const r = height * (run.frenzyTimer > 0 ? .34 : .24) * (0.7 + 0.3 * power);
        ctx.globalAlpha = .7 * power;
        ctx.drawImage(glow, point.x - r, point.y - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }
  const roleForSlot = createSquadRoleSelector(run);
  const track = trackSquad(squadTrack, run.player.troops, slots.length, simulationTime);
  const joining = joinScale(simulationTime - track.joinedAt, REDUCED_MOTION);
  const settling = settleSize(squadTrack, soldierHeightAt(1), simulationTime, REDUCED_MOTION);
  for (const slot of slots) {
    const worldX = squadSlotWorldX(slot);
    const screen = projectToScreen(worldX, slot.y, projectionScratchA);
    const veteran = veteranSlotsForDraw.has(slot.index);
    const height = soldierHeightAt(slot.y) * (veteran ? VETERAN_SCALE : 1) * settling * (slot.index >= track.joinedFrom ? joining : 1);
    const frame = squadAnimationFrame(slot);
    // Squad composition renders the build: each slot fields the soldier type of an
    // owned line, weighted by tier. Falls back to the rifleman sprite if a role
    // asset failed to load.
    const role = roleForSlot(slot.index);
    let imageName = `${role === 'rifleman' ? 'playerRun' : `playerRun${role[0].toUpperCase()}${role.slice(1)}`}${frame + 1}`;
    if (!runtimeAssets[imageName]) imageName = `playerRun${frame + 1}`;
    const image = height < 42
      ? litMicroLodAssets[imageName] || microLodAssets[imageName] || runtimeAssets[imageName]
      : height < 95 ? litLodAssets[imageName] || lodAssets[imageName] || runtimeAssets[imageName]
      : litAssets[imageName] || runtimeAssets[imageName];
    const shooting = Boolean(playerMuzzleSlots[slot.index]);
    const bob = Math.sin((run.waveTime + run.bossTime) * 10.5 + slot.phase) * height * .016;
    if (image) {
      const baseline = screen.y + bob + (shooting ? height * .012 : 0);
      const lean = run.player._visualLean || 0;
      if (height > (plainDraw ? 40 : 24) && !drawActorShadow(ctx, image, screen.x, screen.y, height,
        sceneProjection.centerX - roadHalfWidth(slot.y), sceneProjection.centerX + roadHalfWidth(slot.y))) {
        ctx.fillStyle = 'rgba(9,22,28,.34)';
        ctx.beginPath();
        ctx.ellipse(screen.x, screen.y + 2, height * .16, height * .038, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (Math.abs(lean) < .001) {
        drawSprite(image, screen.x, baseline, height);
      } else {
        ctx.save();
        ctx.translate(screen.x, baseline);
        ctx.rotate(lean);
        drawSprite(image, 0, 0, height);
        ctx.restore();
      }
    } else {
      const muzzlePose = { anchor: SQUAD_MUZZLE_ANCHORS[frame], bob: bob + (shooting ? height * .012 : 0), veteran };
      drawBlueSoldier(ctx, screen, height, run.waveTime + run.bossTime, slot.phase, shooting, run.player._visualLean || 0, false, muzzlePose);
    }
    if (veteran) {
      // Drawn close to its real size, so the chevrons stay clean in a big squad.
      const kitSize = height < 42 ? 64 : height < 95 ? 128 : 224;
      // Twin rifle, field pack and gold chevrons, one picture per marching frame.
      const kit = fxSprite(`veteran-kit-${squadLook}-${frame}-${kitSize}`, kitSize, target => paintVeteranKit(target, kitSize, RIFLE_FRAMES[frame], paintLook(runtimeAssets.veteranPack, LOOK_BY_ID[squadLook])));
      const size = height * 1.0, lean = run.player._visualLean || 0, baseline = screen.y + bob + (shooting ? height * .012 : 0);
      if (Math.abs(lean) < .001) ctx.drawImage(kit, screen.x - size / 2, baseline - size, size, size);
      else { ctx.save(); ctx.translate(screen.x, baseline); ctx.rotate(lean); ctx.drawImage(kit, -size / 2, -size, size, size); ctx.restore(); }
    }
    if (shooting) {
      // Draw in screen coordinates after restoring body lean. squadMuzzle has
      // already applied that lean, so moving and stationary cores agree.
      // A real star of flame per barrel, in front of the body. The old 4px dot
      // sat behind the next soldier, so only one flank appeared to be firing.
      const star = run.frenzyTimer > 0
        ? fxSprite('muzzle-star-hot', 64, target => paintStarburst(target, 64, { points: 6, inner: .13, outer: .48, core: '#ffffff', edge: '70,190,255' }))
        : fxSprite('muzzle-star', 64, target => paintStarburst(target, 64, { points: 6, inner: .11, outer: .46, edge: '255,176,54' }));
      ctx.globalCompositeOperation = 'lighter';
      for (let barrel = -1; barrel <= 1; barrel++) {
        const point = playerMuzzlePoints[slot.index * 3 + barrel + 1];
        if (!point?.power) continue;
        // Frenzy fire rolls through the ranks from front to back, so the whole
        // squad never strobes at once.
        const roll = run.frenzyTimer > 0 ? .4 + .36 * (.5 + .5 * Math.sin((run.waveTime + run.bossTime) * 14 - slot.y * 46)) : .38;
        const size = height * roll * (.7 + .3 * point.power);
        ctx.globalAlpha = Math.min(1, point.power * 1.4);
        ctx.drawImage(star, point.x - size / 2, point.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  const label = worldToScreen(run.player.x, .965);
  const count = countStyle(simulationTime - track.countAt, track.delta, REDUCED_MOTION, countScratch);
  ctx.font = `1000 ${clamp(W * .035, 19, 31) * count.scale}px system-ui`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,.58)';
  ctx.fillStyle = count.color;
  ctx.strokeText(String(run.player.troops), label.x, label.y);
  ctx.fillText(String(run.player.troops), label.x, label.y);
  if (run.player.protectedFor > 0) {
    // Grounded at the squad's feet with a depth-scaled radius and a soft additive fill,
    // instead of a flat fixed-size ellipse floating above the sprites.
    const radius = clamp(W * .1, 40, 100) * depthCurve(.965) * (1 + Math.sin(ambientTime * 8) * .04);
    const ringY = label.y + radius * .1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .18;
    ctx.fillStyle = '#69e5ff';
    ctx.beginPath();
    ctx.ellipse(label.x, ringY, radius, radius * .32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(105,229,255,.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(label.x, ringY, radius, radius * .32, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

const frenzyEdge = document.createElement('canvas');
let frenzyEdgeKey = '';
const frenzyScratch = {};
function currentFrenzyLook() {
  return frenzyLook(run.frenzyAge || 0, run.frenzyTimer, run.frenzyFade || 0, REDUCED_MOTION, frenzyScratch, ACTIVE_STATES.includes(state) ? audio.beatPhase() : null);
}

// Under the actors: the world darkens a step and light rushes past the rails,
// so tracers, enemies and warnings gain contrast instead of losing it.
function drawFrenzyGround() {
  if (run.frenzyTimer <= 0 && !(run.frenzyFade > 0)) return;
  const look = currentFrenzyLook();
  ctx.save();
  // The shade has no top edge: it grows out of the mist like everything else here.
  const veil = fxSprite('frenzy-veil', 64, target => {
    const shade = target.createLinearGradient(0, 0, 0, 64);
    shade.addColorStop(0, 'rgba(7,19,58,0)'); shade.addColorStop(.3, 'rgba(7,19,58,.5)');
    shade.addColorStop(.6, 'rgba(7,19,58,1)'); shade.addColorStop(1, 'rgba(7,19,58,1)');
    target.fillStyle = shade; target.fillRect(0, 0, 64, 64);
  });
  // Whole pixels, so the two parts meet without a line between them.
  const veilTop = Math.round(perspectiveY(-.3)), veilEnd = Math.round(perspectiveY(.5));
  ctx.globalAlpha = .36 * look.power;
  ctx.drawImage(veil, 0, 1, 64, 62, 0, veilTop, W, veilEnd - veilTop);
  ctx.fillStyle = '#07133a';
  ctx.fillRect(0, veilEnd, W, H - veilEnd);
  if (look.streaks > 0) {
    ctx.beginPath(); ctx.rect(0, perspectiveY(.02), W, H); ctx.clip();
    const slope = bridgeHalfWidth(1) / (perspectiveY(1) - sceneHorizon());
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .55 * look.streaks;
    ctx.strokeStyle = '#7fe0ff'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, Math.min(W, H) * .0042);
    traceFrenzyStreaks(ctx, W, H, W / 2, sceneHorizon(), slope, roadScroll / 200);
    ctx.stroke();
  }
  ctx.restore();
}

// Energy under the squad, plus the ring that leaves it when Frenzy hits.
function drawFrenzyAura() {
  if (run.frenzyTimer <= 0 && !(run.frenzyFade > 0)) return;
  const look = currentFrenzyLook();
  const front = squadLogicalSlots()[0]?.y ?? .8;
  const y = lerp(front, .955, .55), foot = projectToScreen(run.player.x, y, projectionScratchA);
  const half = Math.max(70, W * .13) * (1 + .08 * look.pulse);
  const glow = fxSprite('frenzy-glow', 128, target => paintGlow(target, 128, '70,190,255'));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, (.8 + .2 * look.pulse) * look.power);
  ctx.drawImage(glow, foot.x - half * 1.9, foot.y - half * .95, half * 3.8, half * 1.9);
  if (look.shock >= 0) {
    const ring = fxSprite('frenzy-ring', 128, target => paintShockRing(target, 128, '130,225,255'));
    const width = W * (.12 + 1.5 * Math.sqrt(look.shock));
    ctx.globalAlpha = (1 - look.shock) * .95;
    ctx.drawImage(ring, foot.x - width / 2, foot.y - width * .24, width, width * .42);
  }
  ctx.restore();
}

function drawFrenzyOverlay(target, width, height, look) {
  const key = `${width}:${height}`;
  if (frenzyEdgeKey !== key) {
    // Soft light survives a small surface; a full-size one would only cost memory.
    const scale = Math.min(1, 480 / Math.max(width, height));
    frenzyEdge.width = Math.max(1, Math.round(width * scale));
    frenzyEdge.height = Math.max(1, Math.round(height * scale));
    const edge = frenzyEdge.getContext('2d');
    edge.setTransform(scale, 0, 0, scale, 0, 0);
    paintFrenzyEdge(edge, width, height);
    frenzyEdgeKey = key;
  }
  target.save();
  target.globalCompositeOperation = 'lighter';
  target.globalAlpha = clamp(look.edge, 0, 1);
  // Only the lit rim is stamped: the clear middle would still cost a full screen.
  const reach = Math.min(width, height) * .2, sx = frenzyEdge.width / width, sy = frenzyEdge.height / height;
  const side = Math.ceil(reach), top = Math.ceil(reach * .45), bottom = Math.ceil(reach * .8);
  const stamp = (x, y, w, h) => target.drawImage(frenzyEdge, x * sx, y * sy, w * sx, h * sy, x, y, w, h);
  stamp(0, 0, side, height); stamp(width - side, 0, side, height);
  stamp(side, 0, width - side * 2, top); stamp(side, height - bottom, width - side * 2, bottom);
  if (look.flash > 0) {
    target.globalAlpha = look.flash;
    target.fillStyle = '#bfeeff';
    target.fillRect(0, 0, width, height);
  }
  target.restore();
}

// Sized so that even the slam at its largest stays on a narrow phone.
function frenzyTitlePlace() {
  const size = Math.min(W * .118, H * .12, 104), banner = run.combatBanner?.bounds;
  return { size, y: Math.max(perspectiveY(.44), banner ? banner.bottom + size : 0) };
}

function drawFrenzyTitle(look) {
  if (look.title <= 0) return;
  const { size, y } = frenzyTitlePlace();
  ctx.save();
  ctx.globalAlpha = look.title;
  ctx.translate(W / 2, y); ctx.scale(look.titleScale, look.titleScale);
  combatText.draw(ctx, 'FRENZY!', '#8ff0ff', size, 0, size * .34);
  ctx.restore();
}

function waterMaskPixelAudit() {
  const surface = document.createElement('canvas');
  surface.width = W;
  surface.height = H;
  const target = surface.getContext('2d');
  target.save();
  traceWaterRegions(target);
  target.clip();
  target.fillStyle = '#fff';
  target.fillRect(0, 0, W, H);
  target.restore();
  let maxDeckAlpha = 0;
  let minWaterAlpha = 255;
  for (const y of [.08, .2, .4, .65, .9]) {
    const screenY = Math.max(0, Math.min(H - 1, Math.round(perspectiveY(y))));
    for (const x of [-.72, 0, .72]) {
      const screenX = Math.max(0, Math.min(W - 1, Math.round(worldToScreen(x, y).x)));
      maxDeckAlpha = Math.max(maxDeckAlpha, target.getImageData(screenX, screenY, 1, 1).data[3]);
    }
    const outsideX = Math.max(0, Math.round(W / 2 - bridgeHalfWidth(y) * 1.055 - 8));
    minWaterAlpha = Math.min(minWaterAlpha, target.getImageData(outsideX, screenY, 1, 1).data[3]);
  }
  return { maxDeckAlpha, minWaterAlpha };
}

function frenzyPixelAudit() {
  const surface = document.createElement('canvas');
  surface.width = 120;
  surface.height = 120;
  const target = surface.getContext('2d');
  drawFrenzyOverlay(target, surface.width, surface.height, frenzyLook(1, 3, 0, true));
  const alphaAt = (x, y) => target.getImageData(x, y, 1, 1).data[3];
  return {
    centerAlpha: alphaAt(60, 60),
    borderAlpha: Math.max(alphaAt(2, 60), alphaAt(117, 60), alphaAt(60, 2), alphaAt(60, 117)),
    cornerAlpha: Math.max(alphaAt(3, 3), alphaAt(116, 3), alphaAt(3, 116), alphaAt(116, 116)),
  };
}

const combatText = createCombatTextCache();
const floaterRectangles = [];

function drawBossDefeat() {
  const effect = run.bossDefeatFx;
  if (!effect) return;
  const pose = bossPose(effect);
  const { screen, height } = pose;
  if (!screen.visible) return;
  const progress = clamp(1 - effect.life / effect.maxLife, 0, 1);
  const image = pose.rig ? bossRenderImage(height, pose.rig.asset) : (height < 210 ? litLodAssets.boss : litAssets.boss) || runtimeAssets.boss;
  ctx.save();
  // The defeated armor remains visible as it falls. A ground shock ring and
  // outward debris communicate the payoff without imitating damaging shots.
  ctx.globalAlpha = (1 - progress) * .8;
  ctx.strokeStyle = '#ffc84a'; ctx.lineWidth = Math.max(1.5, height * .018);
  ctx.beginPath(); ctx.ellipse(screen.x, screen.y, height * (.32 + progress * .8), height * (.07 + progress * .18), 0, 0, Math.PI * 2); ctx.stroke();
  if (image) {
    ctx.save();
    ctx.globalAlpha = Math.pow(1 - progress, .7);
    ctx.translate(screen.x + (pose.rig ? pose.sway : 0), screen.y + (pose.rig ? pose.bob : 0) + height * progress * .04);
    if (pose.rig && pose.lean) ctx.rotate(pose.lean);
    if (!REDUCED_MOTION) { ctx.rotate(progress * .32); ctx.scale(1, 1 - progress * .28); }
    if (pose.rig) drawArticulatedBoss(ctx, bossPhaseSprites.get(image)?.[effect.phase - 1] || image, pose);
    else drawSprite(image, 0, 0, height);
    ctx.restore();
  }
  if (!REDUCED_MOTION) {
    ctx.globalAlpha = (1 - progress) * .85;
    // Sparks thrown clear of the hull: long needles, thick at the head and gone
    // at the tail, of uneven reach.
    ctx.fillStyle = '#ffdc80';
    ctx.beginPath();
    for (let index = 0; index < 14; index += 1) {
      const angle = index * Math.PI * 2 / 14 + .21 + Math.sin(index * 5.1) * .12;
      const ux = Math.cos(angle), uy = Math.sin(angle) * .7;
      const distance = height * (.14 + progress * (.72 + (index * .37 % 1) * .42));
      const tail = Math.max(0, distance - height * .2 * (1 - progress * .5));
      const half = Math.max(.8, height * .011);
      const cx = screen.x, cy = screen.y - height * .5;
      ctx.moveTo(cx + ux * tail, cy + uy * tail);
      ctx.lineTo(cx + ux * distance - uy * half, cy + uy * distance + ux * half);
      ctx.lineTo(cx + ux * (distance + half * 2), cy + uy * (distance + half * 2));
      ctx.lineTo(cx + ux * distance + uy * half, cy + uy * distance - ux * half);
      ctx.closePath();
    }
    ctx.fill();
    // A run of blasts walks over the hull as it goes down.
    const star = fxSprite('kill-star', 96, target => paintStarburst(target, 96));
    ctx.globalCompositeOperation = 'lighter';
    const elapsed = effect.maxLife - effect.life;
    for (let index = 0; index < 8; index += 1) {
      const life = .34 - (elapsed - index * .12);
      if (life <= 0 || life > .34) continue;
      const blast = killPopPose(life, .34, killPopScratch);
      const size = height * (index === 7 ? 1.15 : .46 + (index % 3) * .1) * blast.scale;
      const x = screen.x + Math.sin(index * 2.4) * height * (index === 7 ? 0 : .24), y = screen.y - height * (index === 7 ? .4 : .2 + (index * .37 % 1) * .55);
      ctx.globalAlpha = blast.alpha;
      ctx.drawImage(star, x - size / 2, y - size / 2, size, size);
    }
  }
  ctx.restore();
}

function drawSquadImpacts() {
  if (!run.squadImpacts?.length) return;
  const size = clamp(Math.min(W, H) * .032, 10, 24);
  ctx.save();
  ctx.lineCap = 'round';
  for (const impact of run.squadImpacts) {
    const progress = clamp((simulationTime - impact.at) / SQUAD_IMPACT_SECONDS, 0, 1);
    const hit = projectToScreen(impact.x, impact.y, projectionScratchA);
    if (!hit.visible || progress >= 1) continue;
    const loss = impact.kind === 'loss';
    const radius = size * (.76 + (REDUCED_MOTION ? 0 : progress * .55));
    const bright = loss ? '#ff956e' : impact.kind === 'plates' ? '#85edff' : '#d4fbff';
    ctx.globalAlpha = 1 - progress;
    const atlas = loss ? runtimeAssets.squadHitFx : impact.kind === 'plates' ? runtimeAssets.plateBlockFx : null;
    if (atlas) {
      const frame = REDUCED_MOTION ? 1 : progress < .15 ? 0 : progress < .62 ? 1 : 2;
      const diameter = size * (loss ? 2.5 : 2.8);
      ctx.drawImage(atlas, frame * 64, 0, 64, 64, hit.x - diameter * .5, hit.y - diameter * .5, diameter, diameter);
    }
    if (!atlas) {
      ctx.beginPath();
      if (loss) {
        for (let ray = 0; ray < 6; ray++) {
          const angle = ray * Math.PI / 3 + .24;
          const dx = Math.cos(angle), dy = Math.sin(angle);
          ctx.moveTo(hit.x + radius * .36 * dx, hit.y + radius * .36 * dy);
          ctx.lineTo(hit.x + radius * dx, hit.y + radius * dy);
        }
      } else {
        ctx.arc(hit.x, hit.y, radius, Math.PI * 1.05, Math.PI * 1.95);
      }
      ctx.strokeStyle = '#111e2c'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = bright; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.fillStyle = loss ? '#fff1da' : '#eaffff';
    ctx.beginPath(); ctx.arc(hit.x, hit.y, Math.max(1.5, size * .17 * (1 - progress)), 0, Math.PI * 2); ctx.fill();
    if (loss && impact.bodyLift) {
      const body = projectToScreen(impact.bodyX, impact.bodyY, projectionScratchA);
      const y = body.y - impact.bodyLift * body.scale;
      ctx.globalAlpha = (1 - progress) * .65;
      ctx.drawImage(getMuzzleGlow(), body.x - size, y - size, size * 2, size * 2);
    }
  }
  ctx.restore();
}

function drawCombatBanner() {
  const banner = run.combatBanner;
  if (!banner) return;
  // On portrait screens the existing boss health card already announces the
  // encounter. A second central card obscures the newly visible boss body.
  if (H >= W && run.boss?.hp > 0 && !dom.bossHud.classList.contains('hidden')) {
    banner.bounds = null;
    return;
  }
  if (banner.viewportWidth !== W || banner.viewportHeight !== H) {
    const hudBounds = dom.bossHud.classList.contains('hidden') ? null : dom.bossHud.getBoundingClientRect();
    banner.layout = banner.celebrate ? celebrationBannerLayout(sceneProjection) : combatBannerLayout(sceneProjection, hudBounds);
    banner.viewportWidth = W; banner.viewportHeight = H;
  }
  const { left: x, top, width, height } = banner.layout;
  const y = top + height * .507;
  const centerX = x + width / 2;
  banner.bounds = { left:x, right:x+width, top, bottom:top+height };
  let titleSize = banner.celebrate ? Math.min(height * .44, width * .092) : Math.min(30, width * .08);
  // A long name shrinks to fit instead of touching the frame.
  const measured = combatText.bounds(banner.title, '#ffda72', titleSize);
  titleSize *= Math.min(1, width * .88 / Math.max(1, measured.left + measured.right));
  const detailSize = banner.celebrate ? Math.max(12, height * .185) : Math.max(11, Math.min(14, width * .04));
  ctx.save();
  ctx.globalAlpha = clamp(banner.life / .3, 0, 1);
  ctx.fillStyle = 'rgba(5,24,37,.91)'; ctx.strokeStyle = '#efbc48'; ctx.lineWidth = 1.5;
  if (banner.celebrate) {
    // Drops in quickly, then settles.
    const age = Math.max(0, banner.maxLife - banner.life), pop = REDUCED_MOTION ? 1 : 1 + .16 * Math.pow(Math.max(0, 1 - age / .16), 2);
    ctx.translate(centerX, y); ctx.scale(pop, pop); ctx.translate(-centerX, -y);
  }
  ctx.beginPath(); ctx.roundRect(x, top, width, height, 12); ctx.fill(); ctx.stroke();
  combatText.draw(ctx, banner.title, '#ffda72', titleSize, centerX, y - height * .06 + (banner.celebrate ? titleSize * .1 : 0));
  combatText.draw(ctx, banner.detail, '#e5f7ff', detailSize, centerX, y + height * .3);
  ctx.restore();
}

const fxSprite = createSpriteBank(() => document.createElement('canvas'));
const killPopScratch = {};
function drawKillPops() {
  if (!run.killPops?.length) return;
  const star = fxSprite('kill-star', 96, target => paintStarburst(target, 96));
  const ring = fxSprite('kill-ring', 96, target => paintShockRing(target, 96));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const surge = run.frenzyTimer > 0 ? 1.3 : 1;
  for (const pop of run.killPops) {
    const screen = projectToScreen(pop.x, pop.y, projectionScratchA);
    if (!screen.visible) continue;
    const pose = killPopPose(pop.life, KILL_POP_SECONDS, killPopScratch);
    // A floor in pixels keeps the pop readable at the far end of the road.
    const size = Math.max(26, projectedPixels(sceneProjection, pop.y, pop.heavy ? 150 : 92)) * surge;
    const y = screen.y - projectedPixels(sceneProjection, pop.y, pop.heavy ? 62 : 46);
    ctx.globalAlpha = pose.alpha * (REDUCED_MOTION ? .35 : .9);
    ctx.drawImage(star, screen.x - size * pose.scale / 2, y - size * pose.scale / 2, size * pose.scale, size * pose.scale);
    if (pop.heavy) {
      const width = size * pose.ring * 1.5;
      ctx.globalAlpha = pose.alpha * .7;
      ctx.drawImage(ring, screen.x - width / 2, screen.y - width * .21, width, width * .42);
    }
  }
  ctx.restore();
}

// Sparks and words were sized for a phone and shrank to specks on a big screen.
function drawEffects() {
  const viewScale = clamp(H / 860, 1, 1.6);
  for (const particle of run.particles) {
    const x = lerp(particle.previousX, particle.x, renderAlpha);
    const y = lerp(particle.previousY, particle.y, renderAlpha);
    const screen = projectToScreen(x, y, projectionScratchA);
    if (!screen.visible) continue;
    ctx.globalAlpha = clamp(particle.life * 2.2, 0, 1) * enemyOpacity(y);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(screen.x, particle.z ? screen.y - projectedPixels(sceneProjection, y, particle.z) : screen.y, projectedPixels(sceneProjection, y, particle.size) * viewScale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  let placed = 0;
  if (run.frenzyTimer > 0 && currentFrenzyLook().title > 0) {
    // Other words keep clear of the title while it is up.
    const { size, y } = frenzyTitlePlace();
    floaterRectangles[placed++] = { left: 0, right: W, top: y - size * .82, bottom: y + size * .55 };
  }
  for (const floater of run.floaters) {
    const screen = projectToScreen(floater.x, floater.y, projectionScratchA);
    if (!screen.visible) continue;
    // Below this, text becomes illegible sub-pixel noise near the horizon -- cull it (V7).
    let size = Math.max(0, projectedPixels(sceneProjection, floater.y, floater.size)) * viewScale;
    if (size < 10) continue;
    if (floater.feedbackDirty) {
      floater.text = feedbackText(floater.feedbackKind, floater.feedbackValue, formatCompact);
      floater.feedbackDirty = false;
    }
    let bounds = combatText.bounds(floater.text, floater.color, size);
    if (bounds.left + bounds.right > W - 20) {
      size *= (W - 20) / (bounds.left + bounds.right);
      bounds = combatText.bounds(floater.text, floater.color, size);
    }
    const x = clamp(screen.x, bounds.left + 8, W - bounds.right - 8);
    let y = Math.min(screen.y, H - bounds.bottom - 8);
    // Stable oldest-first placement keeps labels readable during simultaneous
    // breaches/rewards, while the aggregation retains every actual amount.
    for (let pass = 0; pass <= placed; pass += 1) {
      let overlap = null;
      for (let index = 0; index < placed; index += 1) {
        const other = floaterRectangles[index];
        if (x + bounds.right > other.left && x - bounds.left < other.right && y + bounds.bottom > other.top - 3 && y - bounds.top < other.bottom + 3) { overlap = other; break; }
      }
      if (!overlap) break;
      y = overlap.top - bounds.bottom - 4;
    }
    const rectangle = floaterRectangles[placed] || (floaterRectangles[placed] = {});
    Object.assign(rectangle, { left:x-bounds.left, right:x+bounds.right, top:y-bounds.top, bottom:y+bounds.bottom });
    placed += 1;
    // Solid while it is being read, then gone in the last third of a second.
    ctx.globalAlpha = clamp(floater.life * 3, 0, 1) * horizonFade(sceneProjection, floater.y);
    combatText.draw(ctx, floater.text, floater.color, size, x, y);
  }
  floaterRectangles.length = placed;
  ctx.globalAlpha = 1;
  if (run.frenzyTimer > 0 || run.frenzyFade > 0) {
    const look = currentFrenzyLook();
    drawFrenzyOverlay(ctx, W, H, look);
    drawFrenzyTitle(look);
  }
}

let scaledBackdrop = null;
let scaledBackdropSource = null;
let scaledBackdropDpr = 0;

function drawEnvironmentBackdrop() {
  const source = environmentSnapshot.current();
  if (!source || DPR === backgroundDpr || typeof OffscreenCanvas !== 'function') {
    scaledBackdrop = scaledBackdropSource = null;
    ctx.drawImage(environmentSnapshot.current() || environmentCanvas, 0, 0, W, H);
    return;
  }

  // At adaptive DPR, resample the static scene once per size/source instead of
  // resampling the whole backdrop on every frame. Keep it on the same canvas.
  if (!scaledBackdrop) {
    scaledBackdrop = new OffscreenCanvas(1, 1);
    scaledBackdrop.addEventListener('contextrestored', () => { scaledBackdropSource = null; });
  }
  const target = scaledBackdrop.getContext('2d');
  if (!target || target.isContextLost?.()) {
    ctx.drawImage(source, 0, 0, W, H);
    return;
  }
  if (scaledBackdropSource !== source || scaledBackdropDpr !== DPR ||
      scaledBackdrop.width !== canvas.width || scaledBackdrop.height !== canvas.height) {
    scaledBackdrop.width = canvas.width;
    scaledBackdrop.height = canvas.height;
    target.setTransform(DPR, 0, 0, DPR, 0, 0);
    target.drawImage(source, 0, 0, W, H);
    scaledBackdropSource = source;
    scaledBackdropDpr = DPR;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(scaledBackdrop, 0, 0, scaledBackdrop.width, scaledBackdrop.height);
  ctx.restore();
}

function draw(timestamp) {
  directMusic();
  if (timestamp !== undefined && !frameWanted(timestamp)) return;
  ensureEnvironment();
  ctx.clearRect(0, 0, W, H);
  drawEnvironmentBackdrop();
  ctx.save();
  ctx.beginPath(); ctx.rect(0, mistTopRow(), W, H); ctx.clip();
  drawDynamicEnvironment();
  drawBoats();
  drawDistanceFog();
  ctx.restore();
  if (state !== GAME_STATE.HOME) drawFrenzyGround();
  if (state === GAME_STATE.HOME) {
    drawHomeHero();
    return;
  }
  drawDecals();
  drawTelegraphs();
  drawWeakLane();
  drawGates();
  drawEnemies();
  drawBossDefeat();
  drawEnemyBullets();
  drawPlayerBullets();
  drawFrenzyAura();
  drawFallen();
  drawBoarders();
  drawPlayer();
  drawGateForeground();
  drawTelegraphs(true);
  drawKillPops();
  drawEffects();
  drawSquadImpacts();
  drawCombatBanner();
}

function pointerMove(clientX) {
  if (!ACTIVE_STATES.includes(state)) return;
  run.player.targetX = clamp((clientX - W / 2) / Math.max(1, laneHalfWidth(.9)), -LANE_LIMIT, LANE_LIMIT);
}

const STEER_KEYS = ['ArrowLeft', 'ArrowRight', 'a', 'd'];
const inputKey = key => key.length === 1 ? key.toLowerCase() : key;
const steerKeyHeld = () => STEER_KEYS.some(key => keys[key]);
addEventListener('keydown', event => {
  const typingTarget = event.target;
  if (typingTarget && (typingTarget.tagName === 'INPUT' || typingTarget.tagName === 'TEXTAREA' || typingTarget.isContentEditable)) return;
  const infoOpen = isUpgradeInfoOpen();
  const modal = infoOpen ? dom.upgradeInfo : state === GAME_STATE.PAUSED ? dom.pausePanel
    : [GAME_STATE.BOSS_REWARD, GAME_STATE.PAUSED_SHOP].includes(state) ? dom.rewardPanel
    : state === GAME_STATE.GAME_OVER ? dom.gameOverPanel : null;
  if (event.key === 'Tab' && modal) {
    const controls = [...modal.querySelectorAll('button:not([disabled]), [href], [tabindex="0"]')].filter(element => element.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (first && (event.shiftKey ? document.activeElement === first || !modal.contains(document.activeElement) : document.activeElement === last || !modal.contains(document.activeElement))) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    }
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    if (event.repeat) return;
    if (infoOpen) closeUpgradeInfo();
    else if (state === GAME_STATE.PAUSED_SHOP) closePauseShop();
    else if (state === GAME_STATE.PAUSED) resumeGame();
    else if (ACTIVE_STATES.includes(state)) pauseGame();
    return;
  }
  if (infoOpen) return;
  if (/^[1-9]$/.test(event.key) && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && dom.rewardPanel.classList.contains('visible')) {
    const card = dom.rewardCards.querySelector(`[data-key="${event.key}"]`);
    if (card && !card.disabled) { event.preventDefault(); card.click(); }
    return;
  }
  if (state === GAME_STATE.HOME && typingTarget?.matches?.('[data-difficulty]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const options = [...dom.difficultyPicker.querySelectorAll('[data-difficulty]')];
    const index = options.indexOf(typingTarget);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + options.length) % options.length;
    selectDifficulty(options[next].dataset.difficulty); options[next].focus(); return;
  }
  const isSpace = event.code === 'Space' || event.key === ' ';
  // Native button activation must win over global shortcuts on focused controls.
  if ((isSpace || event.key === 'Enter') && typingTarget?.closest?.('button, a[href], select, [role="button"]')) return;
  const key = inputKey(event.key);
  const steering = ACTIVE_STATES.includes(state) && STEER_KEYS.includes(key);
  if (steering) keys[key] = true;
  if (steering || key === 'p' || isSpace) event.preventDefault();
  if (isSpace && !event.repeat) {
    if (state === GAME_STATE.HOME) primaryHomeButton().click();
    else if (state === GAME_STATE.PAUSED) resumeGame();
    else if (ACTIVE_STATES.includes(state)) pauseGame();
  } else if (event.key === 'Enter' && state === GAME_STATE.HOME) primaryHomeButton().click();
  else if (key === 'p' && !event.repeat) {
    if (state === GAME_STATE.PAUSED_SHOP) closePauseShop();
    else state === GAME_STATE.PAUSED ? resumeGame() : pauseGame();
  }
});
addEventListener('keyup', event => {
  const key = inputKey(event.key);
  if (STEER_KEYS.includes(key)) keys[key] = false;
});
canvas.addEventListener('pointerdown', event => {
  if (!ACTIVE_STATES.includes(state) || steeringPointerId !== null || event.button !== 0) return;
  steeringPointerId = event.pointerId;
  pointerDownAt = performance.now();
  pointerDownClientX = event.clientX;
  pointerDownClientY = event.clientY;
  pointerTypeName = event.pointerType || 'mouse';
  pointerMovedFar = false;
  canvas.setPointerCapture?.(event.pointerId);
  thumbDrag = pointerTypeName === 'touch' ? beginThumbDrag(event.clientX, run.player.targetX, laneHalfWidth(.9), LANE_LIMIT) : null;
  if (!thumbDrag) pointerMove(event.clientX);
});
canvas.addEventListener('pointermove', event => {
  if (steeringPointerId !== null) {
    if (event.pointerId !== steeringPointerId) return;
    const dx = event.clientX - pointerDownClientX, dy = event.clientY - pointerDownClientY;
    if (dx * dx + dy * dy > 14 * 14) pointerMovedFar = true;
    if (!thumbDrag) pointerMove(event.clientX);
    else if (ACTIVE_STATES.includes(state)) run.player.targetX = moveThumbDrag(thumbDrag, event.clientX);
    return;
  }
  // Passive mouse-hover steering yields while A/D or an arrow key is held,
  // so a resting cursor cannot fight keyboard steering. It resumes on key release.
  if (event.pointerType === 'mouse' && ACTIVE_STATES.includes(state) && !steerKeyHeld()) pointerMove(event.clientX);
});
function releaseSteeringPointer(event) {
  if (event.pointerId !== steeringPointerId) return;
  if (thumbDrag && event.type === 'pointerup' && !pointerMovedFar && performance.now() - pointerDownAt < TAP_MS) pointerMove(event.clientX);
  steeringPointerId = null; thumbDrag = null;
}
addEventListener('pointerup', releaseSteeringPointer);
addEventListener('pointercancel', releaseSteeringPointer);
addEventListener('blur', resetInput);
canvas.addEventListener('lostpointercapture', releaseSteeringPointer);
// The supply cache pays for time away. Stamp the moment the player leaves so
// the next visit does not also pay for the time spent playing this session.
function markProfileSeen() {
  profile = saveProfile({ ...latestProfile(), lastSeen: Date.now() });
  saveRunCheckpoint();
}
addEventListener('pagehide', markProfileSeen);
// Keep other open tabs showing the same salvage, upgrades and bests.
addEventListener('storage', event => {
  if (event.key === null || event.key === META_KEY) { profile = latestProfile(); if (state === GAME_STATE.HOME) renderMetaPanel(); }
  if (event.key === null || event.key === RECORDS_KEY) { records = latestRecords(); renderRecords(); }
  if ((event.key === null || event.key === RUN_SAVE_KEY) && state === GAME_STATE.HOME) renderResumeOffer();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { markProfileSeen(); resetInput(); if (ACTIVE_STATES.includes(state)) pauseGame(); }
});

dom.difficultyPicker.addEventListener('click', event => {
  const option = event.target.closest('[data-difficulty]');
  if (option) { audio.uiClick(); selectDifficulty(option.dataset.difficulty); }
});
let runtimeReady = false;
dom.playBtn.onclick = () => {
  if (!runtimeReady) return;
  audio.unlock(); startRun(Date.now() >>> 0, selectedDifficulty);
};
dom.dailyBtn.onclick = () => { if (!runtimeReady) return; audio.unlock(); startDaily(); };
dom.shareBtn.onclick = () => { audio.uiClick(); shareScore(); };
dom.pauseBtn.onclick = () => { audio.uiClick(); if (state === GAME_STATE.PAUSED_SHOP) closePauseShop(); else state === GAME_STATE.PAUSED ? resumeGame() : pauseGame(); };
dom.pauseShopBtn.onclick = () => { audio.uiClick(); openPauseShop(); };
dom.continueRunBtn.onclick = () => { if (!runtimeReady) return; audio.unlock(); resumeRun(); };
dom.resumeBtn.onclick = () => { audio.uiClick(); resumeGame(); };
dom.restartBtn.onclick = () => { audio.uiClick(); startAgain(); };
dom.retryBtn.onclick = () => { audio.uiClick(); startAgain(); };
dom.gameOverHomeBtn.onclick = () => { audio.uiClick(); returnHome(); };
dom.pauseHomeBtn.onclick = () => { audio.uiClick(); returnHome(); };
// One speaker button silences everything; the menu and the pause screen have a
// switch each for music and effects. All of them always show the saved choice.
// Hands the picture to the phone's own share sheet. Where there is none, it is
// saved as a file instead, and the button says which of the two happened.
let sharing = false;
async function shareScore() {
  if (sharing || state !== GAME_STATE.GAME_OVER) return;
  sharing = true;
  try {
    const views = (run.missions || []).map(mission => missionView(mission, run));
    const facts = { wave: run.wave, score: run.score, kills: run.kills, streak: run.bestCombo, bosses: run.bossesDefeated,
      mode: DIFFICULTIES[run.difficulty].label, daily: run.daily ? dailyLabel(run.daily) : '',
      missions: views.length ? { done: views.filter(view => view.done).length, all: views.length } : null };
    const card = document.createElement('canvas');
    card.width = CARD_WIDTH; card.height = CARD_HEIGHT;
    drawScoreCard(card.getContext('2d'), facts, { scene: canvas, logo: document.querySelector('.menu-logo') });
    const blob = await new Promise(done => card.toBlob(done, 'image/png'));
    card.width = card.height = 1;
    if (!blob) throw new Error('no picture');
    const file = new File([blob], `blastline-wave-${run.wave}.png`, { type: 'image/png' });
    if (TOUCH_SCREEN && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: cardText(facts), url: HOME_URL });
      setText(dom.shareBtn, 'SHARED');
      return;
    }
    const link = document.createElement('a'), address = URL.createObjectURL(blob);
    link.href = address; link.download = file.name; link.click();
    setTimeout(() => URL.revokeObjectURL(address), 10_000);
    setText(dom.shareBtn, 'PICTURE SAVED');
  } catch (error) {
    // Closing the share sheet is a choice, not a fault.
    if (error?.name !== 'AbortError') setText(dom.shareBtn, 'COULD NOT SHARE');
  } finally { sharing = false; }
}

const soundSwitches = [...document.querySelectorAll('[data-sound]')];
function renderSoundControls() {
  const muted = audio.isMuted();
  dom.muteBtn.textContent = muted ? '🔇' : '🔊';
  dom.muteBtn.setAttribute('aria-pressed', String(muted));
  dom.muteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  for (const button of soundSwitches) {
    const on = button.dataset.sound === 'music' ? !audio.isMusicMuted() : !audio.isEffectsMuted();
    button.setAttribute('aria-checked', String(on));
  }
}
renderSoundControls();
dom.muteBtn.onclick = event => {
  audio.unlock(); audio.toggleMute(); renderSoundControls();
  // After a click or tap mid-fight, Space must pause again, not press this button.
  if (event?.detail > 0 && ACTIVE_STATES.includes(state)) canvas.focus({ preventScroll: true });
};
for (const button of soundSwitches) button.onclick = () => {
  audio.unlock();
  if (button.dataset.sound === 'music') audio.setMusicMuted(!audio.isMusicMuted());
  else audio.setEffectsMuted(!audio.isEffectsMuted());
  renderSoundControls();
  audio.uiClick();
};
// Browsers keep a page silent until the player does something. Any tap or key
// counts, and phones may also need another after a call or a locked screen.
for (const gesture of ['pointerup', 'keydown']) addEventListener(gesture, () => audio.unlock(), { capture: true, passive: true });

function getStateSnapshot() {
  const activeEnemies = run.enemies.filter(enemy => !enemy.dead);
  return {
    state, phase: state, paused: state === GAME_STATE.PAUSED, resumeState,
    bossArchetype: run.boss ? run.boss.archetype : null, bossDmgGate: run.boss ? run.boss.dmgGate : null, bossX: run.boss ? run.boss.x : null, bossWeakX: run.boss?.weak ? weakSpotX(run.boss) : null, feats: { ...run.feats }, bossHp: run.boss ? Math.round(run.boss.hp) : null, volleyDrops: run.debugVolleyDrops || 0, bulletsInFlight: run.bullets.length,
    seed: run.seed, difficulty: run.difficulty, wave: run.wave,
    waveTime: run.waveTime, waveDuration: config.duration, bossTime: run.bossTime, enemiesSpawned: run.enemiesSpawned,
    score: run.score, skillPoints: run.points, ecoUnspent: run.ecoUnspent || 0, lives: run.lives, kills: run.kills, killViz: run.killViz || null,
    combo: run.combo, comboTimer: run.comboTimer, bestCombo: run.bestCombo, records: { ...records },
    troops: run.player.troops, armor: run.player.plates, plates: run.player.plates, platesMax: run.player.platesMax, power: run.player.power,
    fireRate: run.player.fireRate, bulletSpeed: run.player.bulletSpeed,
    projectiles: run.player.projectiles, pierce: run.player.pierce,
    criticalChance: run.player.criticalChance, formationDensity: run.player.formationDensity, compact: run.compact || 0,
    recovery: run.player.recovery, protectedFor: run.player.protectedFor,
    frenzyTimer: run.frenzyTimer,
    visibleSquad: visibleSquadCount(Math.max(1, run.player.troops), run.player.formationDensity),
    playerX: run.player.x, targetX: run.player.targetX, assetsReady: canvas.dataset.assetsReady,
    renderScale: DPR, bullets: run.bullets.length, enemyBullets: run.enemyBullets.length,
    enemies: run.enemies.length, activeEnemies: activeEnemies.length,
    hordes: new Set(activeEnemies.filter(enemy => enemy.hordeId != null).map(enemy => enemy.hordeId)).size,
    formations: [...new Set(activeEnemies.map(enemy => enemy.formation))],
    sampleBullet: run.bullets[0] ? sampleBullet(run.bullets[0]) : null,
    sampleBullets: run.bullets.slice(0, 90).map(sampleBullet),
    sampleEnemies: activeEnemies.slice(0, 220).map(enemy => ({
      id: enemy.id, type: enemy.type, lane: enemy.lane, x: enemy.x, lineX: enemy.lineX,
      y: enemy.y, speed: enemy.speed, hordeId: enemy.hordeId, hordeRow: enemy.hordeRow,
      formation: enemy.formation, marchFrame: enemyMarchFrame(enemy), hp: enemy.hp, shield: enemy.shield,
    })),
    gates: run.gates.flatMap(encounter => encounter.gates.map(gate => ({
      pairId: encounter.id, lane: gate.lane, neutralLane: encounter.neutralLane,
      x: gate.x, y: encounter.y, w: gate.w, id: gate.id, text: gateText(gate),
      tone: gate.tone, hit: encounter.resolved, selected: encounter.selected,
    }))),
    telegraphs: run.telegraphs.map(warning => ({ lane: warning.lane, x: warning.x, kind: warning.kind, time: warning.time })),
    particles: run.particles.length, floaters: run.floaters.length, muzzleFlashes: run.muzzleFlashes.length,
    boats: boatFleet.boats.map(boat => ({ id: boat.id, side: boat.side, y: +boat.y.toFixed(3), phase: boat.phase, troops: boat.troops })),
    boatsDelivered: boatFleet.delivered, boatsDeliveredTroops: boatFleet.deliveredTroops,
    boss: run.boss ? { x: run.boss.x, y: run.boss.y, hp: run.boss.hp, maxHp: run.boss.maxHp, phase: run.boss.phase,
      attackSerial: run.boss.attackSerial, attackTimer: run.boss.attackTimer, invulnTimer: run.boss.invulnTimer,
      stridePhase: run.boss.stridePhase, dmgGate: run.boss.dmgGate, archetype: run.boss.archetype } : null,
    bossHistory: (run.bossHistory || []).map(entry => ({ ...entry, phases: entry.phases.map(phase => ({ ...phase })) })),
    purchaseCounts: { ...run.purchaseCounts }, upgradeTiers: { ...run.upgradeTiers },
    pool: Object.fromEntries(Object.entries(pools).map(([name, pool]) => [name, { created: pool.created, free: pool.free.length }])),
  };
}

function sampleBullet(bullet) {
  return {
    x: bullet.x, y: bullet.y, originX: bullet.originX, originY: bullet.originY,
    vx: bullet.vx, vy: bullet.vy, shooter: bullet.shooter, homing: false,
    hitsLeft:bullet.hitsLeft,critical:bullet.critical,criticalCount:bullet.criticalCount,logicalMultiplicity:bullet.logicalMultiplicity||1,
    power:bullet.power,sourceCount:bullet.sourceCount,kind:bullet.kind,radius:bullet.radius,age:bullet.age,
  };
}

function setDebugGateEncounter(options, y = .52, neutralLane = 1) {
  run.gates.length = 0;
  const normalized = options.map((option, index) => ({
    id: option.id || `qa-${index}`, title: option.text || String(option.value), subtitle: option.subtitle || 'QA',
    tone: option.tone || option.color || (String(option.text).startsWith('-') || String(option.text).startsWith('−') ? 'red' : 'blue'),
    effects: option.effects || [{ stat: option.kind === 'power' ? 'power' : 'troops', mode: 'add', value: option.value }],
  }));
  return spawnGateEncounter(normalized, y, neutralLane);
}

function setupStressScene() {
  startRun(909, 'elite');
  run.wave = 24;
  config = getWaveConfig(run.wave, run.difficulty);
  // A deliberately extreme fixture: sixty individual squad sprites, 180
  // enemies and a live phase-three boss, using the ordinary renderer.
  run.player.troops = 90;
  run.player.formationDensity = 4;
  run.player.power = 4;
  run.player.fireRate = 11;
  run.player.projectiles = 6;
  run.player.pierce = 2;
  run.player.protectedFor = 1_000_000;
  releaseAll(run.enemies, pools.enemies);
  run.pendingDescendants.length = 0;
  for (let index = 0; index < 180; index += 1) {
    const lane = index % 3;
    const local = Math.floor(index / 3);
    const column = local % 4;
    const row = Math.floor(local / 4);
    const bounds = laneBounds(lane, .025);
    const x = lerp(bounds.min, bounds.max, column / 3);
    const type = index % 23 === 0 ? 'demolition' : index % 17 === 0 ? 'heavy' : index % 13 === 0 ? 'shield' : index % 11 === 0 ? 'gunner' : 'grunt';
    spawnEnemy(type, { lane, x, y: .04 + row * .034, hordeId: 1 + Math.floor(index / 45), hordeRow: row, formation: 'stress' });
  }
  run.boss = {
    id: ++enemySerial, type: 'boss', name: 'SCARLET ENGINE', lane: 1, x: 0, y: .75, previousY: .75,
    hp: 1_000_000_000, maxHp: 1_000_000_000, phase: 3, attackTimer: .1, attackSerial: 7, hitFlash: 0, shotFlash: .1, rewarded: false,
  };
  setState(GAME_STATE.BOSS);
  for (let index = 0; index < 5; index += 1) fireBurst();
  // Two concurrent warnings in distinct lanes: the maximum the per-lane
  // uniqueness rule now allows, so the stress scene still peaks telegraph load.
  for (const [lane, offset] of [[0, 0], [1, .12]]) addTelegraph(lane, .7 + offset, 'suppression', run.boss, { damage: 2, speed: .56 });
  for (let index = 0; index < 80; index += 1) burst((index % 10 - 5) * .12, .2 + Math.floor(index / 10) * .05, index % 2 ? '#ff604f' : '#ffd04c', 1);
  stressMode = true;
  updateHud(true);
  return getStateSnapshot();
}

const query = new URLSearchParams(location.search);
if (query.has('fps')) {
  meter = document.createElement('p');
  meter.className = 'frame-meter';
  meter.textContent = 'measuring';
  document.querySelector('#app').append(meter);
}
const captureMode = query.get('capture');
const qaMode = navigator.webdriver || query.has('qa') || Boolean(captureMode);

if (qaMode) {
  globalThis.__blastlineTest = {
    reset(seed = 42, difficulty = selectedDifficulty) { startRun(seed, difficulty); return this.getState(); },
    // Enable before reset. Observation only: no RNG, input, timing or stats change.
    auditWaves(value = true) { waveAuditEnabled = Boolean(value); if (!waveAuditEnabled) run.waveAudit = null; return waveAuditEnabled; },
    waveMetrics() { return run.waveAudit ? { ...structuredClone(run.waveAudit),
      enemiesSpawned: run.enemiesSpawned, observedAt: simulationTime, waveTime: run.waveTime } : null; },
    setDifficulty(value) { run.difficulty = normalizeDifficulty(value); selectedDifficulty = run.difficulty; config = getWaveConfig(run.wave, run.difficulty); updateDifficultyPicker(); updateHud(true); return run.difficulty; },
    setWave(value) { run.wave = clamp(Math.round(Number(value) || 1), 1, 1_000_000); config = getWaveConfig(run.wave, run.difficulty); updateHud(true); return run.wave; },
    setWaveTime(value) { run.waveTime = Math.max(0, Number(value) || 0); return run.waveTime; },
    prepareWaveClear() {
      if (state !== GAME_STATE.PLAYING) throw new Error('Wave-clear fixture requires active ordinary combat');
      qaFrozen = true;
      clearTransient();
      run.waveTime = config.duration;
    },
    advance(seconds) { const steps = clamp(Math.ceil((Number(seconds) || 0) / SIM_STEP), 0, 120_000); for (let index = 0; index < steps && ACTIVE_STATES.includes(state); index += 1) update(SIM_STEP); return this.getState(); },
    setTroops(value) { run.player.troops = clamp(Math.round(value), 0, MAX_TROOPS); updateHud(true); return visibleSquadCount(Math.max(1, run.player.troops), run.player.formationDensity); },
    setPower(value) { run.player.power = clamp(Number(value) || 1, 1, 16); updateHud(true); return run.player.power; },
    setPoints(value) { run.points = Math.max(0, Math.round(Number(value) || 0)); updateHud(true); return run.points; },
    setLives(value) { run.lives = clamp(Math.round(Number(value) || 0), 0, 2); updateHud(true); return run.lives; },
    setBuild(build = {}) { Object.assign(run.player, build); updateHud(true); return this.getState(); },
    setVeterans(value = 0) { run.player.veterans = clamp(Math.round(Number(value) || 0), 0, run.player.troops); return run.player.veterans; },
    setUpgradeTiers(tiers = {}) { run.upgradeTiers = { ...(run.upgradeTiers || {}), ...tiers }; updateHud(true); return this.getState(); },
    debugEnemies() { return run.enemies.filter(enemy => !enemy.dead).map(enemy => ({ type: enemy.type, hp: Math.round(enemy.hp * 10) / 10, y: +(enemy.y).toFixed(2), chillUntil: +(enemy.chillUntil || 0).toFixed(2), haltUntil: +(enemy.haltUntil || 0).toFixed(2), chillFactor: enemy.chillFactor ?? 1, charmed: !!enemy.charmed, charmedUntil: +((enemy.charmedUntil || 0).toFixed(2)) })); },
    arcFlashCount() { return run.arcFlashes?.size ?? 0; },
    spillCount() { return run.debugSpills || 0; },
    ecoTotal() { return run.debugEco || 0; },
    ecoUnspent() { return run.ecoUnspent || 0; },
    charmedCount() { return run.enemies.filter(e => !e.dead && e.charmed).length; },
    ambient() { return simulationTime; },
    // Observation only: visual ambience and physics clocks are deliberately separate.
    clockAudit() { return { ambientTime, simulationTime, lastTimestamp, accumulator, qaFrozen }; },
    // Observe actual selected images and rig draw rectangles. This deliberately
    // does not reuse the staging envelope or its cached entry.clear result.
    bossVisualAudit() {
      if (!run.boss) return null;
      const boss = run.boss;
      const y = lerp(boss.previousY ?? boss.y, boss.y, renderAlpha);
      const x = lerp(boss.previousX ?? boss.x, boss.x, renderAlpha);
      const pose = bossPose(boss, y, x, renderAlpha);
      const image = bossRenderImage(pose.height, pose.rig?.asset);
      const drawn = Boolean(pose.screen.visible && pose.height >= 1 && image);
      if (!drawn) return { pose, drawn: false, bounds: null, opacity: horizonFade(sceneProjection, y), asset: null, quads: [] };
      const quads = [];
      let layer = 'body';
      const target = { drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh) {
        const lean = Math.abs(pose.lean) > .001 ? pose.lean : 0;
        const cos = Math.cos(lean), sin = Math.sin(lean);
        const points = [[dx, dy], [dx + dw, dy], [dx + dw, dy + dh], [dx, dy + dh]]
          .map(([px, py]) => ({ x: pose.screen.x + pose.sway + px * cos - py * sin,
            y: pose.screen.y + pose.bob + px * sin + py * cos }));
        quads.push({ layer, source: { width: source.width, height: source.height }, crop: { sx, sy, sw, sh }, points });
      } };
      const phaseImage = bossPhaseSprites.get(image)?.[boss.phase - 1] || image;
      if (pose.rig) drawArticulatedBoss(target, phaseImage, pose); else drawBossRig(phaseImage, pose.height, pose.liftL, pose.liftR, pose.strideAmp, target);
      if (boss.hitFlash > 0) {
        const mask = actorMask(image, BOSS_IMPACT_MASK);
        if (mask) { layer = 'hit-mask'; if (pose.rig) drawArticulatedBoss(target, mask, pose); else drawBossRig(mask, pose.height, pose.liftL, pose.liftR, pose.strideAmp, target); }
      }
      const points = quads.flatMap(quad => quad.points);
      const bounds = { left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
        top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)) };
      return { pose, drawn, bounds, opacity: horizonFade(sceneProjection, y),
        muzzles: [-1, 1].map(side => bossMuzzle(boss, side, pose, x, y)),
        asset: { width: phaseImage.width, height: phaseImage.height }, quads };
    },
    // QA-only handoff from synchronous setup to real animation callbacks.
    // Preserve combat and hit-stop state; discard only setup's wall-time debt.
    resumeRealtime() {
      const before = { ambientTime, simulationTime, lastTimestamp, accumulator, qaFrozen, hitStopHold, hitStopEase };
      lastTimestamp = performance.now();
      qaFrozen = false;
      return { before, after: { ambientTime, simulationTime, lastTimestamp, accumulator, qaFrozen, hitStopHold, hitStopEase } };
    },
    audioAudit() { return audio.diagnostics(); },
    audioFrame() { directMusic(); return audio.diagnostics(); },
    surfaceAudit() { return { actors: actorSurfaces.audit(), environment: environmentSnapshot.audit() }; },
    enemyBulletList() { return run.enemyBullets.filter(b => !b.dead).map(b => ({ x: +b.x.toFixed(3), y: +b.y.toFixed(3), lane: b.lane, kind: b.kind, damage: b.damage })); },
    squadImpactAudit() { return (run.squadImpacts || []).map(impact => ({ ...impact })); },
    setPlayerX(value) { run.player.x = run.player.targetX = clamp(Number(value) || 0, -LANE_LIMIT, LANE_LIMIT); constrainSquadPosition(); updateHud(); return run.player.x; },
    // Policy simulations steer through the live movement interpolation; this
    // changes the input target only and grants no position/stat advantage.
    setSteeringTarget(value) { run.player.targetX = clamp(Number(value) || 0, -LANE_LIMIT, LANE_LIMIT); return run.player.targetX; },
    fireNow(times = 1) { const counts = []; for (let index = 0; index < clamp(Math.round(times), 1, 100); index += 1) counts.push(fireBurst()); return counts; },
    muzzleFlashAudit() { return { lean:run.player._visualLean || 0,
      flashes:run.muzzleFlashes.map(flash=>({...flash})),
      cache:{slots:playerMuzzleSlots.length,points:playerMuzzlePoints.length} }; },
    drawAtInterpolation(alpha = 1) { const previous = renderAlpha; renderAlpha = clamp(Number(alpha) || 0,0,1); draw(); renderAlpha = previous; },
    projectileAudit() { return {
      pending: run.pendingVolley ? { cursor:run.pendingVolley.cursor,soldiers:run.pendingVolley.order.length,emitted:run.pendingVolley.emitted,
        multiplicity:run.pendingVolley.multiplicity,firstDueAt:run.pendingVolley.firstDueAt,lastDueAt:run.pendingVolley.lastDueAt } : null,
      completedVolleys: run.completedVolleys || 0, shotsEmitted: run.shotsEmitted || 0, lastVolley: run.lastVolley || null,
      logical:{due:run.logicalVolleysDue||0,started:run.logicalVolleysStarted||0,completed:run.logicalVolleysCompleted||0,
        debt:run.fireDebt||0,debtGroups:run.fireDebtGroups?.length||0,cancelled:run.cancelledLogicalVolleys||0,
        roundsEmitted:run.logicalRoundsEmitted||0,bodyRoundsEmitted:run.logicalBodyRoundsEmitted||0,peakDebt:run.peakFireDebt||0,maxPacketMultiplicity:run.maxPacketMultiplicity||0,
        workPeak:run.logicalWorkPeak||0,collisionWorkPeak:run.logicalCollisionWorkPeak||0,maxDeliveryLag:run.maxVolleyDeliveryLag||0,
        activeRounds:activeLogicalRoundCount(run.bullets,run.pendingTrajectories||[]),
        pendingTrajectories:run.pendingTrajectories?.length||0,pendingTrajectoryRounds:activeLogicalRoundCount([],run.pendingTrajectories||[]),
        peakPendingTrajectories:run.peakPendingTrajectories||0,cancelledTrajectoryRounds:run.cancelledTrajectoryRounds||0,
        maxTrajectoryDeliveryLag:run.maxTrajectoryDeliveryLag||0,maxCollisionDeliveryLag:run.maxCollisionDeliveryLag||0,
        oldestPendingSeconds:Math.max(0,simulationTime-Math.min(run.pendingVolley?.firstDueAt??simulationTime,run.fireDebtGroups?.[0]?.firstDueAt??simulationTime)),
        returnsDue:run.logicalReturnsDue||0,returnsEmitted:run.logicalReturnsEmitted||0,
        returnsRejectedCapacity:run.logicalReturnsRejectedCapacity||0,bossHits:run.logicalBossHits||0},
      hostileCapacity: { maximum: MAX_ENEMY_BULLETS, unwarnedLimit: MAX_ENEMY_BULLETS - MAX_WARNED_LANES,
        allocated: run.enemyBullets.length, reserved: run.telegraphs.filter(warning => !warning.fired && !warning.dead).length,
        rejectedByKind: { ...run.hostileCapacityRejections },
        warnedShotsDeferred: run.warnedShotsCapacityDeferred || 0, warnedShotDeferrals: run.warnedShotCapacityDeferrals || 0,
        maxWarnedShotDelay: run.maxWarnedShotCapacityDelay || 0 },
      bullets: run.bullets.map(b => ({ ...sampleBullet(b), previousX: b.previousX, previousY: b.previousY, dead: b.dead, hitIds: b.hitIds, barrel: b.barrel })),
      hostile: run.enemyBullets.map(b => ({ ...b })),
      pendingDescendants: run.pendingDescendants.length,
      enemies: run.enemies.map(e => ({ id:e.id,type:e.type,x:e.x,y:e.y,hp:e.hp,shield:e.shield,dead:e.dead,charmed:e.charmed,
        alpha:enemyOpacity(e.y),damageEligible:e.damageEligible,visible:e.visibility?.visible ?? false,fireEligible:e.visibility?.fireEligible ?? false,visibleAt:e.visibleAt,firstVisibleDrawAt:e.firstVisibleDrawAt,visibleDrawFrames:e.visibleDrawFrames,deathAudit:e.deathAudit,
        spawnedAt:e.spawnedAt,splitParentId:e.splitParentId,splitSide:e.splitSide,splitSource:e.splitSource,instantSplitDeath:e.instantSplitDeath,deathLife:e.deathLife,
        deathPresentation:e.splitDeathPose ? {...e.splitDeathPose} : null,
        shape:e.hitGeometry ? {...e.hitGeometry.current,kind:e.hitGeometry.kind} : null,bounds:e.hitGeometry?.bounds,aim:e.hitGeometry?.aim,muzzle:enemyMuzzle(e) })),
      boss: run.boss ? { x:run.boss.x,y:run.boss.y,hp:run.boss.hp,shape:bossHitShape(run.boss) } : null,
      muzzle: squadLogicalSlots().map(slot => ({ slot:slot.index,...squadMuzzle(slot,veteranSlotSet(squadLogicalSlots(),run.player.veterans).has(slot.index)) })),
    }; },
    visibilityAudit() { return { engageWorldY, occluders:visibilityOccluders.map(rect=>({...rect})), bannerBounds:run.combatBanner?.bounds || null, killViz:run.killViz || null }; },
    // Isolated, labelled fixtures exercise rare collision states through the
    // same update, damage, pooling and projectile code as natural gameplay.
    combatFixture(options = {}) {
      startRun(options.seed??703,'veteran'); qaFrozen = true; clearTransient();
      if (options.boss) { spawnBoss(); Object.assign(run.boss,options.boss); }
      Object.assign(run.player,options.player || {});
      run.player._shot = options.autoFire ? 0 : 1_000_000; run.spawnTimer = 1_000_000; run.gateTimer = 1_000_000;
      for (const item of options.enemies || []) {
        const enemy = spawnEnemy(item.type || 'grunt',{lane:item.lane ?? nearestLane(item.x || 0),x:item.x || 0,y:item.y ?? .5,speed:0});
        if (enemy) Object.assign(enemy,item,{previousX:item.x || 0,previousY:item.y ?? .5});
      }
      for (const item of options.bullets || []) run.bullets.push(pools.bullets.take({
        x:0,y:.8,previousX:0,previousY:.8,originX:0,originY:.8,vx:0,vy:-1,age:0,kind:'rifle',radius:RIFLE_RADIUS,
        power:1,sourceCount:1,bodySources:1,basePower:null,logicalMultiplicity:1,criticalCount:0,previousAge:0,deliveryDelay:0,
        critical:false,criticalChance:0,hitsLeft:1,bouncesLeft:0,lastHitId:-1,hitIds:null,shooter:0,dead:false,
        shock:0,frost:0,taming:0,...item,
      }));
      for (const item of options.hostile || []) spawnEnemyProjectile({x:0,y:.5,lane:1},item);
      rebuildBuckets(); updateHud(true); return this.projectileAudit();
    },
    warnLane(lane = 1, kind = 'demolition', time = .1, enemyIndex = -1) {
      return Boolean(addTelegraph(lane,time,kind,enemyIndex < 0 ? run.boss : run.enemies[enemyIndex],{speed:.43,damage:2}));
    },
    spawnEnemyAt(type = 'grunt', lane = 1, y = .82, ready = false) { const enemy = spawnEnemy(type, { lane, x: laneCenter(lane), y }); if (enemy && ready) enemy.shotTimer = 0; return enemy ? { type: enemy.type, lane: enemy.lane, x: enemy.x, y: enemy.y, hp: enemy.hp, shield: enemy.shield } : null; },
    spawnFormation(type = 'wall', count) { return spawnFormation(type, count); },
    spawnHordeNow() { return spawnFormation(); },
    setGateEncounter(options, y = .52, neutralLane = 1) { const encounter = setDebugGateEncounter(options, y, neutralLane); updateHud(true); return encounter.gates.map(gate => ({ id: gate.id, lane: gate.lane, x: gate.x, text: gateText(gate), tone: gate.tone })); },
    setGatePair(left, right, y = .52) { return this.setGateEncounter([left, right], y, 1); },
    forceBoss() { if (!ACTIVE_STATES.includes(state)) setState(GAME_STATE.PLAYING); spawnBoss(); run.boss.y = run.boss.previousY = .75; updateHud(true); return this.getState(); },
    setBossY(value) { if (run.boss) { run.boss.y = run.boss.previousY = clamp(Number(value) || 0, -.2, .8); } return run.boss?.y ?? null; },
    setBossPhase(value) { if (!run.boss) this.forceBoss(); const phase = clamp(Math.round(value), 1, 3); run.boss.hp = run.boss.maxHp * (phase === 1 ? .9 : phase === 2 ? .55 : .2); updateBossPhase(); updateHud(true); return run.boss.phase; },
    setBossHp(value) { if (run.boss) { run.boss.hp = clamp(Number(value) || 0, 0, run.boss.maxHp); updateBossPhase(); updateHud(true); } return run.boss?.hp ?? null; },
    defeatBoss() { if (!run.boss) this.forceBoss(); run.boss.hp = 0; finishBoss(); return state; },
    chooseReward(id) { const pick = id || dom.rewardCards.querySelector('[data-upgrade]')?.dataset.upgrade; return armoryMode === 'reward' ? chooseFreeReward(pick) : chooseBossReward(pick); },
    forceReward() { armoryMode = 'shop'; armoryRewardPicked = false; run.rewardChoices = null; setState(GAME_STATE.BOSS_REWARD); showBossRewards(true); return state; },
    purchase(id) { if (state !== GAME_STATE.BOSS_REWARD) openArmory(); return chooseBossReward(id); },
    damageTroops(value) { damageSquad(value, run.player.x); return run.player.troops; },
    forceRevival() { run.lives = Math.max(1, run.lives); run.player.troops = 1; damageSquad(99, run.player.x); return this.getState(); },
    forceGameOver() { run.lives = 0; run.player.troops = 1; damageSquad(99, run.player.x); return state; },
    stressScene() { return setupStressScene(); },
    pause() { pauseGame(); return state; },
    openPauseShop() { openPauseShop(); return state; },
    closePauseShop() { closePauseShop(); return state; },
    resume() { resumeGame(); return state; },
    freeze(value = true) { qaFrozen = Boolean(value); return qaFrozen; },
    projectionAudit() { return bridgeProjectionAudit(); },
    waterMaskAudit() { return waterMaskPixelAudit(); },
    frenzyAudit() { return frenzyPixelAudit(); },
    forceBoat(side = 1, y = .35) { const boat = spawnBoat(boatFleet, run.wave, { side, y }); return { id: boat.id, side: boat.side, y: boat.y, troops: boat.troops }; },
    setFrenzy(seconds = 6) { run.frenzyAge = 0; run.frenzyFade = 0; run.frenzyTimer = Math.max(0, Number(seconds) || 0); updateHud(true); return run.frenzyTimer; },
    qualityAudit() { return { renderQualityScale, sceneQualityActive, level: quality.level, capped: quality.capped, windowSize: quality.window.length }; },
    setPlainDraw(on) { plainDraw = Boolean(on); },
    simulateFrameTimes(ms, count = 48) { const n = clamp(Math.round(count), 1, 1200); for (let index = 0; index < n; index += 1) adaptRenderQuality(Number(ms) || 0); return this.qualityAudit(); },
    frameMetrics(reset = false) { const sorted = [...frameSamples].sort((a, b) => a - b); const result = { samples: sorted.length, p50: percentile(sorted, .5), p95: percentile(sorted, .95), over50: sorted.length ? sorted.filter(value => value > 50).length / sorted.length : 0, max: sorted.at(-1) || 0 }; if (reset) frameSamples = []; return result; },
    benchmarkDraw(iterations = 120) { const count = clamp(Math.round(iterations), 1, 1000); const start = performance.now(); for (let index = 0; index < count; index += 1) draw(); return (performance.now() - start) / count; },
    benchmarkUpdate(iterations = 120) { const count = clamp(Math.round(iterations), 1, 1000); const start = performance.now(); for (let index = 0; index < count; index += 1) update(SIM_STEP); return (performance.now() - start) / count; },
    benchmarkLayers(iterations = 8) {
      const count = clamp(Math.round(iterations), 1, 40);
      ensureEnvironment();
      const measure = callback => { const start = performance.now(); for (let index = 0; index < count; index += 1) callback(); return (performance.now() - start) / count; };
      return {
        foregroundClear: measure(() => ctx.clearRect(0, 0, W, H)),
        environmentMotion: measure(drawDynamicEnvironment),
        telegraphs: measure(() => { drawTelegraphs(); drawTelegraphs(true); }),
        enemiesAndBoss: measure(drawEnemies),
        hostileProjectiles: measure(drawEnemyBullets),
        squadProjectiles: measure(drawPlayerBullets),
        squad: measure(drawPlayer),
        effects: measure(drawEffects),
      };
    },
    shoveEnemiesToEdge(type = null) { let n = 0; for (const e of run.enemies) { if (e.dead || (type && e.type !== type)) continue; if (e.lane === 0) { e.x = e.lineX = -.835; n += 1; } else if (e.lane === 2) { e.x = e.lineX = .835; n += 1; } } return n; },
    typeAudit(type) { return run.enemies.filter(e => !e.dead && e.type === type).map(e => ({ x: +e.x.toFixed(3), y: +e.y.toFixed(3), hp: e.hp })); },
    spawnEliteNow(wave = run.wave, y = .42, lane = 1) { const enemy = spawnElite(eliteForWave(wave)); if (enemy) { enemy.y = y; enemy.previousY = y; enemy.lane = lane; enemy.x = enemy.lineX = laneCenter(lane); updateHud(true); } return enemy ? { id: enemy.elite, name: enemy.eliteName, hp: enemy.hp, maxHp: enemy.maxHp, type: enemy.type, contact: enemy.contact } : null; },
    eventPlan(wave = run.wave, seed = run.seed) { return planWaveEvents(mulberry32((seed >>> 0) + wave), wave, getWaveConfig(wave, run.difficulty).duration); },
    forceEvent(kind = 'surge') { triggerWaveEvent({ kind, at: run.waveTime }); return kind; },
    setEnemyHp(x, y, hp) { let best = null; let bestD = .1; for (const e of run.enemies) { if (e.dead) continue; const d = Math.abs(e.x - x) + Math.abs(e.y - y); if (d < bestD) { bestD = d; best = e; } } if (best) { best.hp = hp; } return best ? { type: best.type, hp: best.hp, elite: best.elite || null } : null; },
    eventAudit() { return { pending: (run.events || []).map(event => `${event.kind}@${event.at}`), strikes: (run.delayedStrikes || []).length, elites: run.enemies.filter(e => !e.dead && e.elite).map(e => ({ id: e.elite, hp: e.hp, y: +e.y.toFixed(3) })) }; },
    pointsAudit() { return { points: run.points, score: run.score, troops: run.player.troops, kills: run.kills }; },
    getWaveConfig(wave = run.wave, difficulty = run.difficulty) { return getWaveConfig(wave, difficulty); },
    getState() { return getStateSnapshot(); },
  };
}

function percentile(sorted, fraction) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

function prepareCapture(mode) {
  if (!mode) { returnHome(); return; }
  if (mode === 'home') { returnHome(); qaFrozen = true; return; }
  startRun(700 + mode.length, mode === 'chaos' ? 'elite' : 'veteran');
  if (mode === 'boats') {
    // Capture fixture for the reinforcement-boats lane: one craft mid-approach
    // on the right channel, one tied up and offloading on the left.
    run.player.troops = 24;
    spawnFormation('wall', 30);
    for (const enemy of run.enemies) { enemy.y += .2; enemy.previousY = enemy.y; }
    spawnBoat(boatFleet, run.wave, { side: 1, y: -.35 });
    const docked = spawnBoat(boatFleet, run.wave, { side: -1, y: .62 });
    docked.phase = 'unloading';
    docked.unloadTimer = 1.1; // Capture the fully deployed ramp.
    fireBurst();
  } else if (mode === 'gameplay' || mode === 'horde' || mode === 'frenzy') {
    run.player.troops = 24;
    spawnFormation('wall', 36);
    for (const enemy of run.enemies) { enemy.y += .17; enemy.previousY = enemy.y; }
    if (mode === 'frenzy') run.frenzyTimer = 6.4;
    fireBurst();
  } else if (mode === 'gate' || mode === 'lane') {
    run.player.troops = 20;
    spawnGateEncounter(undefined, .55, 1);
    spawnFormation('split-lane', 18);
    for (const enemy of run.enemies) { enemy.y += .08; enemy.previousY = enemy.y; }
  } else if (mode === 'dense' || mode === 'large') {
    run.wave = 12;
    config = getWaveConfig(run.wave, run.difficulty);
    run.player.troops = 60;
    // Each normal formation pulse limits its out-of-view approach rows.
    // Stage three full pulses in this frozen fixture so all 96 actors occupy
    // distinct rows on the visible deck without bypassing production spawning.
    for (let pulse = 0; pulse < 3; pulse += 1) {
      const first = run.enemies.length;
      spawnFormation('wall', 32);
      for (let index = first; index < run.enemies.length; index += 1) {
        const enemy = run.enemies[index];
        const row = pulse * 3 + enemy.hordeRow;
        enemy.y = enemy.previousY = .77 - row * .055 - enemy.lane * .005;
      }
    }
    fireBurst();
  } else if (mode === 'boss' || mode === 'boss-phase-1' || mode === 'boss-entrance') {
    run.wave = mode === 'boss-entrance' ? ([3, 6, 9, 12].find(wave => wave === Number(query.get('bossWave'))) || 9) : 9;
    config = getWaveConfig(run.wave, run.difficulty);
    run.player.troops = 36;
    spawnBoss();
    if (mode !== 'boss-entrance') {
      run.boss.y = run.boss.previousY = .68;
      run.combatBanner = null; // Ongoing phase fixture, after the real entry card expires.
    }
    fireBurst();
  } else if (mode === 'boss-phase-3') {
    run.wave = 15;
    config = getWaveConfig(run.wave, run.difficulty);
    run.player.troops = 48;
    spawnBoss();
    run.boss.y = run.boss.previousY = .68;
    run.boss.hp = run.boss.maxHp * .2;
    run.combatBanner = null; // Phase-three fixture must not retain the spawn-only card.
    updateBossPhase();
    spawnBossAttack();
    fireBurst();
  } else if (mode === 'boss-death') {
    run.wave = 6;
    config = getWaveConfig(run.wave, run.difficulty);
    run.player.troops = 36;
    spawnBoss();
    run.boss.y = run.boss.previousY = .68;
    run.boss.hp = 0;
    finishBoss();
    for (let step = 0; step < 12; step += 1) update(SIM_STEP);
  } else if (mode === 'reward' || mode === 'boss-reward') {
    run.wave = 6;
    config = getWaveConfig(run.wave, run.difficulty);
    run.points = 2400;
    run.bossesDefeated = 2;
    openBossRewards();
  } else if (mode === 'armory' || mode === 'upgrade') {
    run.wave = 5;
    run.points = 2400;
    openArmory();
  } else if (mode === 'shop' || mode === 'pause') {
    run.wave = 7;
    run.points = 2400;
    run.player.troops = 38;
    run.armoryPicks = 0;
    pauseGame();
    if (mode === 'shop') openPauseShop();
  } else if (mode === 'revive') {
    run.wave = 9;
    run.lives = 1;
    run.player.troops = 1;
    damageSquad(9, 0);
    run.recoveryTime = 2.2;
  } else if (mode === 'chaos') {
    setupStressScene();
  } else if (mode === 'gameover' || mode === 'game-over') {
    run.wave = 11;
    run.points = 18420;
    run.kills = 734;
    run.bestCombo = 42;
    run.player.troops = 0;
    gameOver();
  }
  qaFrozen = true;
  updateHud(true);
}

let stageShaken = false;
function applyScreenShake(elapsedSeconds = 0) {
  if (!stageElement) return;
  // Shake belongs to the screen, not the simulation: it keeps settling after a
  // panel opens. Tying the decay to update() left the stage parked off-centre,
  // with black strips at the edges, for as long as the Armory was open.
  if (!ACTIVE_STATES.includes(state)) shakeTrauma = Math.min(shakeTrauma, .35);
  shakeTrauma = Math.max(0, shakeTrauma - elapsedSeconds * 1.8);
  if (qaFrozen || shakeTrauma <= 0) {
    if (stageShaken) { stageElement.style.transform = ''; stageShaken = false; }
    return;
  }
  stageShaken = true;
  const amount = shakeTrauma * shakeTrauma;
  const maxOffset = Math.min(W, H) * .012;
  // Grow by exactly the current travel so a shifted edge never leaves the screen.
  const overscan = 1 + 2 * amount * maxOffset / Math.min(W, H);
  const nx = Math.sin(ambientTime * 47.3) * Math.cos(ambientTime * 13.1);
  const ny = Math.cos(ambientTime * 39.7) * Math.sin(ambientTime * 17.9);
  stageElement.style.transform = `translate3d(${(nx * amount * maxOffset).toFixed(2)}px, ${(ny * amount * maxOffset).toFixed(2)}px, 0) scale(${overscan.toFixed(5)})`;
}

// The music follows the fight: calm in menus, fuller as the road fills and the
// streak grows, its own theme for bosses and Frenzy.
function directMusic() {
  const active = ACTIVE_STATES.includes(state), paused = state === GAME_STATE.PAUSED || state === GAME_STATE.PAUSED_SHOP;
  const mood = state === GAME_STATE.GAME_OVER ? 'over'
    : !active || run.clearBeat != null ? 'calm'
    : run.frenzyTimer > 0 ? 'frenzy'
    : run.boss ? 'boss' : 'wave';
  audio.setScene({ mood, hushed: paused, chapter: skyChapterForWave(run.wave),
    energy: clamp(.22 + run.enemies.length / 90 * .45 + run.combo / 80 * .4, 0, 1) });
}

function loop(timestamp) {
  const rawElapsedMs = lastTimestamp ? timestamp - lastTimestamp : 0;
  const elapsedMs = Math.max(0, Math.min(MAX_CATCHUP_STEPS * SIM_STEP * 1000, rawElapsedMs));
  // A queued callback can predate a newly resumed clock. Do not let that
  // zero-time callback reintroduce the setup/pause interval on the next frame.
  lastTimestamp = Math.max(lastTimestamp, timestamp);
  ambientTime += elapsedMs / 1000;
  // Hit-stop scales elapsed game time without changing the fixed physics step.
  const gameElapsed = consumeHitStopTime(elapsedMs / 1000);
  if (ACTIVE_STATES.includes(state) && !qaFrozen && elapsedMs > 0) {
    frameSamples.push(rawElapsedMs);
    if (frameSamples.length > 3600) frameSamples.shift();
    adaptRenderQuality(rawElapsedMs);
    // Cover the existing 100 ms elapsed-time allowance at every callback rate.
    // Preserve the sub-step remainder: clipping the sum to 100 ms or discarding
    // it after two steps made combat, input and fire cadence slower at 30 Hz.
    accumulator += gameElapsed;
    let steps = 0;
    while (accumulator + 1e-9 >= SIM_STEP && steps < MAX_CATCHUP_STEPS) {
      accumulator = Math.max(0, accumulator - SIM_STEP);
      update(SIM_STEP);
      steps += 1;
      if (!ACTIVE_STATES.includes(state)) { accumulator = 0; break; }
    }
    renderAlpha = clamp(accumulator / SIM_STEP, 0, 1);
  } else {
    renderAlpha = 1;
    // Sparks and words finish behind the results instead of hanging there.
    if (state === GAME_STATE.GAME_OVER) updateEffects(elapsedMs / 1000);
  }
  applyScreenShake(elapsedMs / 1000);
  // Every animation callback presents a complete scene, including dense fixtures.
  // The static layer is invalidated by resize/context recovery, not a periodic
  // repaint that causes an otherwise unnecessary five-second frame-time spike.
  frameCounter += 1;
  draw(timestamp);
  requestAnimationFrame(loop);
}

async function boot() {
  try {
    renderRecords();
    renderResumeOffer();
    await loadRuntimeAssets();
    updateDifficultyPicker();
    prepareCapture(captureMode);
    updateHud(true);
    runtimeReady = true;
    dom.playBtn.disabled = dom.dailyBtn.disabled = false;
    dom.playBtn.setAttribute('aria-busy', 'false');
    setText(dom.playLabel, 'DEPLOY');
    dom.assetStatus.hidden = canvas.dataset.assetsReady === 'true';
    if (!dom.assetStatus.hidden) setText(dom.assetStatus, 'Some artwork could not load. Reload to restore the complete battlefield.');
    fitHome();
    requestAnimationFrame(loop);
    // Compute the sounds one at a time while the menu is up, so the first tap is instant.
    const prepareSounds = () => { if (audio.prepare()) setTimeout(prepareSounds, 40); };
    setTimeout(prepareSounds, 300);
  } catch (error) {
    canvas.dataset.assetsReady = 'error';
    dom.playBtn.disabled = false;
    dom.playBtn.setAttribute('aria-busy', 'false');
    setText(dom.playLabel, 'TRY AGAIN');
    setText(dom.assetStatus, 'Unable to prepare the battlefield. Reload and try again.');
    dom.assetStatus.hidden = false;
    fitHome();
    dom.playBtn.onclick = () => location.reload();
    console.error('BLASTLINE startup failed', error);
  }
}

boot();
