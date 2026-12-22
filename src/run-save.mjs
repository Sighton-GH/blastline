// Resume-where-you-left-off: one checkpoint of the run in progress, kept in
// this browser's localStorage. A checkpoint is taken at the start of each wave
// and while the between-wave Armory is open, so a resumed run restarts the
// wave it was on (or reopens that Armory) with the same build and totals.
// Live combat entities are never saved. Anything unexpected is ignored.
import { isDay, normalizeFeats, normalizeMissions } from './missions.mjs';
import { SHOP_BY_ID, DIFFICULTIES, MAX_LIVES, MAX_TROOPS, MIN_FORMATION_DENSITY, upgradeTier } from './core.mjs';

export const RUN_SAVE_KEY = 'blastline.run.v1';
export const RUN_SAVE_VERSION = 1;
const KINDS = new Set(['wave', 'armory']);
const RUN_COUNTERS = ['points', 'score', 'skillPoints', 'bossesDefeated', 'kills', 'bestCombo', 'ecoUnspent'];
const PLAYER_NUMBERS = ['troops', 'power', 'fireRate', 'projectiles', 'bulletSpeed', 'pierce', 'criticalChance', 'armor',
  'plates', 'platesMax', 'ricochet', 'shock', 'frost', 'formationDensity', 'veterans', 'frenzyDuration', 'recovery', 'speed'];

const LOSS_CAUSES = ['breach', 'lane', 'hazard', 'reflect', 'enemy'];

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const counter = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
  ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)) : null;
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;

function tierMap(value) {
  if (!isRecord(value)) return null;
  const out = {};
  for (const [id, tier] of Object.entries(value)) {
    const safe = counter(tier);
    if (!SHOP_BY_ID[id] || safe === null) return null;
    if (safe > 0) out[id] = safe;
  }
  return out;
}

// Only used for one line on the results screen, so bad entries are dropped.
function lossMap(value) {
  const out = {};
  for (const cause of LOSS_CAUSES) { const lost = counter(value?.[cause]); if (lost) out[cause] = lost; }
  return out;
}

export function serializeRunCheckpoint(run, { kind = 'wave', armoryMode = 'shop', rewardPicked = false, now = Date.now() } = {}) {
  const player = {};
  for (const key of PLAYER_NUMBERS) if (finite(run.player?.[key]) !== null) player[key] = run.player[key];
  const inArmory = kind === 'armory';
  const freePick = inArmory && armoryMode === 'reward' && !rewardPicked && Array.isArray(run.rewardChoices) && run.rewardChoices.length > 0;
  return {
    version: RUN_SAVE_VERSION, kind, savedAt: now,
    seed: run.seed >>> 0, difficulty: run.difficulty, wave: run.wave, lives: run.lives,
    ...Object.fromEntries(RUN_COUNTERS.map(key => [key, run[key] || 0])),
    purchaseCounts: { ...(run.purchaseCounts || {}) }, upgradeTiers: { ...(run.upgradeTiers || {}) },
    player,
    armoryPicks: inArmory ? run.armoryPicks || 0 : 0,
    lossesBy: lossMap(run.lossesBy),
    missions: normalizeMissions(run.missions), feats: normalizeFeats(run.feats), daily: isDay(run.daily) ? run.daily : null,
    rewardChoices: freePick ? run.rewardChoices.map(item => item.id) : null,
  };
}

// Returns a sanitized checkpoint, or null for anything missing, old or damaged.
export function parseRunCheckpoint(raw) {
  let data;
  try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  if (!isRecord(data) || data.version !== RUN_SAVE_VERSION || !KINDS.has(data.kind)) return null;
  if (!Object.hasOwn(DIFFICULTIES, data.difficulty)) return null;
  const wave = counter(data.wave), lives = counter(data.lives), seed = counter(data.seed);
  if (!wave || wave < 1 || lives === null || lives > MAX_LIVES || seed === null || seed > 0xffffffff) return null;
  const totals = {};
  for (const key of RUN_COUNTERS) { totals[key] = counter(data[key] ?? 0); if (totals[key] === null) return null; }
  const purchaseCounts = tierMap(data.purchaseCounts), upgradeTiers = tierMap(data.upgradeTiers);
  if (!purchaseCounts || !upgradeTiers || !isRecord(data.player)) return null;
  const player = {};
  for (const key of PLAYER_NUMBERS) {
    if (data.player[key] === undefined) continue;
    const value = finite(data.player[key]);
    if (value === null) return null;
    // Loose ranks count down from zero. Everything else starts there.
    if (value < 0 && key !== 'formationDensity') return null;
    player[key] = key === 'formationDensity' ? Math.max(MIN_FORMATION_DENSITY, value) : value;
  }
  if (!(player.troops >= 1)) return null;
  player.troops = Math.min(MAX_TROOPS, Math.floor(player.troops));
  const armoryPicks = counter(data.armoryPicks ?? 0);
  if (armoryPicks === null) return null;
  let rewardChoices = null;
  if (data.kind === 'armory' && Array.isArray(data.rewardChoices) && data.rewardChoices.length) {
    if (!data.rewardChoices.every(id => typeof id === 'string' && SHOP_BY_ID[id])) return null;
    rewardChoices = data.rewardChoices.slice(0, 3);
  }
  return { version: RUN_SAVE_VERSION, kind: data.kind, savedAt: counter(data.savedAt) ?? 0, seed, difficulty: data.difficulty,
    wave, lives, ...totals, purchaseCounts, upgradeTiers, player, armoryPicks, rewardChoices, lossesBy: lossMap(data.lossesBy),
    missions: normalizeMissions(data.missions), feats: normalizeFeats(data.feats), daily: isDay(data.daily) ? data.daily : null };
}

// Rebuild the free boss-reward offer exactly as it was shown.
export function restoreRewardChoices(ids, session) {
  return (ids || []).filter(id => SHOP_BY_ID[id]).map(id => {
    const tier = upgradeTier(session, id) + 1;
    return { ...SHOP_BY_ID[id], tier, tierLabel: `TIER ${tier}`, description: SHOP_BY_ID[id].short };
  });
}

export function loadRunCheckpoint(storage = globalThis.localStorage) {
  try { return parseRunCheckpoint(storage?.getItem(RUN_SAVE_KEY) ?? null); } catch { return null; }
}

export function writeRunCheckpoint(checkpoint, storage = globalThis.localStorage) {
  try { storage?.setItem(RUN_SAVE_KEY, JSON.stringify(checkpoint)); return true; } catch { return false; }
}

export function clearRunCheckpoint(storage = globalThis.localStorage) {
  try { storage?.removeItem(RUN_SAVE_KEY); } catch { /* storage unavailable: nothing to clear */ }
}
