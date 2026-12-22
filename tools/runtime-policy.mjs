// Shared observation-only decisions for accelerated and live-rAF validation.
// This function is serialized into the browser; keep it dependency-free.
export function createRuntimePolicy({ policy = 'balanced', policySeed = 1 } = {}) {
  let randomState = (policySeed ^ 0xa53c981b) >>> 0;
  const random = () => { randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5; return (randomState >>> 0) / 4294967296; };
  const lines = {
    balanced: ['damage', 'fireRate', 'piercing', 'armor'], power: ['damage', 'criticalChance', 'piercing', 'fireRate'],
    ordnance: ['heavyOrdnance', 'piercing', 'criticalChance', 'armor'], spread: ['multishot', 'ricochet', 'fireRate', 'damage'],
    critPierce: ['criticalChance', 'piercing', 'damage', 'projectileSpeed'], defense: ['armor', 'frost', 'damage', 'fireRate'],
    elemental: ['shock', 'frost', 'multishot', 'damage'], economy: ['logistics', 'taming', 'fireRate', 'damage'],
    // Explicit comparison policy: retain Shock/Frost identity but buy the
    // announced first-boss counter before committing the fourth build line.
    elementalCounter: ['shock', 'damage', 'piercing', 'frost'],
    elementalPrepared: ['shock', 'frost', 'multishot', 'damage'],
    weak: ['projectileSpeed', 'veteranTraining', 'logistics', 'taming'],
  };
  const pool = ['damage', 'heavyOrdnance', 'fireRate', 'piercing', 'criticalChance', 'projectileSpeed', 'multishot', 'ricochet', 'armor', 'frost', 'shock', 'logistics', 'taming', 'veteranTraining'];
  for (let i = pool.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const priorities = lines[policy] || pool.filter((id, i, all) => !(id === 'heavyOrdnance' && all.indexOf('damage') < i) && !(id === 'damage' && all.indexOf('heavyOrdnance') < i)).slice(0, 4);
  return {
    priorities,
    chooseUpgrade(ids, state, free = false) {
      let best = null, bestScore = -Infinity;
      for (const id of ids) {
        const tier = state.upgradeTiers[id] || 0;
        const index = priorities.indexOf(id);
        let value = index < 0 ? -20 : 18 - index * 2 - tier * 2.4;
        if (id === 'reinforcements') value = state.troops < 15 ? 34 : state.troops < 28 ? 14 : 1;
        if (id === 'extraLife') value = state.wave >= 4 && state.lives === 0 ? 24 : 0;
        if (policy === 'elementalCounter' && !free && state.wave === 2) {
          if (id === 'piercing' && tier === 0) value = 40;
          if (id === 'damage' && tier < 2) value = 39;
        }
        if (policy === 'elementalPrepared' && !free && state.wave <= 2) {
          if (id === 'damage' && tier < state.wave) value = 40;
          if (state.wave === 2 && id === 'multishot' && tier === 0) value = 39;
        }
        if (free) value += tier === 0 && index < 0 ? -4 : 0;
        if (value > bestScore) { bestScore = value; best = id; }
      }
      return free || bestScore >= 0 ? best : null;
    },
    steeringTarget(state, hazards) {
      if (policy === 'weak') return 0;
      const centers = [-.58, 0, .58];
      const scores = centers.map((x, lane) => {
        let value = Math.abs(x - state.playerX) * .3;
        for (const warning of state.telegraphs) if (warning.lane === lane && warning.time < .5) value += 4;
        for (const bullet of hazards) if (bullet.damage > 0 && bullet.y > .5 && Math.abs(bullet.x - x) < .3) value += 5 + Math.max(0, bullet.y - .6) * 80;
        for (const enemy of state.sampleEnemies) {
          if (enemy.y < .25 || enemy.lane !== lane) continue;
          value -= .08;
          if (enemy.y > .67) value += (enemy.y - .67) * Math.min(50, 12 + enemy.hp / Math.max(1, state.power));
        }
        if (state.bossWeakX != null) value += Math.abs(x - state.bossWeakX) * 3;
        else if (state.boss && state.boss.y > .15) value += Math.abs(x - state.boss.x) * .5;
        const gate = state.gates.find(g => g.lane === lane && !g.hit && g.y > .3);
        if (gate) {
          const desired = { double: -16, triple: -14, ranks: -12, loss: 25, 'rapid-ranks': state.troops < 30 ? -10 : -1, 'glass-cannon': -4, fortify: state.armor < 6 ? -8 : -1, overclock: -3, 'velocity-trade': state.troops > 20 ? -1 : 15 };
          value += desired[gate.id] || 0;
        }
        return value;
      });
      return centers[scores.indexOf(Math.min(...scores))];
    },
  };
}
