import { groupedHitDamage } from './projectiles.mjs';
import { cappedHitDamage } from './encounters.mjs';

// These are storage/work limits, never a damage multiplier cap. Additional due
// volleys stay in the firing ledger until they can be delivered.
export const MAX_PACKET_VOLLEYS = 128;
export const MAX_LOGICAL_ROUND_WORK = 8192;
export const MAX_LOGICAL_COLLISION_WORK = 4096;
export const MAX_ACTIVE_LOGICAL_ROUNDS = 128000;

// Repeated rounds on one carrier often append the same target IDs. Histories
// are immutable, so identical appends can share their result until a contact
// really diverges. Cache only a bounded prefix of a single collision sweep;
// every round still resolves its own damage, effects and RNG in firing order.
const CONTACT_HISTORY_SLOTS = 32;
export function createContactHistoryCache() {
  return { generation: 0, baseLength: 0, slots: [] };
}

export function beginContactHistory(cache, history) {
  cache.generation += 1;
  cache.baseLength = history ? history.length : 0;
}

export function appendContactHistory(history, id, cache) {
  const prefix = history || null;
  const index = (prefix ? prefix.length : 0) - cache.baseLength;
  if (index < 0 || index >= CONTACT_HISTORY_SLOTS || !Number.isInteger(index) ||
      (prefix !== null && !Array.isArray(prefix))) return (history || []).concat(id);
  let slot = cache.slots[index];
  if (slot && slot.generation === cache.generation && slot.prefix === prefix && slot.id === id) return slot.result;
  const result = (history || []).concat(id);
  if (!slot) cache.slots[index] = { generation: cache.generation, prefix, id, result };
  else { slot.generation = cache.generation; slot.prefix = prefix; slot.id = id; slot.result = result; }
  return result;
}

// The cadence clock runs even while physical rounds occupy the pool. Due work
// remains an integer debt; changes in Rate never retime already-due volleys.
export function advanceFireClock(remaining, dt, cadence) {
  const overdue = (remaining || 0) - dt;
  const due = overdue <= 0 ? Math.floor(-overdue / cadence) + 1 : 0;
  return { remaining: overdue + due * cadence, due, firstOffset: overdue,
    lastOffset: overdue + Math.max(0,due-1)*cadence };
}

function storage(bullet,key,count,Type) {
  if(!bullet[key] || bullet[key].length<count)bullet[key]=new Type(count);
  return bullet[key];
}

// Each logical round retains its own critical result in firing order. A mixed
// packet is not a stronger averaged hit: shields and per-body caps below still
// resolve the individual logical hits, in that same order.
export function initializePacket(bullet,multiplicity,bodySources,basePower,criticalChance,random) {
  const count=Math.max(1,Math.min(MAX_PACKET_VOLLEYS,Math.floor(multiplicity)||1));
  const criticals=count>1?storage(bullet,'_criticalRolls',count,Uint8Array):null;
  let criticalCount=0;
  for(let i=0;i<count;i++){
    const critical=random()<criticalChance;
    if(criticals)criticals[i]=Number(critical);
    if(critical)criticalCount++;
  }
  bullet.logicalMultiplicity=count;
  bullet.bodySources=bodySources;
  bullet.basePower=basePower;
  bullet.sourceCount=bodySources*count;
  bullet.criticalCount=criticalCount;
  bullet.critical=criticalCount>0;
  bullet.criticalChance=criticalChance;
  bullet.power=basePower*bodySources*(count+criticalCount);
  return bullet;
}

function requireLogicalRound(bullet) {
  if((bullet.logicalMultiplicity||1)!==1)throw new Error('Resolve packet contacts as individual logical rounds');
}

export function packetHitDamage(enemy,bullet,result={}) {
  requireLogicalRound(bullet);
  groupedHitDamage(enemy,bullet.power,bullet.sourceCount||1,enemy.shield||0,result);
  bullet._lastLogicalDamage=result.damage;
  bullet._firstLogicalAbsorbed=result.absorbed;
  return result;
}

export function rollPacketShocks(bullet,random) {
  requireLogicalRound(bullet);
  return Number(random()<.12*bullet.shock);
}

export function packetArcDamage(bullet,enemy,auraFactor=1) {
  requireLogicalRound(bullet);
  const sources=Math.max(.0001,bullet.sourceCount||1);
  return cappedHitDamage(enemy,bullet._lastLogicalDamage*auraFactor*.6/sources)*sources;
}

export function rerollRicochetPacket(bullet,random) {
  requireLogicalRound(bullet);
  const sources=bullet.bodySources||bullet.sourceCount||1;
  const base=bullet.basePower??bullet.power/(bullet.critical?2:1)/sources;
  return initializePacket(bullet,1,sources,base*.6,bullet.criticalChance||0,random);
}

// One physical carrier can contain repeated rounds from the same barrel. They
// share geometry only until an actual interaction gives them different state.
// Resolve each round separately; never spend later rounds as overkill damage.
export function unpackLogicalRound(packet,index,result={}) {
  Object.assign(result,packet);
  return normalizeLogicalRound(packet,index,result);
}

// A carrier remains unchanged while its logical contacts resolve, except for
// the explicit boss-audit flag. Copy its shared metadata once, then restore
// every field that contact resolution or a ricochet can mutate. Older/sparse
// records retain the full-copy path: Object.assign does not overwrite absent
// properties, whereas an unconditional assignment would introduce undefined.
export function canReuseLogicalRound(packet) {
  return Object.prototype.propertyIsEnumerable.call(packet, 'x') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'y') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'vx') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'vy') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'hitsLeft') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'bouncesLeft') &&
    Object.prototype.propertyIsEnumerable.call(packet, 'criticalChance') &&
    Object.prototype.propertyIsEnumerable.call(packet, '_bossCountedThisSweep');
}

// Internal same-carrier operation. The caller first uses unpackLogicalRound
// and checks canReuseLogicalRound; this is not a copy between different shots.
export function resetLogicalRound(packet,index,result) {
  result.x=packet.x;result.y=packet.y;result.vx=packet.vx;result.vy=packet.vy;
  result.hitsLeft=packet.hitsLeft;result.bouncesLeft=packet.bouncesLeft;
  result.criticalChance=packet.criticalChance;
  result._bossCountedThisSweep=packet._bossCountedThisSweep;
  return normalizeLogicalRound(packet,index,result);
}

function normalizeLogicalRound(packet,index,result) {
  const count=packet.logicalMultiplicity||1;
  const sources=packet.bodySources||(packet.sourceCount||count)/count;
  const critical=count===1?!!packet.critical:packet._criticalRolls?!!packet._criticalRolls[index]:!!packet.critical;
  const criticalCount=packet.criticalCount??(packet.critical?count:0);
  const base=packet.basePower??packet.power/(sources*(count+criticalCount));
  result.logicalMultiplicity=1;result.sourceCount=sources;result.bodySources=sources;
  result.basePower=base;result.critical=critical;result.criticalCount=Number(critical);
  result.power=base*sources*(1+Number(critical));result.dead=false;
  result.hitIds=packet.hitIds||null;result.lastHitId=packet.lastHitId??-1;
  result._impactMultiplicity=1;result._lastLogicalDamage=0;result._firstLogicalAbsorbed=0;result._singleShock=false;
  return result;
}

// Critical flags are retained in order within an otherwise identical route.
// Hit history is an immutable value and must agree before routes can combine.
export function survivorRouteKey(bullet) {
  return [bullet.x,bullet.y,bullet.vx,bullet.vy,bullet.hitsLeft,bullet.bouncesLeft,
    bullet.basePower,bullet.lastHitId,(bullet.hitIds||[]).join('.')].join('/');
}

// A sufficient equality check for the common route. A false result is not
// proof of a distinct canonical key: NaN, null/undefined and other values can
// stringify alike. The caller retains the original key lookup for that case.
// Contact history is immutable (contacts append a fresh array), but separately
// allocated histories with the same entries also describe the same route.
export function sameSurvivorRoute(a,b) {
  if(a.x!==b.x || a.y!==b.y || a.vx!==b.vx || a.vy!==b.vy ||
    a.hitsLeft!==b.hitsLeft || a.bouncesLeft!==b.bouncesLeft ||
    a.basePower!==b.basePower || a.lastHitId!==b.lastHitId)return false;
  if(a.hitIds===b.hitIds)return true;
  if(!Array.isArray(a.hitIds) || !Array.isArray(b.hitIds) || a.hitIds.length!==b.hitIds.length)return false;
  for(let i=0;i<a.hitIds.length;i++)if(a.hitIds[i]!==b.hitIds[i])return false;
  return true;
}

export function packLogicalSurvivors(target,source,criticals,count=criticals.length) {
  // Never copy another pooled packet's typed-array storage: two independently
  // redirected packets must not overwrite each other's critical results.
  // Fixed property access keeps this high-frequency record copy optimizable.
  // Order, absent-field writes and retained target metadata match the original.
  target.x=source.x;target.y=source.y;target.previousX=source.previousX;target.previousY=source.previousY;
  target.originX=source.originX;target.originY=source.originY;target.vx=source.vx;target.vy=source.vy;
  target.age=source.age;target.previousAge=source.previousAge;target.kind=source.kind;target.radius=source.radius;
  target.hitsLeft=source.hitsLeft;target.bouncesLeft=source.bouncesLeft;target.lastHitId=source.lastHitId;target.hitIds=source.hitIds;
  target.shooter=source.shooter;target.barrel=source.barrel;target.shock=source.shock;target.frost=source.frost;
  target.taming=source.taming;target.basePower=source.basePower;target.bodySources=source.bodySources;target.criticalChance=source.criticalChance;
  target.deliveryDelay=source.deliveryDelay;
  // Stable routes can reuse the original flags without reading the pooled tail.
  const rolls=count>1?storage(target,'_criticalRolls',count,Uint8Array):null;
  let criticalCount=0;
  for(let i=0;i<count;i++){const flag=Number(!!criticals[i]);if(rolls)rolls[i]=flag;criticalCount+=flag;}
  target.logicalMultiplicity=count;target.sourceCount=target.bodySources*count;
  target.criticalCount=criticalCount;target.critical=criticalCount>0;
  target.power=target.basePower*target.bodySources*(count+criticalCount);target.dead=false;
  return target;
}

export function activeLogicalRoundCount(bullets,pending=[]) {
  let count=0;
  for(const bullet of bullets)if(!bullet.dead)count+=bullet.logicalMultiplicity||1;
  for(const bullet of pending)if(!bullet.dead)count+=bullet.logicalMultiplicity||1;
  return count;
}

// Outstanding fire belongs to the bodies that made it due. Training combines
// two ordinary bodies into one veteran but does not erase their older rounds.
// Record the old ordinary shares now carried by the veteran cohort separately.
export function createVolleyBodyState(player) {
  const veterans=player.veterans||0,ordinary=player.troops-veterans;
  return {ordinary,convertedOrdinary:0,veterans,originalOrdinary:ordinary,originalVeterans:veterans};
}

export function updateVolleyBodyState(body,before,after) {
  const beforeVeterans=before.veterans||0,afterVeterans=after.veterans||0;
  const beforeOrdinary=Math.max(0,before.troops-beforeVeterans),afterOrdinary=Math.max(0,after.troops-afterVeterans);
  const trained=afterVeterans-beforeVeterans;
  if(trained>0&&before.troops-after.troops===trained){
    const transferred=body.ordinary*Math.min(1,2*trained/Math.max(1,beforeOrdinary));
    body.ordinary-=transferred;body.convertedOrdinary+=transferred;
    return body;
  }
  // Gains never replenish an older snapshot. Ordinary losses happen before
  // veteran losses; each indistinguishable cohort retains its surviving share.
  const ordinaryRatio=beforeOrdinary?Math.min(1,afterOrdinary/beforeOrdinary):1;
  const veteranRatio=beforeVeterans?Math.min(1,afterVeterans/beforeVeterans):1;
  body.ordinary*=ordinaryRatio;
  body.convertedOrdinary*=veteranRatio;body.veterans*=veteranRatio;
  return body;
}
