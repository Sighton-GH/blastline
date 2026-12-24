export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, amount) => a + (b - a) * amount;
export const format = value => Math.round(value).toLocaleString();
const COMPACT_UNITS = [[1e3, 'K'], [1e6, 'M'], [1e9, 'B'], [1e12, 'T'], [1e15, 'Q']];

// HUD-sized values retain a useful magnitude through the exact counter limit.
// Carry a rounded 1000 into the next unit instead of displaying "1000.0K".
export function formatCompact(value) {
  const n = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  if (n < 10_000) return format(n);
  let index = 0;
  while (index < COMPACT_UNITS.length - 1 && n >= COMPACT_UNITS[index + 1][0]) index += 1;
  if (index < COMPACT_UNITS.length - 1 && Number((n / COMPACT_UNITS[index][0]).toFixed(1)) >= 1000) index += 1;
  return `${(n / COMPACT_UNITS[index][0]).toFixed(1)}${COMPACT_UNITS[index][1]}`;
}

const nonnegativeInteger = (value, max = Number.MAX_SAFE_INTEGER) =>
  Number.isFinite(value) ? clamp(Math.floor(value), 0, max) : 0;

// Currency/score counters share the same exact-integer rail as purchases and
// profiles. Preserve ordinary rounded awards without allowing an invalid or
// extreme credit to poison later transactions and displays.
export function addSafeCounter(current, amount = 0) {
  const credit = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return nonnegativeInteger(nonnegativeInteger(current) + Math.min(Number.MAX_SAFE_INTEGER, credit));
}

export function mulberry32(seed) {
  return function random() {
    let value = seed += 0x6D2B79F5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export const GAME_STATE = Object.freeze({
  HOME: 'home',
  PLAYING: 'playing',
  BOSS: 'boss',
  ARMORY: 'armory',
  BOSS_REWARD: 'armory',
  PAUSED: 'paused',
  PAUSED_SHOP: 'paused-shop',
  RECOVERY: 'recovery',
  GAME_OVER: 'game-over',
});

export const ACTIVE_STATES = Object.freeze([
  GAME_STATE.PLAYING,
  GAME_STATE.BOSS,
  GAME_STATE.RECOVERY,
]);

// Three different fights, not one fight with three health bars. Recruit sends
// half the crowd and forgives. Veteran is the game as meant. Elite sends more of
// everything, faster, and pays more salvage for it.
//   enemyHp, bossHp  health next to Veteran
//   midGrowth        how much steeper than the opening waves 4 to 6 climb
//   lateGrowth       the same for every wave after that
//   recoveryShare    how much of the wave's starting squad a reserve brings back
export const DIFFICULTIES = Object.freeze({
  recruit: Object.freeze({
    id: 'recruit', label: 'Recruit', tagline: 'Room to recover',
    density: 0.5, pressure: 0.78, cadence: 0.76, recoveryTroops: 16, recoveryShare: .6,
    enemyHp: .8, bossHp: .7, salvage: 1, midGrowth: 1.1, lateGrowth: -.08,
  }),
  veteran: Object.freeze({
    id: 'veteran', label: 'Veteran', tagline: 'The intended fight',
    density: 1, pressure: 1, cadence: 1, recoveryTroops: 13, recoveryShare: .5,
    enemyHp: 1, bossHp: 1, salvage: 1, midGrowth: 1.8, lateGrowth: -.04,
  }),
  elite: Object.freeze({
    id: 'elite', label: 'Elite', tagline: 'No wasted movement',
    density: 1.25, pressure: 1.25, cadence: 1.2, recoveryTroops: 10, recoveryShare: .4,
    enemyHp: 1.2, bossHp: 1.25, salvage: 1.4, midGrowth: 1.9, lateGrowth: .04,
  }),
});

export function normalizeDifficulty(value) {
  return DIFFICULTIES[value] ? value : 'veteran';
}

export const LANE_CENTERS = Object.freeze([-0.58, 0, 0.58]);
export const LANE_HALF_WIDTH = 0.255;
export const LANE_LIMIT = 0.86;

export function laneCenter(lane) {
  return LANE_CENTERS[clamp(Math.round(Number(lane) || 0), 0, LANE_CENTERS.length - 1)];
}

export function laneBounds(lane, inset = 0) {
  const center = laneCenter(lane);
  const half = Math.max(0, LANE_HALF_WIDTH - Math.max(0, inset));
  return { min: center - half, max: center + half, center };
}

export function laneContains(lane, x, radius = 0) {
  const bounds = laneBounds(lane, radius);
  return x >= bounds.min && x <= bounds.max;
}

export function nearestLane(x) {
  let closest = 0;
  for (let lane = 1; lane < LANE_CENTERS.length; lane += 1) {
    if (Math.abs(x - LANE_CENTERS[lane]) < Math.abs(x - LANE_CENTERS[closest])) closest = lane;
  }
  return closest;
}

export function clampToLane(x, lane, padding = 0.02) {
  const bounds = laneBounds(lane, padding);
  return clamp(Number(x) || bounds.center, bounds.min, bounds.max);
}

export const MAX_TROOPS = 9_999; // safety rail, not a design cap (v2: polynomial growth)
export const MAX_VISIBLE_SQUAD = 60;
export const MAX_PROJECTILES = 6;
export const MAX_FIRE_RATE = 40; // safety rail, not a design cap (v2: +0.4/tier additive)
// Repeated +0.4 purchases can finish a few binary ulps below 40. Treat only
// numerical roundoff as the limit so that a full-price extra tier cannot buy it.
const capFireRate = value => value >= MAX_FIRE_RATE - Number.EPSILON * MAX_FIRE_RATE * 32 ? MAX_FIRE_RATE : value;
// Ordinary enemies start to show in the distance haze at HAZE_ENTRY_Y, are solid
// at ENGAGEMENT_Y, and can only be hit once solid.
export const HAZE_ENTRY_Y = -.06;
export const ENGAGEMENT_Y = .03;
export const ENEMY_BREACH_Y = .895;
// Bosses are hittable from spawn (Bryan ruling): no engagement-distance gate;
// bullet range (culled at y=-.14) is the only limit on boss hit registration.
export const MAX_PIERCE = 24;
export const MAX_POWER = 99;
export const MAX_BULLET_SPEED = 2.4;
export const MIN_FORMATION_DENSITY = -3;
export const MAX_ENEMY_STAT = 1e12;
export const MAX_LIVES = 2;
export const MAX_ACTIVE_ENEMIES = 220;

export const ENEMY_BASE_STATS = Object.freeze({
  grunt: Object.freeze({ hp: 1, contact: 1 }),
  gunner: Object.freeze({ hp: 1, contact: 1 }),
  shield: Object.freeze({ hp: 3, contact: 2 }),
  heavy: Object.freeze({ hp: 4, contact: 3 }),
  demolition: Object.freeze({ hp: 2, contact: 2 }),
  sprinter: Object.freeze({ hp: 1, contact: 1 }),
  reflector: Object.freeze({ hp: 3, contact: 2 }),
  swarmer: Object.freeze({ hp: 2, contact: 1 }),
  // Encounter lane (enemy diversity): support aura, per-hit damage cap,
  // and a fast bomb carrier. Behavior lives in src/encounters.mjs.
  warden: Object.freeze({ hp: 2, contact: 1 }),
  bulwark: Object.freeze({ hp: 6, contact: 3 }),
  sapper: Object.freeze({ hp: 1, contact: 4 }),
  // Vehicles (E layer): the road counterpart to the waterborne reinforcement
  // boats. An armored troop carrier that spills its squad when melted, and a
  // fast gun truck that fires while driving. Both read as vehicles on the road
  // and both melt on the field - no off-screen deaths.
  transport: Object.freeze({ hp: 14, contact: 6 }),
  technical: Object.freeze({ hp: 6, contact: 3 }),
});

// v2: exponential enemy scaling (owner directive 2026-09-19) - enemies always
// outgrow polynomial player scaling; a well-played veteran run ends ~waves 11-14.
export const GENERIC_HP_GROWTH = 1.5;
// Grunt-specific growth (Bryan steering 2026-09-20): the rank-and-file must
// keep pace as the run progresses - with the shared 1.5 curve, late builds
// erase grunts faster than they erase specials and the field reads as
// "only heavies matter". Grunts climb a steeper curve so they stay a real
// threat deep into the run, while waves 1-3 stay one-to-two-hit readable.
// Transport-spilled grunts inherit this automatically through spawnEnemy.
export const GRUNT_HP_GROWTH = 1.62;
export function enemyHitPoints(type, wave = 1, growth, growthOffset = 0) {
  const base = (ENEMY_BASE_STATS[type] || ENEMY_BASE_STATS.grunt).hp;
  const w = clamp(Math.floor(Number.isFinite(wave) ? wave : 1), 1, 1_000_000);
  const g = Number.isFinite(growth) && growth >= 1 ? growth : (type === 'grunt' ? GRUNT_HP_GROWTH : GENERIC_HP_GROWTH);
  const offset = Number.isFinite(growthOffset) ? clamp(growthOffset, 1 - w, 1_000_000) : 0;
  return Math.min(MAX_ENEMY_STAT, Math.max(1, Math.round(base * Math.pow(g, w - 1 + offset))));
}

// What one body costs when it reaches the line. It climbs far slower than
// health: a late leak has to hurt, but one heavy must not end a run by itself.
export const CONTACT_GROWTH = 1.08;
export function enemyContactDamage(type, wave = 1) {
  const base = (ENEMY_BASE_STATS[type] || ENEMY_BASE_STATS.grunt).contact;
  const w = clamp(Math.floor(Number.isFinite(wave) ? wave : 1), 1, 1_000_000);
  return Math.min(MAX_ENEMY_STAT, Math.max(1, Math.round(base * Math.pow(CONTACT_GROWTH, w - 1))));
}

export const MIDDLE_FROM = 3;
export const TAIL_FROM = 6;

// v2: multishot adds coverage, not raw multiplication - each extra projectile
// reduces per-bullet damage.
export function projectileDamageFactor(projectiles = 1) {
  const count = clamp(Math.round(Number.isFinite(projectiles) ? projectiles : 1), 1, MAX_PROJECTILES);
  return Math.pow(0.88, count - 1);
}

// v2: plating - each plate absorbs up to PLATE_CAPACITY damage then breaks.
export const PLATE_CAPACITY = 4;
export const PLATE_REGEN_SECONDS = 20;
// Boss time-enrage: a healthy fight ends well inside BOSS_ENRAGE_AT seconds of
// bossTime. Past it the attack cadence ramps linearly to BOSS_ENRAGE_MIN over
// BOSS_ENRAGE_RAMP seconds, so a fight that cannot end on damage (parked squad
// the player never steers) resolves in visible deaths instead of stalling
// forever behind boat reinforcements.
export const BOSS_ENRAGE_AT = 45;
export const BOSS_ENRAGE_RAMP = 60;
export const BOSS_ENRAGE_MIN = .25;
export const BOSS_OPENING_HP = 4_000;
// Later encounters retain their separate chapter basis. Changing the teaching
// fight must not silently multiply every later boss's health by the same ratio.
export const BOSS_CHAPTER_HP_BASE = 11_000;
export const BOSS_CHAPTER_HP_GROWTH = 2.2;
// In the order they come: Juggernaut, Reaper, Marshal, Engine. The Marshal and
// the Engine are fights to stand through, so they get the health to last.
export const BOSS_BULK = Object.freeze([1, 1, 1.2, 1.2]);
export const MAX_PLATES = 40;

// Time enrage unlocks the existing suppression/escort vocabulary even if a
// depleted squad has barely damaged the hull. It never changes the health
// phase, resistance, warning windows, safe lanes or the boss's damage values.
export function bossAttackPatternCount(healthPhase, bossTime = 0) {
  if (healthPhase >= 3) return 5;
  return healthPhase >= 2 || bossTime >= BOSS_ENRAGE_AT ? 4 : 2;
}

export function getWaveConfig(waveIndex = 1, difficulty = 'veteran') {
  const wave = clamp(Math.floor(Number.isFinite(waveIndex) ? waveIndex : 1), 1, 1_000_000);
  const mode = DIFFICULTIES[normalizeDifficulty(difficulty)];
  // Health climbs in three stretches: a gentle opening, a steeper middle where
  // a build has to come together, and a long tail that still outgrows any squad
  // but a little at a time, so a run ends in a fight and not at a wall.
  const enemyGrowthOffset = clamp(wave - MIDDLE_FROM, 0, TAIL_FROM - MIDDLE_FROM) * mode.midGrowth
    + Math.max(0, wave - TAIL_FROM) * mode.lateGrowth;
  const logScale = Math.log2(wave + 1);
  const duration = Math.min(38, 26 + (wave - 1) * 0.65);
  const activeTarget = Math.min(
    MAX_ACTIVE_ENEMIES,
    Math.round((64 + (wave - 1) * 17) * mode.density),
  );
  const hordeSize = Math.min(84, Math.max(36, Math.round((44 + wave * 2.2) * mode.density)));
  const spawnInterval = Math.max(0.5, (2.3 - logScale * 0.28) / mode.cadence);
  const enemySpeed = Math.min(0.085, 0.048 + logScale * 0.004) * (0.97 + (mode.pressure - 1) * 0.12);
  const bossIndex = Math.max(1, Math.round(wave / 3));
  const chapterHp = bossIndex === 1 ? BOSS_OPENING_HP
    : BOSS_CHAPTER_HP_BASE * Math.pow(BOSS_CHAPTER_HP_GROWTH, Math.min(60, bossIndex - 1));
  const bossHp = Math.round(Math.min(MAX_ENEMY_STAT, chapterHp * BOSS_BULK[(bossIndex - 1) % BOSS_BULK.length] * mode.bossHp));
  const composition = {
    grunt: Math.max(0.38, 0.82 - logScale * 0.055),
    gunner: Math.min(0.2, Math.max(0, (wave - 1) * 0.014)),
    shield: Math.min(0.18, Math.max(0, (wave - 2) * 0.012)),
    heavy: Math.min(0.16, Math.max(0, (wave - 3) * 0.011)),
    demolition: Math.min(0.12, Math.max(0, (wave - 4) * 0.009)),
    sprinter: Math.min(0.16, Math.max(0, (wave - 1) * 0.016)),
    reflector: Math.min(0.1, Math.max(0, (wave - 5) * 0.008)),
    swarmer: Math.min(0.12, Math.max(0, (wave - 7) * 0.01)),
    warden: Math.min(0.08, Math.max(0, (wave - 5) * 0.008)),
    bulwark: Math.min(0.09, Math.max(0, (wave - 4) * 0.009)),
    sapper: Math.min(0.1, Math.max(0, (wave - 3) * 0.012)),
    technical: Math.min(0.07, Math.max(0, (wave - 6) * 0.008)),
    transport: Math.min(0.05, Math.max(0, (wave - 8) * 0.006)),
  };
  const total = Object.values(composition).reduce((sum, value) => sum + value, 0);
  for (const key of Object.keys(composition)) composition[key] /= total;
  return Object.freeze({
    wave,
    difficulty: mode.id,
    density: mode.density,
    enemyGrowthOffset,
    enemyHp: mode.enemyHp,
    duration,
    activeTarget,
    activeCap: MAX_ACTIVE_ENEMIES,
    hordeSize,
    spawnInterval,
    enemySpeed,
    bossHp,
    bossPhaseCount: 3,
    bossCadence: Math.max(0.62, 1.48 / mode.cadence - logScale * 0.035),
    pressure: mode.pressure,
    bossReward: 700 + wave * 90,
    composition: Object.freeze(composition),
  });
}

export const SHOP_CATALOG = Object.freeze([
  { id: 'reinforcements', title: 'Squad', short: '+8 squad', baseCost: 240, maxTier: 99, tone: 'cyan', asset: 'assets/blastline/ui/upgrade-troops.webp', synergy: 'More rifles on the line', info: "Adds 8 soldiers to the firing line. More soldiers increase the firepower of each volley. The squad can hold up to 9,999 soldiers, and the point cost rises with each purchase. Fallen soldiers return through this upgrade, squad gates, reinforcement boats or a reserve redeployment." },
  { id: 'damage', title: 'Damage', short: '+1 power', baseCost: 320, maxTier: 98, tone: 'gold', asset: 'assets/blastline/ui/upgrade-power.webp', synergy: 'Breaks armored targets', info: "+1 power on every hit. Each round your squad fires lands harder - the most direct answer to armored enemies and bosses. Scales: +1 power per tier, up to 99 power. The point cost rises with each purchase." },
  { id: 'heavyOrdnance', title: 'Ordnance', short: '+2 power, slower volleys', baseCost: 520, maxTier: 8, tone: 'gold', asset: 'assets/blastline/ui/upgrade-ordnance.webp', synergy: 'Pick one damage path', info: "+2 power on every hit, but heavier shells slow every volley 6% per tier. Heavy rounds are wider and hit harder, at a slower cadence. Choose Ordnance or Damage for this run. Ordnance has eight tiers. Damage costs fewer points per power and can reach 99 power." },
  { id: 'fireRate', title: 'Fire Rate', short: '+0.4 cadence', baseCost: 300, maxTier: 87, tone: 'green', asset: 'assets/blastline/ui/upgrade-rate.webp', synergy: 'Builds pressure faster', info: "+0.4 volleys per second. More volleys give the squad more chances to defeat enemies and charge Frenzy. Scales: +0.4 cadence per tier, up to 40 volleys per second. The point cost rises with each purchase." },
  { id: 'multishot', title: 'Multishot', short: '+1 round, softer hits', baseCost: 720, maxTier: 5, tone: 'purple', asset: 'assets/blastline/ui/upgrade-spread.webp', synergy: 'Covers more lanes; each extra round trades 12% damage', info: "+1 round per soldier in every volley, but each round hits 12% softer. Covers more lanes at once and shreds crowds. Scales: +1 round per tier, up to 5 tiers. Tradeoff: total damage climbs, but single-target punch per bullet drops." },
  { id: 'armor', title: 'Plating', short: '+2 plates', baseCost: 260, maxTier: 19, tone: 'steel', asset: 'assets/blastline/ui/upgrade-armor.webp', synergy: 'Each plate absorbs up to 4 damage, then regenerates', info: "+2 current plates and +2 plate capacity. Each plate absorbs up to 4 incoming damage before breaking; heavier hits can break several plates and hurt the squad. One plate regenerates every 20 combat seconds. Capacity stops at 40 plates." },
  { id: 'extraLife', title: 'Reserve', short: '+1 reserve', baseCost: 950, maxTier: MAX_LIVES, tone: 'red', asset: 'assets/blastline/ui/upgrade-reserve.webp', synergy: 'Redeploys the squad', info: "+1 reserve. When the squad wipes out, a reserve redeploys the line instead of ending the run. Only two reserves can be acquired over an entire run, including free boss rewards. A used reserve cannot be bought again." },
  { id: 'piercing', title: 'Pierce', short: '+1 pierce', baseCost: 540, maxTier: 24, tone: 'purple', asset: 'assets/blastline/ui/upgrade-pierce.webp', synergy: 'Rounds carry through formations', info: "+1 pierce. Rounds punch through one more enemy before stopping, carving through packed formations instead of stopping at the front rank. Scales: +1 pierce per tier, up to 24 additional targets per round. The point cost rises with each purchase." },
  { id: 'criticalChance', title: 'Critical', short: '+3% crit', baseCost: 380, maxTier: 17, tone: 'gold', asset: 'assets/blastline/ui/upgrade-critical.webp', synergy: 'Heavy hits land harder', info: "+3% chance for any hit to crit. Critical hits deal double damage. Scales: +3% per tier, up to 17 tiers - crit chance is capped at 50% overall." },
  { id: 'projectileSpeed', title: 'Velocity', short: '+15% velocity', baseCost: 300, maxTier: 7, tone: 'green', asset: 'assets/blastline/ui/upgrade-rate.webp', synergy: 'Rounds arrive sooner', info: "+15% bullet velocity. Rounds cross the bridge sooner, so less fire is wasted on enemies that are already dead and hits land earlier. Scales: +15% per tier, up to 2.4 times base speed. Gate bonuses count toward the same limit." },
  { id: 'taming', title: 'Taming Rounds', short: '6% tame chance, softer hits', baseCost: 640, maxTier: 3, tone: 'purple', asset: 'assets/blastline/ui/upgrade-taming.webp', synergy: 'First hit on an enemy can turn it - it fights for you on the spot', info: "+6% chance per tier that the first hit on an enemy TAMES it: it holds its ground, turns, and fires on the horde for 8 seconds before burning out - the conversion plays out right on the field, never off-screen. Bosses and elites resist. At most 1 + tier charmed allies at once. Tradeoff: pheromone rounds hit 6% softer per tier. Scales: +6% chance and +1 ally cap per tier, up to 3 tiers." },
  { id: 'logistics', title: 'Logistics', short: '+4% supply on banked points', baseCost: 300, maxTier: 5, tone: 'green', asset: 'assets/blastline/ui/upgrade-logistics.webp', synergy: 'Eco build - bank to earn', info: "Eco line: at every wave clear, gain bonus supply worth 4% of your banked points per tier (20% at max). The camp crew stockpiles while you hold the bridge. No combat stats at all - it buys future flexibility instead of current power, and it still takes one of your 4 build lines: an economy identity costs a combat line. Banked supply also buys PAST the item cap at full price, so the stockpile converts when a wall arrives. Scales: +4% interest per tier, up to 5 tiers." },
  { id: 'veteranTraining', title: 'Veteranize', short: '2 squad -> 1 veteran', baseCost: 340, maxTier: 99, tone: 'gold', asset: 'assets/blastline/ui/upgrade-veteranize.webp', synergy: 'Veterans fire double and hold the line', info: "Two soldiers combine into one veteran: a bigger unit that fires two rounds per volley at slightly higher power and is always the last to fall. Concentrates your fire into fewer bodies - you cover fewer lanes per body, so positioning matters more. Requires at least 6 squad and two ordinary soldiers. Scales: one conversion per tier, no tier cap - the point cost rises with each purchase." },
  { id: 'ricochet', title: 'Ricochet', short: '+1 bounce', baseCost: 460, maxTier: 3, tone: 'cyan', asset: 'assets/blastline/ui/upgrade-ricochet.webp', synergy: 'Hits bounce to a nearby target at 60% damage - every multishot round bounces on its own', info: "+1 bounce. After a hit, the round jumps to a nearby enemy at 60% damage - and every Multishot round bounces on its own. Scales: +1 bounce per tier, up to 3 tiers." },
  { id: 'shock', title: 'Shock Rounds', short: '12% arc chance, lighter rounds', baseCost: 520, maxTier: 3, tone: 'gold', asset: 'assets/blastline/ui/upgrade-shock.webp', synergy: 'Rounds arc to a second enemy and halt it - but every round is 7% lighter per tier', info: "+12% chance per tier that a round arcs on impact: lightning jumps to the nearest visible enemy for 60% of the hit and halts its march for a beat. Tradeoff: charged coils make every round 7% lighter per tier. Scales: +12% arc chance per tier, up to 3 tiers." },
  { id: 'frost', title: 'Frost Rounds', short: 'hits chill march speed', baseCost: 480, maxTier: 3, tone: 'cyan', asset: 'assets/blastline/ui/upgrade-frost.webp', synergy: 'Hits slow the march 11% per tier for 1.6s - but cryo rounds hit 5% softer per tier', info: "Every hit chills: the enemy marches 11% slower per tier for 1.6 seconds (fresh hits refresh it). Chilled enemies stay on the bridge longer - more time to watch them melt. Tradeoff: cryo rounds hit 5% softer per tier. Scales: +11% slow per tier, up to 3 tiers." },
]);

export const UNCAPPED_UPGRADES = Object.freeze(['reinforcements', 'damage', 'fireRate', 'piercing', 'projectileSpeed']);

// Build-structure caps (Aston playtest, Sep 20): unlimited breadth flattens runs -
// when every line is buyable every visit, builds converge instead of differing.
// A run may hold at most MAX_BUILD_LINES distinct upgrade lines (utility lines -
// squad reinforcements and reserves - are exempt), and each armory visit grants
// MAX_PICKS_PER_VISIT purchases. Caps force real build identity and make later
// runs play differently.
export const MAX_BUILD_LINES = 4;
export const MAX_PICKS_PER_VISIT = 2;
export const UTILITY_UPGRADES = Object.freeze(['reinforcements', 'extraLife']);

// Item cap (Aston playtest, Sep 20): a run holds at most MAX_BUILD_ITEMS_BASE
// non-utility items, and every boss defeated raises the cap by
// ITEM_CAP_PER_BOSS. Utility buys (squad, reserves) are exempt, and the free
// boss-reward tier is exempt - bosses are the cap-release valve, so build
// depth is earned at the bridge, not just bought in the shop. Second valve
// (Bryan's eco call, Sep 20): unspent Logistics interest (session.ecoUnspent)
// buys past the cap at full price - hoarded supply converts when it matters.
// Four per boss, not two: at two, most cards were locked from Wave 6 on and
// supply piled up with nothing left to spend it on. Now the price decides.
export const MAX_BUILD_ITEMS_BASE = 6;
export const ITEM_CAP_PER_BOSS = 4;

export function itemCapFor(session) {
  return MAX_BUILD_ITEMS_BASE + ITEM_CAP_PER_BOSS * nonnegativeInteger(session?.bossesDefeated, 1_000_000);
}

export function buildItemCount(session) {
  const tiers = session?.upgradeTiers || session?.purchaseCounts || {};
  return Object.keys(tiers).reduce((sum, id) => {
    if (!SHOP_BY_ID[id] || UTILITY_UPGRADES.includes(id)) return sum;
    return sum + nonnegativeInteger(tiers[id]);
  }, 0);
}

export function isItemCapped(session, id) {
  if (UTILITY_UPGRADES.includes(id)) return false;
  return buildItemCount(session) >= itemCapFor(session);
}

export function buildLines(session) {
  const tiers = session?.upgradeTiers || session?.purchaseCounts || {};
  return Object.keys(tiers).filter(id => (tiers[id] || 0) > 0 && SHOP_BY_ID[id] && !UTILITY_UPGRADES.includes(id));
}

// Weapon sidegrades (Aston backlog): some lines are two forms of one weapon -
// a run picks ONE form. The Damage/Ordnance pair is the first: same anti-armor
// job, different shape (steady scaling vs heavy burst). Owning a tier in one
// locks the other exactly like a full build does.
export const EXCLUSIVE_LINES = Object.freeze({ damage: 'heavyOrdnance', heavyOrdnance: 'damage' });
// Eco line (Aston: eco/taming and defensive builds): banked points earn
// supply at every wave clear. Pure economy - no combat stats, but it eats a
// build line, so running it is a real identity choice.
export const ECO_INTEREST_PER_TIER = 0.04;
// Taming line (Aston: eco/taming and defensive builds): the first hit on an
// enemy can convert it into a temporary ally that fights on the spot.
export const TAME_CHANCE_PER_TIER = 0.06;
export const TAME_DURATION_SECONDS = 8;
export function exclusiveLockFor(session, id) {
  const partner = EXCLUSIVE_LINES[id];
  return partner && upgradeTier(session, partner) > 0 ? partner : null;
}

export function isLineLocked(session, id) {
  if (UTILITY_UPGRADES.includes(id)) return false;
  if (upgradeTier(session, id) > 0) return false;
  if (exclusiveLockFor(session, id)) return true;
  return buildLines(session).length >= MAX_BUILD_LINES;
}

export const SHOP_BY_ID = Object.freeze(Object.fromEntries(SHOP_CATALOG.map(item => [item.id, item])));

const ARMORY_UNLOCKS = [
  [1, ['reinforcements', 'damage', 'heavyOrdnance', 'fireRate', 'armor']],
  [2, ['piercing', 'criticalChance', 'extraLife']],
  [3, ['multishot', 'projectileSpeed', 'logistics']],
  [4, ['veteranTraining', 'ricochet']],
  [5, ['shock', 'frost']],
  [6, ['taming']],
].map(([wave, ids]) => ({ wave, items: ids.map(id => SHOP_BY_ID[id]) }));
const ARMORY_UNLOCK_WAVE = new Map(ARMORY_UNLOCKS.flatMap(({ wave, items }) => items.map(item => [item.id, wave])));

function armoryClearedWave(session) {
  // The between-wave Armory opens before the wave number advances. A pause
  // shop in active combat may only use unlocks earned in earlier waves.
  return Math.max(1, nonnegativeInteger(session.wave) - (session.state === GAME_STATE.ARMORY ? 0 : 1));
}

export function armoryOptions(session) {
  const cleared = armoryClearedWave(session);
  return ARMORY_UNLOCKS.filter(({ wave }) => wave <= cleared).flatMap(({ items }) => items);
}

// True only in the visit right after the wave that unlocked this card.
export function isNewThisVisit(session, id) {
  const wave = ARMORY_UNLOCK_WAVE.get(id);
  return wave > 1 && wave === armoryClearedWave(session);
}

export function nextArmoryUnlock(session) {
  const cleared = armoryClearedWave(session);
  const next = ARMORY_UNLOCKS.find(({ wave }) => wave > cleared);
  return next ? { wave: next.wave, items: [...next.items] } : null;
}

export function initialPlayer() {
  return {
    x: 0,
    targetX: 0,
    troops: 14,
    power: 1,
    fireRate: 5.2,
    projectiles: 1,
    bulletSpeed: 1,
    pierce: 0,
    criticalChance: 0,
    armor: 2, // compatibility alias: always mirrors current plates
    plates: 2,
    platesMax: 2,
    ricochet: 0,
    shock: 0,
    frost: 0,
    formationDensity: 0,
    veterans: 0,
    frenzyDuration: 4.2,
    recovery: 0,
    speed: 2.05,
    protectedFor: 0,
  };
}

export function upgradeTier(session, id) {
  return nonnegativeInteger(session?.upgradeTiers?.[id] ?? session?.purchaseCounts?.[id] ?? 0);
}

export function isUpgradeCapped(session, id) {
  const item = SHOP_BY_ID[id];
  if (!item) return true;
  if (id === 'extraLife') return (session?.lives || 0) >= MAX_LIVES || upgradeTier(session, id) >= MAX_LIVES;
  if (id === 'reinforcements') return (session?.player?.troops || 0) >= MAX_TROOPS;
  if (id === 'damage') return (session?.player?.power || 0) >= MAX_POWER;
  if (id === 'fireRate') return capFireRate(session?.player?.fireRate || 0) >= MAX_FIRE_RATE;
  if (id === 'projectileSpeed') return (session?.player?.bulletSpeed || 0) >= MAX_BULLET_SPEED;
  if (id === 'piercing') return (session?.player?.pierce || 0) >= MAX_PIERCE;
  if (id === 'multishot') return upgradeTier(session, id) >= MAX_PROJECTILES - 1;
  if (id === 'criticalChance') return upgradeTier(session, id) >= 17; // 0.03 x 17 = 0.51 > 0.5 cap
  if (id === 'armor') return (session?.player?.platesMax ?? 0) >= MAX_PLATES;
  if (id === 'ricochet') return upgradeTier(session, id) >= 3;
  if (id === 'shock' || id === 'frost') return upgradeTier(session, id) >= 3;
  if (id === 'heavyOrdnance') return upgradeTier(session, id) >= 8 || (session?.player?.power || 0) >= MAX_POWER;
  if (id === 'logistics') return upgradeTier(session, id) >= 5;
  if (id === 'taming') return upgradeTier(session, id) >= 3;
  if (id === 'veteranTraining') return (session?.player?.troops ?? 0) < 6 || (session.player.troops - (session.player.veterans || 0)) < 2;
  return false; // v2: power, fireRate, troops, pierce, velocity grow polynomially, uncapped
}

export const SHOP_PRICE_EXPONENTS = Object.freeze({
  damage: 2, heavyOrdnance: 2, fireRate: 1.8, reinforcements: 1.35, piercing: 1.9, veteranTraining: 1.55, logistics: 1.35, taming: 1.9,
});

export function shopPrice(id, purchaseCount = 0) {
  const item = SHOP_BY_ID[id];
  if (!item) return Infinity;
  const exponent = SHOP_PRICE_EXPONENTS[id] || 1.7;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.round(item.baseCost * Math.pow(nonnegativeInteger(purchaseCount) + 1, exponent))));
}

export function applyUpgrade(player, id) {
  const next = { ...player };
  if (id === 'reinforcements') next.troops = Math.min(MAX_TROOPS, next.troops + 8);
  else if (id === 'damage') next.power = Math.min(MAX_POWER, next.power + 1);
  else if (id === 'heavyOrdnance') {
    next.power = Math.min(MAX_POWER, next.power + 2);
    next.fireRate = Math.max(1.2, Math.round(next.fireRate * 0.94 * 1000) / 1000);
  }
  else if (id === 'fireRate') next.fireRate = capFireRate(Math.min(MAX_FIRE_RATE, next.fireRate + 0.4));
  else if (id === 'projectileSpeed') next.bulletSpeed = Math.min(MAX_BULLET_SPEED, next.bulletSpeed * 1.15);
  else if (id === 'multishot') next.projectiles = Math.min(MAX_PROJECTILES, next.projectiles + 1);
  else if (id === 'piercing') next.pierce = Math.min(MAX_PIERCE, next.pierce + 1);
  else if (id === 'criticalChance') next.criticalChance = Math.min(0.5, next.criticalChance + 0.03);
  else if (id === 'armor') {
    next.plates = Math.min(MAX_PLATES, (next.plates ?? next.armor ?? 0) + 2);
    next.platesMax = Math.min(MAX_PLATES, (next.platesMax ?? 2) + 2);
    next.armor = next.plates;
  }
  else if (id === 'ricochet') next.ricochet = Math.min(3, (next.ricochet || 0) + 1);
  else if (id === 'shock') next.shock = Math.min(3, (next.shock || 0) + 1);
  else if (id === 'taming') next.taming = Math.min(3, (next.taming || 0) + 1);
  else if (id === 'frost') next.frost = Math.min(3, (next.frost || 0) + 1);
  else if (id === 'veteranTraining') {
    // 2 bodies combine into 1 veteran: troops -1, veterans +1.
    if (next.troops >= 6 && next.troops - (next.veterans || 0) >= 2) { next.troops -= 1; next.veterans = (next.veterans || 0) + 1; }
  }
  else if (id === 'formationDensity') next.formationDensity = Math.min(6, next.formationDensity + 1);
  else if (id === 'frenzyDuration') next.frenzyDuration = Math.min(10, next.frenzyDuration + 0.8);
  else if (id === 'recovery') next.recovery = Math.min(6, next.recovery + 1);
  return next;
}

// Friendly unit roles: each build line fields a visually distinct soldier type in
// the squad (Bryan/Aston playtest, Sep 20). Roles are not cosmetic clones - a role
// only exists in the army when its build line is owned, and slot assignment is
// proportional to line tiers, so the squad's composition IS the build made visible.
export const SQUAD_ROLES = Object.freeze([
  { id: 'rifleman', line: null, label: 'Rifleman' },
  { id: 'heavy', line: 'damage', label: 'Heavy' },
  { id: 'heavy', line: 'heavyOrdnance', label: 'Heavy' },
  { id: 'gunner', line: 'fireRate', label: 'Gunner' },
  { id: 'scatter', line: 'multishot', label: 'Scatter' },
  { id: 'bulwark', line: 'armor', label: 'Bulwark' },
  { id: 'lancer', line: 'piercing', label: 'Lancer' },
  { id: 'marksman', line: 'criticalChance', label: 'Marksman' },
  { id: 'runner', line: 'projectileSpeed', label: 'Runner' },
  { id: 'trick', line: 'ricochet', label: 'Trick' },
]);
export const ROLE_BY_LINE = Object.freeze(Object.fromEntries(SQUAD_ROLES.filter(role => role.line).map(role => [role.line, role.id])));

export function createSquadRoleSelector(session) {
  const lines = buildLines(session)
    .map(id => ({ role: ROLE_BY_LINE[id], tier: upgradeTier(session, id) }))
    .filter(entry => entry.role && entry.tier > 0);
  const total = lines.reduce((sum, entry) => sum + entry.tier, 0);
  return slotIndex => {
    if (!total) return 'rifleman';
    let pick = Math.abs(Math.floor(slotIndex)) % total;
    for (const entry of lines) {
      if (pick < entry.tier) return entry.role;
      pick -= entry.tier;
    }
    return 'rifleman';
  };
}

export function squadRoleForSlot(session, slotIndex) {
  return createSquadRoleSelector(session)(slotIndex);
}

export function purchaseUpgrade(session, id) {
  const unlockWave = ARMORY_UNLOCK_WAVE.get(id);
  if (unlockWave === undefined) return { session, ok: false, reason: 'unknown' };
  if (unlockWave > armoryClearedWave(session)) return { session, ok: false, reason: 'wave-locked' };
  if (isUpgradeCapped(session, id)) return { session, ok: false, reason: 'capped' };
  if (isLineLocked(session, id)) return { session, ok: false, reason: 'line-capped' };
  if ((session.armoryPicks || 0) >= MAX_PICKS_PER_VISIT) return { session, ok: false, reason: 'visit-capped' };
  const count = nonnegativeInteger(session.purchaseCounts?.[id]);
  const availablePoints = nonnegativeInteger(session.points ?? session.skillPoints);
  const cost = shopPrice(id, count);
  // Supply break (Bryan's eco call, Sep 20): interest banked through Logistics
  // is the eco build's stockpile - it buys PAST the item cap, so a hoarded
  // bank converts into survival when a wall arrives. Only the item cap yields:
  // tier, line and visit caps and the full point cost still apply, and the
  // break drains the supply ledger by the purchase's cost.
  const itemCapped = isItemCapped(session, id);
  const supply = Math.min(availablePoints, nonnegativeInteger(session.ecoUnspent));
  const supplyBreak = itemCapped && supply >= cost;
  if (itemCapped && !supplyBreak) return { session, ok: false, reason: 'item-capped' };
  if (availablePoints < cost) return { session, ok: false, reason: 'insufficient', cost };
  const purchaseCounts = { ...(session.purchaseCounts || {}), [id]: count + 1 };
  const upgradeTiers = { ...(session.upgradeTiers || {}), [id]: upgradeTier(session, id) + 1 };
  const next = {
    ...session,
    points: availablePoints - cost,
    purchaseCounts,
    upgradeTiers,
    ecoUnspent: Math.min(availablePoints - cost, Math.max(0, supply - (supplyBreak ? cost : 0))),
    armoryPicks: (session.armoryPicks || 0) + 1,
  };
  if (id === 'extraLife') next.lives = Math.min(MAX_LIVES, (session.lives || 0) + 1);
  else next.player = applyUpgrade(session.player, id);
  return { session: next, ok: true, reason: 'purchased', cost };
}

export const GATE_LIBRARY = Object.freeze([
  { id: 'ranks', title: '+10 SQUAD', subtitle: 'REINFORCEMENTS', tone: 'blue', effects: [{ stat: 'troops', mode: 'add', value: 10 }] },
  { id: 'loss', title: '−6 SQUAD', subtitle: 'CASUALTIES', tone: 'red', effects: [{ stat: 'troops', mode: 'add', value: -6 }] },
  { id: 'rapid-ranks', title: '+16 SQUAD / −12% FIRE RATE', subtitle: 'BIGGER, SLOWER', tone: 'cyan', effects: [{ stat: 'troops', mode: 'add', value: 16 }, { stat: 'fireRate', mode: 'multiply', value: 0.88 }] },
  { id: 'glass-cannon', title: '+1 POWER / WIDE FORM', subtitle: 'HARDER, SPREAD OUT', tone: 'gold', effects: [{ stat: 'power', mode: 'add', value: 1 }, { stat: 'formationDensity', mode: 'add', value: -1 }] },
  { id: 'fortify', title: '+6 PLATES / −2 SQUAD', subtitle: 'TOUGHER, FEWER', tone: 'steel', effects: [{ stat: 'plates', mode: 'add', value: 6 }, { stat: 'troops', mode: 'add', value: -2 }] },
  { id: 'overclock', title: '+22% FIRE RATE / −3 PLATES', subtitle: 'FASTER, FRAGILE', tone: 'purple', effects: [{ stat: 'fireRate', mode: 'multiply', value: 1.22 }, { stat: 'plates', mode: 'add', value: -3 }] },
  { id: 'velocity-trade', title: '+25% SHOT SPEED / −4 SQUAD', subtitle: 'HARDER SHOTS, FEWER', tone: 'cyan', effects: [{ stat: 'bulletSpeed', mode: 'multiply', value: 1.25 }, { stat: 'troops', mode: 'add', value: -4 }] },
]);

// Multiplier gates sit outside the library: they are placed by rule, never
// drawn from the ordinary mix. Doubling is kept for a squad that is thin for
// the wave, so it is a way back and not a snowball. Tripling is for everyone,
// once a chapter, and the extra soldiers march off when the wave is over.
export const DOUBLE_GATE = Object.freeze({ id: 'double', title: '×2 SQUAD', subtitle: 'DOUBLED FOR GOOD', tone: 'gold', effects: Object.freeze([Object.freeze({ stat: 'troops', mode: 'multiply', value: 2 })]) });
export const TRIPLE_GATE = Object.freeze({ id: 'triple', title: '×3 SQUAD / THIS WAVE ONLY', subtitle: 'THEY MARCH OFF AFTER THE WAVE', tone: 'gold', effects: Object.freeze([Object.freeze({ stat: 'troops', mode: 'multiply', value: 3 })]), borrowed: true });
export const thinSquad = wave => Math.round(10 + Math.max(1, wave) * 4);

/** The multiplier due at this encounter, or null. `offered` holds what this chapter has already shown. */
export function multiplierGate(wave, player, offered = {}) {
  const chapter = Math.ceil(wave / 3);
  if (wave >= 5 && wave % 3 === 2 && offered.triple !== chapter) return TRIPLE_GATE;
  if (wave >= 2 && offered.double !== chapter && player.troops <= thinSquad(wave)) return DOUBLE_GATE;
  return null;
}

/** What is left of borrowed soldiers once the wave is over: they fall first. */
export function returnBorrowed(player, lostSince = 0) {
  const leaving = Math.min(Math.max(0, (player.borrowed || 0) - Math.max(0, lostSince)), Math.max(0, player.troops - 1));
  const troops = player.troops - leaving;
  return { leaving, player: { ...player, troops, veterans: Math.min(player.veterans || 0, troops), borrowed: 0 } };
}

export function applyGate(player, gate) {
  const next = { ...player };
  const effects = gate.effects || legacyGateEffects(gate);
  for (const effect of effects) {
    // Old gate fixtures use `armor`. Plating is the live resource; keep the
    // current plates, regenerating capacity and compatibility HUD alias in sync.
    const stat = effect.stat === 'armor' ? 'plates' : effect.stat;
    const current = Number(next[stat]) || 0;
    next[stat] = effect.mode === 'multiply' ? current * effect.value : current + effect.value;
    if (stat === 'plates') {
      const capacity = next.platesMax ?? current;
      next.platesMax = effect.mode === 'multiply' ? capacity * effect.value : capacity + effect.value;
    }
  }
  next.troops = clamp(Math.round(next.troops), 1, MAX_TROOPS);
  next.veterans = Math.min(next.veterans || 0, next.troops);
  next.power = clamp(next.power, 1, MAX_POWER);
  next.fireRate = capFireRate(clamp(next.fireRate, 1.5, MAX_FIRE_RATE));
  next.bulletSpeed = clamp(next.bulletSpeed, 0.65, MAX_BULLET_SPEED);
  next.platesMax = clamp(Math.round(next.platesMax ?? next.plates ?? next.armor), 0, MAX_PLATES);
  next.plates = clamp(Math.round(next.plates ?? next.armor), 0, next.platesMax);
  next.armor = next.plates;
  next.formationDensity = clamp(Math.round(next.formationDensity), MIN_FORMATION_DENSITY, 6);
  return next;
}

export function isGateEffective(player, gate) {
  const after = applyGate(player, gate);
  // Do not advertise a saturated benefit or a cost the squad cannot pay.
  // Gate generation uses the current build; the collision path still clamps
  // safely if combat changes the squad while a gate is approaching.
  return (gate.effects || legacyGateEffects(gate)).every(effect => {
    const stat = effect.stat === 'armor' ? 'plates' : effect.stat;
    const current = Number(player[stat]) || 0;
    const expected = effect.mode === 'multiply' ? current * effect.value : current + effect.value;
    return Math.abs(after[stat] - expected) < 1e-9 && Math.abs(after[stat] - current) > 1e-9;
  });
}

function legacyGateEffects(gate) {
  if (gate.kind === 'troops') return [{ stat: 'troops', mode: 'add', value: gate.value }];
  if (gate.kind === 'troopsMul') return [{ stat: 'troops', mode: 'multiply', value: gate.value }];
  if (gate.kind === 'power') return [{ stat: 'power', mode: 'add', value: gate.value }];
  if (gate.kind === 'rate') return [{ stat: 'fireRate', mode: 'multiply', value: 1 + gate.value }];
  if (gate.kind === 'slow') return [{ stat: 'fireRate', mode: 'multiply', value: 1 - gate.value }];
  return [];
}

export function makeGatePair(rng, waveIndex = 1, player) {
  if (waveIndex <= 1) return [GATE_LIBRARY[0], GATE_LIBRARY[1]].map(item => ({ ...item, effects: item.effects.map(effect => ({ ...effect })) }));
  const available = GATE_LIBRARY.slice(2).filter(gate => !player || isGateEffective(player, gate));
  // At an extreme supported build a stat trade may no longer be possible.
  // Offer an honest squad option; unused lanes remain neutral, never a fake trade.
  if (available.length < 2) available.push(...GATE_LIBRARY.slice(0, 2).filter(gate => !player || isGateEffective(player, gate)));
  const result = [];
  while (result.length < 2 && available.length) result.push(available.splice(Math.min(available.length - 1, Math.floor(rng() * available.length)), 1)[0]);
  return result.map(item => ({ ...item, effects: item.effects.map(effect => ({ ...effect })) }));
}

export function makeGateEncounter(id, options, y = -0.06, rng = () => 0.5) {
  const neutralLane = clamp(Math.floor(rng() * 3), 0, 2);
  const occupied = [0, 1, 2].filter(lane => lane !== neutralLane);
  if (rng() < 0.5) occupied.reverse();
  return {
    id,
    y,
    resolved: false,
    selected: null,
    neutralLane,
    gates: options.slice(0, 2).map((gate, index) => ({
      ...gate,
      lane: occupied[index],
      x: laneCenter(occupied[index]),
      w: LANE_HALF_WIDTH * 2,
    })),
  };
}

export function resolveGateEncounter(encounter, playerX) {
  if (encounter.resolved) return { encounter, gate: null };
  const gate = encounter.gates.find(option => laneContains(option.lane, playerX)) || null;
  return {
    encounter: { ...encounter, resolved: true, selected: gate?.id || gate?.kind || null },
    gate,
  };
}

export function gateText(gate) {
  if (gate.title) return gate.title;
  if (typeof gate.label === 'function') return gate.label(gate.value);
  return String(gate.value ?? '');
}

export function pickBossRewards(rng, session) {
  // Free boss rewards bypass build breadth/item limits, but never grant a
  // capped stat or the mutually exclusive Damage/Ordnance weapon form.
  const cleared = armoryClearedWave(session);
  const source = SHOP_CATALOG.filter(item => ARMORY_UNLOCK_WAVE.get(item.id) <= cleared
    && item.id !== 'veteranTraining' && !isUpgradeCapped(session, item.id) && !exclusiveLockFor(session, item.id));
  const choices = [];
  const pool = [...source];
  // A free reward should not force a new fourth line and lock out the player's
  // planned build. Keep one useful owned line available; when every owned line
  // is capped, a meaningful utility reward is the non-locking fallback.
  const owned = source.filter(item => !UTILITY_UPGRADES.includes(item.id) && upgradeTier(session, item.id) > 0);
  const safeChoice = owned.length ? owned : source.filter(item => UTILITY_UPGRADES.includes(item.id));
  while (choices.length < 3 && pool.length) {
    const options = choices.length === 0 && safeChoice.length ? safeChoice : pool;
    const item = options[Math.floor(rng() * options.length)];
    pool.splice(pool.indexOf(item), 1);
    const tier = upgradeTier(session, item.id) + 1;
    choices.push({ ...item, tier, tierLabel: `TIER ${tier}`, description: item.short });
  }
  return choices;
}

export const pickUpgradeSet = (rng, session = createCleanRun(0)) => pickBossRewards(rng, session);

export function applyBossReward(session, id) {
  const unlockWave = ARMORY_UNLOCK_WAVE.get(id);
  if (unlockWave === undefined || unlockWave > armoryClearedWave(session)
    || isUpgradeCapped(session, id) || exclusiveLockFor(session, id)) return session;
  const next = {
    ...session,
    upgradeTiers: { ...(session.upgradeTiers || {}), [id]: upgradeTier(session, id) + 1 },
  };
  if (id === 'extraLife') next.lives = Math.min(MAX_LIVES, (session.lives || 0) + 1);
  else next.player = applyUpgrade(session.player, id);
  return next;
}

export function visibleSquadCount(troops, formationDensity = 0) {
  const count = Math.max(1, Math.round(Number.isFinite(troops) ? troops : 1));
  // Faithful 1:1 up to 36, then half-rate growth to the cap: big armies read as
  // big armies (roughly double the old 24-soldier ceiling at late-run counts)
  // while the formation stays legible. Formation density raises the cap.
  const base = count <= 36 ? count : 36 + Math.floor((count - 36) / 2);
  const cap = Math.min(MAX_VISIBLE_SQUAD, 52 + Math.max(0, formationDensity) * 2);
  return Math.min(base, cap);
}

// A displayed soldier represents a share of an oversized squad. Preserve the
// total ordinary/veteran firing strength without creating thousands of actors
// or granting every displayed slot veteran barrels when only a minority of
// the actual squad is trained. Firing and drawing must use the same grouping.
export function squadRepresentation(troops, veterans = 0, formationDensity = 0) {
  const total = nonnegativeInteger(troops, MAX_TROOPS);
  if (!total) return [];
  const trained = nonnegativeInteger(veterans, total);
  const count = visibleSquadCount(total, formationDensity);
  let trainedSlots = trained === 0 ? 0 : Math.max(1, Math.round(count * trained / total));
  if (trained < total) trainedSlots = Math.min(count - 1, trainedSlots);
  else trainedSlots = count;
  const veteranIndices = new Set();
  for (let index = 0; index < trainedSlots; index += 1) veteranIndices.add(Math.floor(index * count / trainedSlots));
  const ordinarySlots = count - trainedSlots;
  return Array.from({ length: count }, (_, index) => {
    const veteran = veteranIndices.has(index);
    return {
      index, veteran,
      bodies: veteran ? trained / trainedSlots : (total - trained) / ordinarySlots,
    };
  });
}

export function squadColumnCount(visibleCount, formationDensity = 0) {
  const count = Math.max(1, Math.round(visibleCount));
  const compactBonus = Math.max(0, Math.floor(formationDensity / 2));
  if (count <= 3) return count;
  if (count <= 8) return 4;
  if (count <= 18) return 6 + compactBonus;
  if (count <= 36) return 8 + compactBonus;
  return 10 + compactBonus;
}

export function applyTroopDamage(player, amount) {
  const next = { ...player };
  if (next.protectedFor > 0) return { player: next, absorbed: 0, lost: 0, protected: true };
  const incoming = Number.isFinite(amount) ? clamp(Math.round(amount), 0, MAX_ENEMY_STAT) : 0;
  const platesAvailable = Math.max(0, Math.round(next.plates ?? next.armor ?? 0));
  const plateAbsorb = Math.min(incoming, platesAvailable * PLATE_CAPACITY);
  const platesUsed = Math.ceil(plateAbsorb / PLATE_CAPACITY);
  next.plates = platesAvailable - platesUsed;
  next.armor = next.plates; // legacy alias, removed with the render integration
  const remaining = incoming - plateAbsorb;
  const lost = Math.min(next.troops, remaining);
  next.troops = Math.max(0, next.troops - remaining);
  // Veterans hold the line: they are always the last bodies lost.
  next.veterans = Math.min(next.veterans || 0, next.troops);
  return { player: next, absorbed: plateAbsorb, lost, protected: false };
}

export function stateAfterTroopDamage(player, activeState, lives = 0) {
  if (player.troops > 0 || !ACTIVE_STATES.includes(activeState)) return activeState;
  return lives > 0 ? GAME_STATE.RECOVERY : GAME_STATE.GAME_OVER;
}

export function stateAfterBossDefeat() {
  return GAME_STATE.BOSS_REWARD;
}

export function enemyReward(type, killCount = 0, density = 1) {
  const table = {
    grunt: { points: 13, frenzy: 1 },
    gunner: { points: 19, frenzy: 1 },
    shield: { points: 26, frenzy: 2 },
    heavy: { points: 39, frenzy: 3 },
    demolition: { points: 49, frenzy: 3 },
    sprinter: { points: 15, frenzy: 1 },
    reflector: { points: 30, frenzy: 2 },
    swarmer: { points: 16, frenzy: 1 },
    warden: { points: 34, frenzy: 2 },
    bulwark: { points: 44, frenzy: 2 },
    sapper: { points: 22, frenzy: 1 },
    technical: { points: 46, frenzy: 2 },
    transport: { points: 80, frenzy: 3 },
  };
  const reward = { ...(table[type] || table.grunt) };
  reward.points = Math.max(1, Math.round(reward.points / Math.max(0.25, density)));
  if (killCount > 0 && killCount % 20 === 0) reward.points += 40;
  return reward;
}

export function claimKillReward(enemy, killCount = 0, density = 1) {
  if (enemy.rewarded) return { enemy, reward: null };
  const reward = enemyReward(enemy.type, killCount, density);
  // Melt-swarm enemies spawn in larger numbers, so each pays proportionally
  // less to keep the points economy on the calibrated curve.
  if (enemy.rewardFactor && enemy.rewardFactor !== 1) reward.points = Math.max(1, Math.round(reward.points * enemy.rewardFactor));
  return { enemy: { ...enemy, rewarded: true }, reward };
}

export function reviveSession(session) {
  if ((session.lives || 0) <= 0) return { session, revived: false };
  const mode = DIFFICULTIES[normalizeDifficulty(session.difficulty)];
  // A reserve brings back a share of the squad that started the wave. A fixed
  // handful was no second chance at all once waves needed a hundred rifles.
  const troops = Math.min(MAX_TROOPS, Math.max(mode.recoveryTroops, Math.round((session.waveTroops || 0) * mode.recoveryShare)) + (session.player.recovery || 0) * 3);
  return {
    revived: true,
    session: {
      ...session,
      lives: session.lives - 1,
      phase: GAME_STATE.RECOVERY,
      player: { ...session.player, troops, protectedFor: 3 },
      recoveryTime: 3,
    },
  };
}

export function createCleanRun(seed = 0, difficulty = 'veteran') {
  const mode = normalizeDifficulty(difficulty);
  return {
    seed: seed >>> 0,
    difficulty: mode,
    wave: 1,
    waveIndex: 0,
    phase: GAME_STATE.PLAYING,
    state: GAME_STATE.PLAYING,
    resumeState: null,
    player: initialPlayer(),
    points: 0,
    score: 0,
    skillPoints: 0,
    bossesDefeated: 0,
    lives: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    purchaseCounts: {},
    upgradeTiers: {},
    ecoUnspent: 0,
    recoveryTime: 0,
    frenzy: 0,
    frenzyTimer: 0,
    frenzyAge: 0,
    frenzyFade: 0,
    compact: 0,
    waveTime: 0,
    bossTime: 0,
    spawnTimer: 0.4,
    gateTimer: 3.2,
    enemiesSpawned: 0,
    bullets: [],
    enemyBullets: [],
    enemies: [],
    pendingDescendants: [],
    gates: [],
    hazards: [],
    particles: [],
    floaters: [],
    muzzleFlashes: [],
    boss: null,
    telegraphs: [],
  };
}
