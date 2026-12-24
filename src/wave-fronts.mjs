// Fronts: every run meets a different mix. From the second chapter on, some
// horde waves lean on one kind of enemy, picked from the run's own seed and
// named in the Armory beforehand, so the last purchase can answer it.
//
// A front changes who comes, not how hard the wave is: the crowd is thinned or
// filled until the total fight matches the ordinary wave.
import { clamp } from './core.mjs';

export const FRONTS = Object.freeze([
  Object.freeze({ id: 'rush', name: 'THE RUSH', advice: 'Sprinters come first. Sweep all three lanes early.', short: 'Sweep the lanes early', from: 4, boost: Object.freeze({ sprinter: 4 }), counters: Object.freeze(['fireRate', 'multishot', 'frost']) }),
  Object.freeze({ id: 'gunline', name: 'GUN LINE', advice: 'More of them shoot back. Keep moving, or bring plates.', short: 'More of them shoot back', from: 4, boost: Object.freeze({ gunner: 3.2, technical: 1.3 }), counters: Object.freeze(['armor']) }),
  Object.freeze({ id: 'column', name: 'ARMORED COLUMN', advice: 'Slow and thick. Hard hits count, light ones hardly show.', short: 'Hard hits count most', from: 5, boost: Object.freeze({ heavy: 2.8, shield: 1.8 }), counters: Object.freeze(['damage', 'heavyOrdnance']) }),
  Object.freeze({ id: 'kegs', name: 'POWDER KEGS', advice: 'Sappers blow up their own ranks. Shoot them while they are far away.', short: 'Shoot sappers far away', from: 5, boost: Object.freeze({ sapper: 3.4, demolition: 1.6 }), counters: Object.freeze(['projectileSpeed', 'fireRate']) }),
  Object.freeze({ id: 'mirrors', name: 'MIRROR GUARD', advice: 'The first hit bounces back once. Step aside after it.', short: 'The first hit bounces back', from: 7, boost: Object.freeze({ reflector: 4 }), counters: Object.freeze(['armor']) }),
  Object.freeze({ id: 'brood', name: 'THE BROOD', advice: 'Each one splits in two, so bring more rounds.', short: 'Each one splits in two', from: 8, boost: Object.freeze({ swarmer: 3.6 }), counters: Object.freeze(['piercing', 'multishot', 'ricochet']) }),
]);

// How much work one body is: what it takes to stop it, and what it costs if it gets through.
const WORK = Object.freeze({ grunt: 1.4, gunner: 2.6, shield: 4, heavy: 7, demolition: 3.6, sprinter: 2.4, reflector: 5, swarmer: 6.5, warden: 3.4, bulwark: 7, sapper: 4.4, technical: 8, transport: 16 });
const work = composition => Object.entries(composition).reduce((sum, [type, share]) => sum + share * (WORK[type] || 1.4), 0);

const mix = (seed, salt) => {
  let value = Math.imul((seed >>> 0) ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
};

// The run's own order of fronts.
function shuffled(seed) {
  const order = FRONTS.slice();
  for (let at = order.length - 1; at > 0; at -= 1) {
    const other = Math.floor(mix(seed, 40 + at) * (at + 1));
    [order[at], order[other]] = [order[other], order[at]];
  }
  return order;
}

/** The front of a wave, or null for an ordinary one. Same run, same answer, also after a resume. */
export function waveFront(seed, wave) {
  const number = Math.floor(Number(wave) || 0);
  if (number < 4 || number % 3 === 0) return null; // the opening and boss waves stay as they are
  const order = shuffled(seed);
  // Deal them out in order: each goes to the back, so none returns until the
  // others have had their turn. Very long runs start counting later.
  let front = null;
  for (let at = Math.max(4, number - number % 3 - 59); at <= number; at += 1) {
    if (at % 3 === 0) continue;
    // One of the two horde waves in a chapter leads; from wave 10 both do.
    const leads = mix(seed, 7 * Math.floor((at - 1) / 3)) < .5 ? 0 : 1;
    front = null;
    if (at < 10 && (at - 1) % 3 !== leads) continue;
    const pick = order.findIndex(item => item.from <= at);
    front = order[pick];
    order.push(...order.splice(pick, 1));
  }
  return front;
}

/** The wave's recipe with the front applied. The total fight stays level. */
export function applyFront(config, front) {
  if (!front) return config;
  const composition = {};
  for (const [type, share] of Object.entries(config.composition)) composition[type] = share * (front.boost[type] || 1);
  // A type that is only just arriving still has to show on its own front.
  for (const type of Object.keys(front.boost)) if (config.composition[type] > 0) composition[type] = Math.max(composition[type], .16 * Math.min(1, front.boost[type] / 3));
  const total = Object.values(composition).reduce((sum, share) => sum + share, 0);
  for (const type of Object.keys(composition)) composition[type] /= total;
  const level = clamp(.86 * work(config.composition) / work(composition), .55, 1);
  return Object.freeze({ ...config, front, composition: Object.freeze(composition),
    activeTarget: Math.max(24, Math.round(Math.min(config.activeCap, config.activeTarget * level))),
    hordeSize: Math.max(18, Math.round(config.hordeSize * level)) });
}
