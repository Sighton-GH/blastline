// Diagnostic only. Production never imports this observer. Counters classify
// actual admitted native packet contacts; they do not provide frame timings.
export const contactShapes = {
  active: false,
  stats: null,
  reset() {
    this.stats = { carriers: 0, logicalRounds: 0, logicalContactUpperBound: 0,
      stableCarriers: 0, stableRounds: 0, stableContacts: 0,
      single: 0, noContacts: 0, boss: 0, special: 0, changesRoute: 0,
      reflector: 0, possibleDeath: 0, multiplicities: {}, hitCounts: {} };
    this.active = true;
  },
  stop() { this.active = false; return this.stats; },
};

export function inspectContactShape(bullet, hits, bossTime) {
  if (!contactShapes.active) return;
  const s = contactShapes.stats, count = bullet.logicalMultiplicity || 1;
  s.carriers += 1; s.logicalRounds += count;
  s.logicalContactUpperBound += count * Math.min(hits.length + Number(bossTime !== Infinity), Math.max(1, bullet.hitsLeft || 1));
  s.multiplicities[count] = (s.multiplicities[count] || 0) + 1;
  if (count === 1) { s.single += 1; return; }
  if (bossTime !== Infinity) { s.boss += 1; return; }
  if (bullet.shock > 0 || bullet.taming > 0) { s.special += 1; return; }
  let contacts = 0, reflecting = false, possibleDeath = false;
  const maximumDamage = bullet.power + Math.abs(bullet.power) * Number.EPSILON * count * 4;
  for (const { enemy } of hits) {
    if (enemy.dead || enemy.charmed || enemy.damageEligible === false) continue;
    contacts += 1;
    reflecting ||= enemy.type === 'reflector' && !enemy.reflectedOnce;
    possibleDeath ||= !Number.isFinite(maximumDamage) || !(enemy.hp > maximumDamage);
  }
  s.hitCounts[contacts] = (s.hitCounts[contacts] || 0) + 1;
  if (!contacts) { s.noContacts += 1; return; }
  if (contacts >= bullet.hitsLeft) { s.changesRoute += 1; return; }
  if (reflecting) { s.reflector += 1; return; }
  if (possibleDeath) { s.possibleDeath += 1; return; }
  s.stableCarriers += 1; s.stableRounds += count; s.stableContacts += count * contacts;
}

globalThis.__contactShapes = contactShapes;
