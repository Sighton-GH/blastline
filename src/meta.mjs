// Blastline meta-progression (v2): persistent profile, permanent upgrade tracks,
// and the offline salvage cache. Pure functions + localStorage persistence.
import { LOOK_BY_ID } from './squad-looks.mjs';

export const META_KEY = 'blastline.profile.v1';
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000; // 8h cache cap
export const OFFLINE_BASE_PER_HOUR = 10;

export const META_TRACKS = Object.freeze([
  Object.freeze({ id: 'startingPower', title: 'Veteran Rifles', short: '+1 power / 4 tiers', maxTier: 20, baseCost: 40, effect: tiers => Math.floor(tiers / 4) }),
  Object.freeze({ id: 'startingTroops', title: 'Standing Reserve', short: '+4 squad / tier', maxTier: 20, baseCost: 35, effect: tiers => tiers * 4 }),
  Object.freeze({ id: 'salvageRate', title: 'Scavengers', short: '+4% salvage / tier', maxTier: 25, baseCost: 30, effect: tiers => 1 + tiers * 0.04 }),
  Object.freeze({ id: 'offlineRate', title: 'Supply Lines', short: '+6% cache / tier', maxTier: 25, baseCost: 30, effect: tiers => 1 + tiers * 0.06 }),
  Object.freeze({ id: 'startingPlates', title: 'Riot Shields', short: '+1 plate / 2 tiers', maxTier: 12, baseCost: 35, effect: tiers => Math.floor(tiers / 2) }),
  Object.freeze({ id: 'startingPoints', title: 'Quartermaster', short: '+50 points / tier', maxTier: 12, baseCost: 40, effect: tiers => tiers * 50 }),
  Object.freeze({ id: 'frenzyTime', title: 'Adrenaline', short: '+0.1 s Frenzy / tier', maxTier: 15, baseCost: 45, effect: tiers => tiers / 10 }),
  Object.freeze({ id: 'missionRate', title: 'Contracts', short: '+8% missions / tier', maxTier: 20, baseCost: 30, effect: tiers => 1 + tiers * 0.08 }),
]);

export const META_BY_ID = Object.freeze(Object.fromEntries(META_TRACKS.map(track => [track.id, track])));

export function defaultProfile() {
  return { salvage: 0, tiers: {}, earned: 0, best: { wave: 0, score: 0 }, lastSeen: 0, runs: 0, looks: [], look: 'blue' };
}

function nonnegativeInteger(value, max = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(max, Math.floor(value))) : 0;
}

export function normalizeProfile(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaultProfile();
  const tiers = {};
  for (const track of META_TRACKS) {
    const tier = nonnegativeInteger(value.tiers?.[track.id], track.maxTier);
    if (tier > 0) tiers[track.id] = tier;
  }
  return {
    salvage: nonnegativeInteger(value.salvage), earned: nonnegativeInteger(value.earned),
    tiers, best: { wave: nonnegativeInteger(value.best?.wave), score: nonnegativeInteger(value.best?.score) },
    lastSeen: nonnegativeInteger(value.lastSeen), runs: nonnegativeInteger(value.runs),
    looks: Array.isArray(value.looks) ? [...new Set(value.looks.filter(id => LOOK_BY_ID[id]?.cost))] : [],
    look: LOOK_BY_ID[value.look] ? value.look : 'blue',
  };
}

export function loadProfile(storage) {
  try {
    const raw = (storage === undefined ? globalThis.localStorage : storage)?.getItem(META_KEY);
    if (!raw) return defaultProfile();
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile, storage) {
  const safe = normalizeProfile(profile);
  try { (storage === undefined ? globalThis.localStorage : storage)?.setItem(META_KEY, JSON.stringify(safe)); } catch { /* private mode: session-only profile */ }
  return safe;
}

export function metaTier(profile, id) {
  const track = META_BY_ID[id];
  return track ? nonnegativeInteger(profile?.tiers?.[id], track.maxTier) : 0;
}

export function metaCost(id, tier) {
  const track = META_BY_ID[id];
  if (!track) return Infinity;
  return Math.round(track.baseCost * Math.pow(nonnegativeInteger(tier, track.maxTier) + 1, 1.6));
}

export function purchaseMeta(profile, id) {
  const track = META_BY_ID[id];
  if (!track) return { profile, ok: false, reason: 'unknown' };
  const tier = metaTier(profile, id);
  if (tier >= track.maxTier) return { profile, ok: false, reason: 'capped' };
  const cost = metaCost(id, tier);
  if (nonnegativeInteger(profile.salvage) < cost) return { profile, ok: false, reason: 'insufficient', cost };
  return { profile: { ...profile, salvage: profile.salvage - cost, tiers: { ...profile.tiers, [id]: tier + 1 } }, ok: true, cost };
}

// Salvage earned when a run ends.
// `pay` is what the difficulty is worth: Elite pays more for the same score.
export function salvageForRun({ score = 0, bossesDefeated = 0, wave = 1, pay = 1 } = {}, profile = defaultProfile()) {
  const rate = META_BY_ID.salvageRate.effect(metaTier(profile, 'salvageRate'));
  const base = Math.max(1, Math.floor(nonnegativeInteger(score) / 500) + nonnegativeInteger(bossesDefeated) * 6 + Math.floor(nonnegativeInteger(wave) / 2));
  return nonnegativeInteger(Math.round(base * rate * pay));
}

// Offline cache: accrues while away, claimed on return.
export function offlineAccrual(profile, now = Date.now()) {
  const timestamp = nonnegativeInteger(now);
  const lastSeen = nonnegativeInteger(profile?.lastSeen) || timestamp;
  const elapsed = Math.max(0, Math.min(OFFLINE_CAP_MS, timestamp - lastSeen));
  const rate = META_BY_ID.offlineRate.effect(metaTier(profile, 'offlineRate'));
  const salvage = Math.floor((elapsed / 3_600_000) * OFFLINE_BASE_PER_HOUR * rate);
  return { salvage, capped: timestamp - lastSeen >= OFFLINE_CAP_MS, elapsedMs: elapsed };
}

// Run-start bonuses from permanent tracks.
export function startingBonuses(profile) {
  return {
    power: META_BY_ID.startingPower.effect(metaTier(profile, 'startingPower')),
    troops: META_BY_ID.startingTroops.effect(metaTier(profile, 'startingTroops')),
    plates: META_BY_ID.startingPlates.effect(metaTier(profile, 'startingPlates')),
    points: META_BY_ID.startingPoints.effect(metaTier(profile, 'startingPoints')),
    frenzy: META_BY_ID.frenzyTime.effect(metaTier(profile, 'frenzyTime')),
  };
}

export function recordRunEnd(profile, { score = 0, wave = 1, bossesDefeated = 0, missions = 0, pay = 1 } = {}, now = Date.now()) {
  profile = normalizeProfile(profile);
  score = nonnegativeInteger(score);
  wave = nonnegativeInteger(wave);
  const missionPay = Math.round(nonnegativeInteger(missions) * META_BY_ID.missionRate.effect(metaTier(profile, 'missionRate')));
  const earned = salvageForRun({ score, bossesDefeated, wave, pay }, profile) + missionPay;
  const best = {
    wave: Math.max(profile.best.wave, wave),
    score: Math.max(profile.best.score, score),
  };
  const salvage = nonnegativeInteger(profile.salvage + earned);
  return { profile: { ...profile, salvage, earned: nonnegativeInteger(profile.earned + earned), best, lastSeen: nonnegativeInteger(now), runs: nonnegativeInteger(profile.runs + 1) }, earned, missionPay, credited: salvage - profile.salvage };
}
