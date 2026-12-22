// Shared projectile contracts. Collision and drawing use the same world centres
// and widths; light trails are decoration and never enlarge the damage area.
import { RIFLE_FRAMES } from './rifle-pose.mjs';
import { segmentCircleTime } from './combat-geometry.mjs';
import { projectGround, roadHalfWidth } from './projection.mjs';
import { cappedHitDamage } from './encounters.mjs';
import { bossRigScreenHitTime } from './boss-rig.mjs';

export const SQUAD_INTERCEPT_Y = .885;
export const PLAYER_SHOT_LIFETIME = 5;
export const PLAYER_SHOT_BOUNDS = Object.freeze({ minY: -.14, maxY: 1.08, maxX: 1.1 });
export const RIFLE_RADIUS = .004;
export const ORDNANCE_RADIUS = .010;
// Rounds fly chest high, whatever height the barrel is drawn at.
export const SQUAD_FIRE_HEIGHT = -.56;
export const SQUAD_VETERAN_BARREL_OFFSET = .032;
// Pixel-inspected weapon tips in the approved source sprites, normalized by
// sprite height around the bottom-centre drawing pivot. All role variants use
// the same four source silhouettes and dimensions.
// The muzzle of the shouldered rifle in each marching frame.
export const SQUAD_MUZZLE_ANCHORS = Object.freeze(RIFLE_FRAMES.map(({ width, height, x, muzzle }) =>
  Object.freeze({ x: (x - width / 2) / height, y: (muzzle + 2 - height) / height })));
export const BOSS_MUZZLE_ANCHORS = Object.freeze({
  left: Object.freeze({ x: (51 - 305 / 2) / 346, y: (242 - 346) / 346 }),
  right: Object.freeze({ x: (240 - 305 / 2) / 346, y: (242 - 346) / 346 }),
});
// Pixel-inspected barrel ends. The cleaned fourth frames and special third
// frame use the December recovery assets; keep these dimensions in sync.
const normalizedAnchor = (width,height,x,y) => Object.freeze({x:(x-width/2)/height,y:(y-height)/height});
export const ENEMY_MUZZLE_ANCHORS = Object.freeze({
  grunt: Object.freeze([
    normalizedAnchor(77,135,66,69),normalizedAnchor(77,138,72,68),
    normalizedAnchor(114,136,109,74),normalizedAnchor(152,256,150,105),
  ]),
  special: Object.freeze([
    normalizedAnchor(111,157,54,73),normalizedAnchor(117,172,8,92),
    normalizedAnchor(189,256,115,105),normalizedAnchor(231,256,164,83),
  ]),
  heavy: Object.freeze([
    normalizedAnchor(120,173,103,110),normalizedAnchor(140,173,124,113),
    normalizedAnchor(126,164,114,96),normalizedAnchor(208,256,196,144),
  ]),
  // The gun points at you, so the barrel is short: the old one ran down to the road.
  technical: Object.freeze({x:0,y:-.25}),
  transport: Object.freeze({x:0,y:-.065}),
  technicalAlly: Object.freeze({x:0,y:-.52}),
  transportAlly: Object.freeze({x:0,y:-.62}),
});

export function enemyMuzzleAnchor(type,frame=0,charmed=false) {
  if(type==='technical'||type==='transport')return ENEMY_MUZZLE_ANCHORS[charmed?`${type}Ally`:type];
  const family=type==='heavy'||type==='bulwark'?'heavy':type==='shield'||type==='demolition'||type==='warden'?'special':'grunt';
  return ENEMY_MUZZLE_ANCHORS[family][((frame%4)+4)%4];
}

export function unprojectGround(projection, screenX, screenY, result = {}) {
  const scale = Math.max(.02, (screenY - projection.horizon) / (projection.deckBottom - projection.horizon));
  const ratio = projection.profile.depthRatio;
  result.x = (screenX - projection.centerX) / (projection.width * projection.profile.nearRoadHalf * scale);
  result.y = (ratio - 1 / scale) / (ratio - 1);
  result.screenX = screenX;
  result.screenY = screenY;
  return result;
}

export function spriteMuzzle(projection, x, y, height, offsetX, offsetY, { bob = 0, sway = 0, lean = 0 } = {}) {
  const screen = projectGround(projection, x, y);
  const dx = height * offsetX, dy = height * offsetY;
  return unprojectGround(projection,
    screen.x + sway + dx * Math.cos(lean) - dy * Math.sin(lean),
    screen.y + bob + dx * Math.sin(lean) + dy * Math.cos(lean));
}

// Aim once at the muzzle. A bullet never bends, snaps or reacquires in flight.
// The ordinary target corridor is selected by the caller; boss fire has its
// own wide forward cone because the objective must remain reachable at edges.
export function launchVelocity(origin, target, speed, fan = 0, maxAngle = Math.PI / 5) {
  let angle = 0;
  if (target && target.y < origin.y) {
    angle = Math.atan2(target.x - origin.x, origin.y - target.y);
    angle = Math.max(-maxAngle, Math.min(maxAngle, angle));
  }
  angle += Math.atan2(fan, speed);
  angle = Math.max(-Math.PI * .49, Math.min(Math.PI * .49, angle));
  return { vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed };
}

export function aimedHostileVelocity(origin, targetX, speed, targetY = SQUAD_INTERCEPT_Y) {
  const dx = targetX - origin.x;
  const dy = Math.max(.01, targetY - origin.y);
  const length = Math.hypot(dx, dy);
  const scalar = Math.max(.05, speed);
  return { vx: dx / length * scalar, vy: dy / length * scalar, flightTime: length / scalar };
}

export function moveProjectile(bullet, dt) {
  bullet.previousX = bullet.x;
  bullet.previousY = bullet.y;
  bullet.previousAge = bullet.age || 0;
  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;
  bullet.age = (bullet.age || 0) + dt;
}

export function playerProjectileAlive(bullet) {
  return !bullet.dead && Number.isFinite(bullet.x) && Number.isFinite(bullet.y) &&
    bullet.y > PLAYER_SHOT_BOUNDS.minY && bullet.y < PLAYER_SHOT_BOUNDS.maxY &&
    Math.abs(bullet.x) < PLAYER_SHOT_BOUNDS.maxX && (bullet.age || 0) < PLAYER_SHOT_LIFETIME;
}

// Test the exact instant a hostile core crosses the squad line. The player
// position is interpolated to that instant, so fast shots and fast dodges do
// not tunnel and a shot that already passed cannot inflict a later ghost hit.
export function hostileLineCrossing(bullet, playerPreviousX, playerX, targetY = SQUAD_INTERCEPT_Y) {
  if (bullet.collisionResolved || bullet.damage <= 0 || bullet.radius <= 0 ||
      bullet.previousY > targetY || bullet.y < targetY || bullet.y === bullet.previousY) return null;
  const t = (targetY - bullet.previousY) / (bullet.y - bullet.previousY);
  const x = bullet.previousX + (bullet.x - bullet.previousX) * t;
  const squadX = playerPreviousX + (playerX - playerPreviousX) * t;
  return { t, x, y: targetY, hit: Math.abs(x - squadX) <= bullet.radius };
}

export function ellipseSegmentTime(x0, y0, x1, y1, radiusX, radiusY) {
  return segmentCircleTime(x0 / radiusX, y0 / radiusY, x1 / radiusX, y1 / radiusY, 1);
}

// Boss geometry is deliberately measured in the rendered screen plane. Its
// tall visible hull is hittable; its feet are not a zero-thickness hit plane.
export function projectedBossHitTime(bullet, projection, current, previous = current, sweep = null) {
  if (!current) return Infinity;
  const a = sweep?.start || projectGround(projection, bullet.previousX, bullet.previousY);
  const b = sweep?.end || projectGround(projection, bullet.x, bullet.y);
  const radius = sweep?.radius ?? Math.max(0, bullet.radius || 0) * roadHalfWidth(projection, bullet.y);
  const screenTime = current.rig ? bossRigScreenHitTime(a, b, radius, previous, current) : ellipseSegmentTime(
    a.x - previous.x, a.y - previous.y,
    b.x - current.x, b.y - current.y,
    current.radiusX + radius, current.radiusY + radius);
  if (screenTime === Infinity) return Infinity;
  // Projective screen distance is not linear in simulation time. Convert the
  // intersection parameter back before comparing it with world-space enemy
  // contacts; otherwise a piercing shot could resolve the farther hit first.
  return screenTime * b.scale / ((1 - screenTime) * a.scale + screenTime * b.scale);
}

export function completeBurstSize(projectiles, frenzy, veteran) {
  return (projectiles + (frenzy ? 2 : 0)) * (veteran ? 2 : 1);
}

// Capped visual formations represent several real shooters per round. Resolve
// shields and per-hit armour as those individual hits would: shield depletion
// may soften one hit before the remaining represented hits reach the armour.
export function groupedHitDamage(enemy, power, sourceCount = 1, shield = enemy.shield || 0, result = {}) {
  const sources = Math.max(.0001, sourceCount);
  const perSource = Math.max(0, power) / sources;
  const absorbed = Math.min(Math.max(0, shield), Math.max(0, power));
  result.absorbed=absorbed;
  if (!perSource) {result.damage=0;return result;}
  const perSourceCap = cappedHitDamage(enemy, perSource);
  if (perSourceCap >= perSource) {result.damage=Math.max(0,power-absorbed);return result;}
  const fullyBlocked = Math.min(sources, Math.floor(absorbed / perSource));
  const remaining = Math.max(0,sources-fullyBlocked);
  const partial = Math.max(0,absorbed-fullyBlocked*perSource);
  if (!partial || !remaining) {result.damage=remaining*perSourceCap;return result;}
  const firstWeight = Math.min(1,remaining);
  const firstDamage = Math.max(0,perSource*firstWeight-partial);
  result.damage=Math.min(firstDamage,perSourceCap*firstWeight)+(remaining-firstWeight)*perSourceCap;
  return result;
}
