import { projectGround } from './projection.mjs';
import { vehicleCollisionModel } from './vehicle-hit-geometry.mjs';

const SCREEN_BOUND_EPSILON = 1e-7;

function writeScreenBounds(projection, result, left, top, right, bottom) {
  const bounds = result.screenBounds || (result.screenBounds = {});
  bounds.minX = left - SCREEN_BOUND_EPSILON;
  bounds.minY = top - SCREEN_BOUND_EPSILON;
  bounds.maxX = right + SCREEN_BOUND_EPSILON;
  bounds.maxY = bottom + SCREEN_BOUND_EPSILON;
  bounds.width = projection.width;
  bounds.height = projection.height;
  bounds.projection = projection;
  return bounds;
}

// The approved source sprites are bottom-centred. Their collision hull follows
// the solid head, torso and legs; shield troops include their broad shield.
// Aura, muzzle glow, smoke, health bars and shadows do not enlarge the hull.
const HULLS = Object.freeze({
  transport: Object.freeze({ kind: 'vehicle', x: 0, y: -.25, radiusX: .31, radiusY: .25, body: vehicleCollisionModel('transport') }),
  technical: Object.freeze({ kind: 'vehicle', x: 0, y: -.20, radiusX: .25, radiusY: .20, body: vehicleCollisionModel('technical') }),
  heavy: Object.freeze({ kind: 'ellipse', x: 0, y: -.5, radiusX: .31, radiusY: .49 }),
  shield: Object.freeze({ kind: 'ellipse', x: .015, y: -.5, radiusX: .34, radiusY: .49 }),
  grunt: Object.freeze({ kind: 'ellipse', x: 0, y: -.5, radiusX: .26, radiusY: .49 }),
});
export function enemyHull(type) {
  if (type === 'transport' || type === 'technical') return HULLS[type];
  if (type === 'heavy' || type === 'bulwark') return HULLS.heavy;
  if (type === 'shield' || type === 'demolition' || type === 'warden') return HULLS.shield;
  return HULLS.grunt;
}

// Inverse-project an axis-aligned screen rectangle conservatively. The inverse
// mapping is monotone in screen Y; either horizontal extreme can occur at the
// top or bottom. Only numbers are written into caller-owned scratch objects.
function worldBounds(projection, left, top, right, bottom, result) {
  const span = projection.deckBottom - projection.horizon;
  const topScale = Math.max(.02, (top - projection.horizon) / span);
  const bottomScale = Math.max(.02, (bottom - projection.horizon) / span);
  const half = projection.width * projection.profile.nearRoadHalf;
  const leftOffset = (left - projection.centerX) / half;
  const rightOffset = (right - projection.centerX) / half;
  const ratio = projection.profile.depthRatio;
  result.minX = Math.min(leftOffset / topScale, leftOffset / bottomScale);
  result.maxX = Math.max(rightOffset / topScale, rightOffset / bottomScale);
  result.minY = (ratio - 1 / topScale) / (ratio - 1);
  result.maxY = (ratio - 1 / bottomScale) / (ratio - 1);
  return result;
}

export function prepareEnemyHitGeometry(projection, enemy, nearHeight, clock, previousClock = clock, result = {}) {
  const hull = enemyHull(enemy.type);
  const current = projectGround(projection, enemy.x, enemy.y, result.current || (result.current = {}));
  const previous = projectGround(projection, enemy.previousX ?? enemy.x, enemy.previousY ?? enemy.y,
    result.previous || (result.previous = {}));
  const height = nearHeight * current.scale;
  const previousHeight = nearHeight * previous.scale;
  current.x += hull.x * height;
  current.y += (hull.y + Math.sin(clock * 8 + (enemy.bob || 0)) * .006) * height;
  previous.x += hull.x * previousHeight;
  previous.y += (hull.y + Math.sin(previousClock * 8 + (enemy.bob || 0)) * .006) * previousHeight;
  current.radiusX = hull.radiusX * height; current.radiusY = hull.radiusY * height;
  previous.radiusX = hull.radiusX * previousHeight; previous.radiusY = hull.radiusY * previousHeight;
  result.kind = hull.kind;
  result.body = hull.body || null;
  result.currentHeight = height;
  result.previousHeight = previousHeight;
  result.bounds ||= {};
  // Ellipses use the larger endpoint radii throughout the motion; vehicle
  // contours interpolate their height within this same conservative envelope.
  // Enclose it at BOTH centres so no contact is lost across a grid boundary.
  const radiusX = Math.max(current.radiusX, previous.radiusX);
  const radiusY = Math.max(current.radiusY, previous.radiusY);
  const minX = Math.min(current.x, previous.x) - radiusX;
  const minY = Math.min(current.y, previous.y) - radiusY;
  const maxX = Math.max(current.x, previous.x) + radiusX;
  const maxY = Math.max(current.y, previous.y) + radiusY;
  writeScreenBounds(projection, result, minX, minY, maxX, maxY);
  worldBounds(projection, minX, minY, maxX, maxY, result.bounds);
  // Aim at the same visible body that is hit. This also lets a front-row shot
  // acquire a torso whose feet are already behind that shot's elevated muzzle.
  const aim = result.aim || (result.aim = {});
  const scale = Math.max(.02, (current.y - projection.horizon) / (projection.deckBottom - projection.horizon));
  const ratio = projection.profile.depthRatio;
  aim.x = (current.x - projection.centerX) / (projection.width * projection.profile.nearRoadHalf * scale);
  aim.y = (ratio - 1 / scale) / (ratio - 1);
  return result;
}

// One projection pair per round per simulation step, shared by ordinary and
// boss collisions. The broad phase bounds contain the visible circular core.
export function prepareProjectileSweep(projection, bullet, result = {}) {
  const start = projectGround(projection, bullet.previousX, bullet.previousY, result.start || (result.start = {}));
  const end = projectGround(projection, bullet.x, bullet.y, result.end || (result.end = {}));
  const radius = Math.max(0, bullet.radius || 0);
  const nearHalf = projection.width * projection.profile.nearRoadHalf;
  result.radius = Math.max(.45, radius * Math.max(nearHalf * start.scale, nearHalf * end.scale));
  const minX = Math.min(start.x, end.x) - result.radius;
  const minY = Math.min(start.y, end.y) - result.radius;
  const maxX = Math.max(start.x, end.x) + result.radius;
  const maxY = Math.max(start.y, end.y) + result.radius;
  writeScreenBounds(projection, result, minX, minY, maxX, maxY);
  return result;
}

// The common projected-index route uses only screen bounds. Inverse-project
// the same unpadded rectangle only when a query needs the world grid.
export function projectileWorldBounds(sweep) {
  const { start, end, radius, screenBounds } = sweep;
  return worldBounds(screenBounds.projection,
    Math.min(start.x, end.x) - radius, Math.min(start.y, end.y) - radius,
    Math.max(start.x, end.x) + radius, Math.max(start.y, end.y) + radius,
    sweep.bounds || (sweep.bounds = {}));
}
