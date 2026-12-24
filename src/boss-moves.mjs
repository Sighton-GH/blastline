// What makes each boss its own fight: one attack only it has, and a weak spot
// that opens right after it. Line the squad up with the glow while it is open
// and those rounds hit far harder; land enough of them and the boss staggers.
export const WEAK_DAMAGE = 1.6;
export const WEAK_REACH = .27;      // how far off the glow a soldier may stand
export const STAGGER_BOUNTY = .25;  // of the boss's own reward, paid at once
export const STAGGER_SHARE = .13;   // of the boss's full health, in one opening
export const STAGGER_SECONDS = 1.5;

const at = (x, y, width, height) => Object.freeze({ x: (x - width / 2) / height, y: (y - height) / height });

// Spots are measured on the artwork, around the bottom-centre drawing pivot.
export const BOSS_MOVES = Object.freeze({
  juggernaut: Object.freeze({ name: 'BARREL SWEEP', open: 3.8, hint: 'Guns sweep the lanes, then one overheats. Line up with it.', tell: 'GUN OVERHEATED',
    spots: Object.freeze([at(51, 236, 305, 346), at(240, 236, 305, 346)]), size: .11 }),
  reaper: Object.freeze({ name: 'CLAW LUNGE', open: 3.4, hint: 'It lunges at your lane, then stands still. Hit its core.', tell: 'CORE EXPOSED',
    spots: Object.freeze([at(120, 76, 240, 213)]), size: .13 }),
  marshal: Object.freeze({ name: 'SHIELD SLAM', open: 3.6, hint: 'After the slam a vent opens. Shots into it never bounce back.', tell: 'VENT OPEN',
    spots: Object.freeze([at(45, 42, 230, 260), at(185, 42, 230, 260)]), size: .1 }),
  engine: Object.freeze({ name: 'FURNACE BARRAGE', open: 3.4, hint: 'Shells walk over every lane, then the furnace vents. Hit it.', tell: 'FURNACE OPEN',
    spots: Object.freeze([at(120, 110, 240, 246)]), size: .11 }),
});

/** The special comes second, then every fourth attack, so it is learned but never constant. */
export const isSpecialTurn = serial => serial % 4 === 1;

/**
 * The lanes a special threatens, in order, with the seconds each waits. No two
 * share a moment with a third, so there is always a lane to stand in.
 */
export function specialStrikes(archetype, { lane = 1, serial = 0, phase = 1 } = {}) {
  const quick = phase >= 3 ? .82 : 1, damage = phase >= 2 ? 2 : 1;
  const strike = (target, wait, warn, extra) => ({ lane: target, wait: wait * quick, warn: warn * quick, damage, ...extra });
  if (archetype === 'juggernaut') {
    const order = serial % 8 < 4 ? [0, 1, 2] : [2, 1, 0];
    return order.map((target, index) => strike(target, index * .95, .85));
  }
  if (archetype === 'reaper') return [strike(lane, 0, .95, { damage: 2 })];
  if (archetype === 'marshal') {
    const open = (lane + 1 + (serial >> 2) % 2) % 3;
    return [0, 1, 2].filter(target => target !== open).map(target => strike(target, 0, 1));
  }
  const first = (serial >> 2) % 3;
  return [first, (first + 1) % 3, (first + 2) % 3, first].map((target, index) => strike(target, index * .85, .8));
}

/** Seconds from the start of the special until the spot opens. */
export const opensAfter = strikes => Math.max(...strikes.map(strike => strike.wait + strike.warn)) + .35;

export function createWeakSpot(archetype, serial) {
  const move = BOSS_MOVES[archetype];
  return { spot: move.spots[(serial >> 2) % move.spots.length], size: move.size, life: move.open, maxLife: move.open, damage: 0, flash: 0, staggered: false };
}

/** Adds one hit on the open spot. Returns true on the hit that staggers. */
export function hitWeakSpot(weak, damage, maxHp) {
  weak.damage += damage;
  weak.flash = .12;
  if (weak.staggered || weak.damage < maxHp * STAGGER_SHARE) return false;
  weak.staggered = true;
  return true;
}

// The Marshal's shield sends rounds back. How many is a matter of time, never
// of how hard you shoot: counting every fifth hit made a big, fast squad cut
// itself down, and nobody could step out of that much fire.
export const RETURN_HITS = 5;
export const RETURNS_PER_SECOND = Object.freeze([2.2, 2.8, 3.4]); // by phase
export const RETURN_BURST = 2;

/** How many of these hits come back now. Spends from the shield's own store. */
export function shieldReturns(boss, hits, time, pressure = 1) {
  const pace = RETURNS_PER_SECOND[Math.min(3, Math.max(1, boss.phase || 1)) - 1] * pressure * (boss.weak ? .5 : 1);
  boss.returnStore = Math.min(RETURN_BURST, (boss.returnStore ?? 1) + Math.max(0, time - (boss.returnAt ?? time)) * pace);
  boss.returnAt = time;
  const before = boss.reflectCount || 0;
  boss.reflectCount = before + hits;
  const due = Math.min(Math.floor(boss.reflectCount / RETURN_HITS) - Math.floor(before / RETURN_HITS), Math.floor(boss.returnStore));
  boss.returnStore -= due;
  return due;
}
