// Reuse the amber mask so repeated hits preserve the red armor's color.
export const BOSS_IMPACT_MASK = 'halt';
export const BOSS_IMPACT_MAX_ALPHA = .13;

export function bossImpactAlpha(hitFlash) {
  const flash = Math.max(0, Math.min(1, hitFlash / .085));
  return BOSS_IMPACT_MAX_ALPHA * flash ** 3;
}
