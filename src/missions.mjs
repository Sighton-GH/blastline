// Missions: three short goals dealt from the run's own seed. Each pays salvage
// when the run ends. Also the daily run: one seed a day, the same for everyone.
import { clamp } from './core.mjs';

const count = value => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

// Four steps of difficulty. Which one a player gets follows their best wave, so
// a first run gets goals a first run can reach.
const KINDS = Object.freeze([
  Object.freeze({ id: 'kills', steps: [150, 600, 1600, 3200], text: n => `Defeat ${n.toLocaleString('en-US')} enemies`, read: run => run.kills }),
  Object.freeze({ id: 'streak', steps: [40, 100, 200, 300], text: n => `Reach a ${n} kill streak`, read: run => run.bestCombo }),
  Object.freeze({ id: 'flawless', steps: [1, 2, 3, 4], text: n => `Clear ${n === 1 ? 'a wave' : `${n} waves`} without losing a soldier`, read: run => run.feats?.flawless }),
  Object.freeze({ id: 'frenzy', steps: [2, 6, 11, 18], text: n => `Set off Frenzy ${n} times`, read: run => run.feats?.frenzy }),
  Object.freeze({ id: 'gates', steps: [3, 8, 14, 20], text: n => `Steer through ${n} gates`, read: run => run.feats?.gates }),
  Object.freeze({ id: 'stagger', steps: [1, 2, 4, 6], text: n => `Stagger a boss ${n === 1 ? 'once' : `${n} times`} through its weak spot`, read: run => run.feats?.stagger }),
  Object.freeze({ id: 'bosses', steps: [1, 2, 3, 4], text: n => `Beat ${n === 1 ? 'a boss' : `${n} bosses`}`, read: run => run.bossesDefeated }),
]);
const KIND_BY_ID = Object.freeze(Object.fromEntries(KINDS.map(kind => [kind.id, kind])));
export const FEATS = Object.freeze(['flawless', 'frenzy', 'gates', 'stagger']);
export const MISSION_PAY = Object.freeze([40, 90, 170, 280]);

const mix = (seed, salt) => {
  let value = Math.imul((seed >>> 0) ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
};

export const missionStep = bestWave => count(bestWave) < 5 ? 0 : count(bestWave) < 8 ? 1 : count(bestWave) < 12 ? 2 : 3;

/** Three different goals: one a step easier, two at the player's own step. */
export function dealMissions(seed, step = 0) {
  const level = clamp(count(step), 0, 3), pool = KINDS.slice(), dealt = [];
  while (dealt.length < 3) {
    const kind = pool.splice(Math.floor(mix(seed, 90 + dealt.length) * pool.length), 1)[0];
    const at = Math.max(0, level - (dealt.length === 0 ? 1 : 0));
    dealt.push({ id: kind.id, target: kind.steps[at], pay: MISSION_PAY[at] });
  }
  return dealt;
}

export function missionView(mission, run) {
  const kind = KIND_BY_ID[mission.id], have = Math.min(mission.target, count(kind.read(run)));
  return { id: mission.id, text: kind.text(mission.target), pay: mission.pay, have, target: mission.target, done: have >= mission.target };
}

export function missionPay(run) {
  return (run.missions || []).reduce((sum, mission) => sum + (missionView(mission, run).done ? mission.pay : 0), 0);
}

/** Goals reached since the last look, each reported once. */
export function newlyDone(run) {
  const announced = run.missionsAnnounced ||= [], fresh = [];
  for (const mission of run.missions || []) {
    if (announced.includes(mission.id)) continue;
    const view = missionView(mission, run);
    if (view.done) { announced.push(mission.id); fresh.push(view); }
  }
  return fresh;
}

/** Keep only goals this version knows, exactly as they were dealt. */
export function normalizeMissions(value) {
  if (!Array.isArray(value)) return null;
  const seen = new Set(), out = [];
  for (const item of value.slice(0, 3)) {
    const kind = KIND_BY_ID[item?.id], at = kind ? kind.steps.indexOf(item.target) : -1;
    if (at < 0 || seen.has(item.id)) return null;
    seen.add(item.id);
    out.push({ id: item.id, target: item.target, pay: MISSION_PAY[at] });
  }
  return out.length ? out : null;
}

export function normalizeFeats(value) {
  const out = {};
  for (const feat of FEATS) { const n = count(value?.[feat]); if (n) out[feat] = n; }
  return out;
}

// --- The daily run -----------------------------------------------------------
export const DAILY_KEY = 'blastline.daily.v1';
export const DAILY_STEP = 1;
export const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));

/** One calendar day for the whole world, so two friends always share a run. */
export const dailyDate = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function dailySeed(date) {
  let hash = 0x811c9dc5;
  for (const letter of `blastline ${date}`) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
}

export function dailyLabel(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function normalizeDaily(value) {
  if (!value || !isDay(value.date)) return null;
  return { date: value.date, score: count(value.score), wave: count(value.wave), tries: count(value.tries) };
}

export function loadDaily(storage) {
  try { return normalizeDaily(JSON.parse((storage === undefined ? globalThis.localStorage : storage)?.getItem(DAILY_KEY) || 'null')); } catch { return null; }
}

/** Today's best on this device, or null when today has not been played. */
export const dailyBest = (stored, date) => stored?.date === date ? stored : null;

export function recordDaily(stored, { date, score = 0, wave = 1 }, storage) {
  const before = dailyBest(stored, date);
  const next = { date, score: Math.max(before?.score || 0, count(score)), wave: Math.max(before?.wave || 0, count(wave)), tries: (before?.tries || 0) + 1 };
  // Finishing yesterday's run after midnight must not wipe out today's best.
  if (stored && stored.date > date) return { daily: stored, best: false };
  try { (storage === undefined ? globalThis.localStorage : storage)?.setItem(DAILY_KEY, JSON.stringify(next)); } catch { /* session only */ }
  return { daily: next, best: Boolean(before) && count(score) > before.score };
}
