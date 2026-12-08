// A sustained stream of hits must leave the scarlet armor and its lighting
// readable. Reuse the existing amber silhouette mask; only the display strength
// changes. The combat-owned .085 second timer and every impact event remain intact.
export const BOSS_IMPACT_MASK = 'halt';
export const BOSS_IMPACT_MAX_ALPHA = .12;
export const BOSS_IMPACT_SECONDS = .085;

export function bossImpactAlpha(hitFlash) {
  return Math.max(0, Math.min(1, hitFlash / BOSS_IMPACT_SECONDS)) * BOSS_IMPACT_MAX_ALPHA;
}
