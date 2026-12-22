// The short loops that make a run hard to put down: streaks that keep climbing,
// a Frenzy meter to fill, and a reason to press REDEPLOY. Pure rules only.

const STREAK_STEPS = Object.freeze([
  { kills: 5, multiplier: 2, name: null },
  { kills: 10, multiplier: 3, name: 'ON FIRE' },
  { kills: 15, multiplier: 4, name: null },
  { kills: 20, multiplier: 5, name: 'RAMPAGE' },
  { kills: 40, multiplier: 6, name: 'UNSTOPPABLE' },
  { kills: 75, multiplier: 7, name: 'BRIDGE BREAKER' },
  { kills: 120, multiplier: 8, name: 'ONE-WAVE ARMY' },
  { kills: 200, multiplier: 9, name: 'LEGENDARY' },
  { kills: 300, multiplier: 10, name: 'MYTHIC' },
]);
export const MAX_STREAK_MULTIPLIER = 10;

const count = value => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

export function streakMultiplier(kills) {
  let multiplier = 1;
  for (const step of STREAK_STEPS) if (count(kills) >= step.kills) multiplier = step.multiplier;
  return multiplier;
}

/** The named step reached on exactly this kill, or null. Past 300, every hundred is a milestone. */
export function streakMilestone(kills) {
  const total = count(kills);
  const step = STREAK_STEPS.find(item => item.kills === total && item.name);
  if (step) return { name: step.name, multiplier: step.multiplier, level: STREAK_STEPS.indexOf(step) };
  if (total > 300 && total % 100 === 0) return { name: 'MYTHIC', multiplier: MAX_STREAK_MULTIPLIER, level: STREAK_STEPS.length };
  return null;
}

// Later waves hold several times more enemies, so a fixed charge of 44 kept
// Frenzy running for more than half of every run. The charge now grows with
// the wave, which keeps it a spike you work for.
export function frenzyChargeTarget(wave) {
  const step = Math.max(1, count(wave)) - 1;
  return Math.round(Math.min(900, 36 + step * 9 + step * step * .7));
}

/** Short, true reasons to go again, most motivating first. */
export function runOverHooks({ wave = 1, score = 0, bestWave = 1, bestScore = 0, salvage = 0, tracks = [], format = String } = {}) {
  const hooks = [];
  const wavesShort = count(bestWave) - count(wave);
  const scoreShort = count(bestScore) - count(score);
  if (wavesShort > 0 && wavesShort <= 4) hooks.push(`${wavesShort} ${wavesShort === 1 ? 'wave' : 'waves'} short of your best, Wave ${format(count(bestWave))}`);
  else if (scoreShort > 0 && count(score) >= count(bestScore) * .6) hooks.push(`${format(scoreShort)} points short of your best score`);
  const open = tracks.filter(track => Number.isFinite(track.cost)).sort((a, b) => a.cost - b.cost);
  if (open.length) {
    const next = open[0], missing = next.cost - count(salvage);
    hooks.push(missing <= 0 ? `You can afford ${next.title} before the next run` : `${format(missing)} more salvage unlocks ${next.title}`);
  }
  const untilBoss = 3 - (Math.max(1, count(wave)) - 1) % 3 - 1;
  if (hooks.length < 2 && untilBoss > 0) hooks.push(`The next boss was ${untilBoss} ${untilBoss === 1 ? 'wave' : 'waves'} away`);
  return hooks.slice(0, 2);
}

const LESSONS = Object.freeze({
  breach: ['Enemies that reached your line', 'Stand in the lane whose front runner is closest.'],
  lane: ['Marked lanes', 'Step out while the road is still turning red.'],
  hazard: ['Marked lanes', 'Step out while the road is still turning red.'],
  reflect: ['Your own rounds, bounced off mirrored armor,', 'Break the mirrored ones first, or steer after you hit them.'],
  enemy: ['Enemy gunfire', 'Keep drifting: shots fly where you were.'],
});

/** What really cost this run most of its soldiers, and one thing to try. */
export function runLesson(losses) {
  const totals = {};
  let all = 0;
  for (const [cause, value] of Object.entries(losses || {})) {
    const lost = count(value), lesson = LESSONS[cause] || LESSONS.enemy;
    totals[lesson[0]] = { lesson, lost: (totals[lesson[0]]?.lost || 0) + lost };
    all += lost;
  }
  const worst = Object.values(totals).sort((a, b) => b.lost - a.lost)[0];
  // With nothing clearly in front, say nothing rather than guess.
  if (!worst || worst.lost < 3 || worst.lost < all * .4) return null;
  return `${worst.lesson[0]} cost you ${worst.lost} soldiers, more than anything else. ${worst.lesson[1]}`;
}
