import { ENGAGEMENT_Y, HAZE_ENTRY_Y } from './core.mjs';
import { entryOpacity } from './projection.mjs';

export const HUD_BODY_MARGIN = 18;

// Damage waits for a solid body: a kill the player never saw is not worth having.
const MIN_REVEAL_ALPHA = .12;

export function enemyOpacity(worldY) {
  const alpha = entryOpacity(worldY, HAZE_ENTRY_Y, ENGAGEMENT_Y);
  return alpha >= MIN_REVEAL_ALPHA ? alpha : 0;
}

function hasExposedBody(occluders, start, left, top, right, bottom) {
  if (left >= right || top >= bottom) return false;
  for (let i = start; i < occluders.length; i += 1) {
    const rect = occluders[i];
    const x0 = Math.max(left, rect.left), x1 = Math.min(right, rect.right);
    const y0 = Math.max(top, rect.top), y1 = Math.min(bottom, rect.bottom);
    if (x0 >= x1 || y0 >= y1) continue;
    // Exclude this HUD rectangle, then look for exposure in the remaining strips.
    return hasExposedBody(occluders, i + 1, left, top, right, y0)
      || hasExposedBody(occluders, i + 1, left, y1, right, bottom)
      || hasExposedBody(occluders, i + 1, left, y0, x0, y1)
      || hasExposedBody(occluders, i + 1, x1, y0, right, y1);
  }
  return true;
}

// Uses the same projected solid body as collision. Weapon glows, shadows and
// other decorative pixels do not enlarge it. HUD rectangles are cached by the
// caller; no DOM reads or new objects occur when a result is supplied.
export function measureEnemyVisibility(projection, shape, alpha, occluders, result = {}, margin = HUD_BODY_MARGIN) {
  result.alpha = alpha;
  if (!shape) {
    result.bodyClear = result.visible = result.damageEligible = result.fireEligible = false;
    return result;
  }
  result.left = shape.x - shape.radiusX;
  result.right = shape.x + shape.radiusX;
  result.top = shape.y - shape.radiusY;
  result.bottom = shape.y + shape.radiusY;
  let clear = result.left >= 0 && result.right <= projection.width && result.top >= 0 && result.bottom <= projection.height;
  let safe = clear;
  for (const rect of occluders) {
    if (result.left < rect.right && result.right > rect.left && result.top < rect.bottom && result.bottom > rect.top) clear = false;
    if (result.left < rect.right + margin && result.right > rect.left - margin && result.top < rect.bottom + margin && result.bottom > rect.top - margin) safe = false;
  }
  result.bodyClear = clear;
  result.visible = alpha > 0 && (clear || hasExposedBody(occluders, 0,
    Math.max(0, result.left), Math.max(0, result.top), Math.min(projection.width, result.right), Math.min(projection.height, result.bottom)));
  result.damageEligible = result.visible && alpha >= 1;
  result.fireEligible = safe && alpha >= 1;
  return result;
}

export function recordEnemyExposure(enemy, visibility, time) {
  enemy.damageEligible = visibility.damageEligible;
  if (visibility.damageEligible) enemy.engagedAt ??= time;
  if (visibility.visible) {
    enemy.visibleAt ??= time;
    if (enemy.lastBodyVisible && enemy.lastVisibilityAt != null) enemy.visibleSeconds = (enemy.visibleSeconds || 0) + Math.max(0, time - enemy.lastVisibilityAt);
  }
  enemy.lastBodyVisible = visibility.visible;
  enemy.lastVisibilityAt = time;
}

export function recordEnemyDraw(enemy, visibility, time, frame) {
  if (enemy.dead || !visibility.visible || enemy.lastVisibleRenderFrame === frame) return;
  enemy.firstVisibleDrawAt ??= time;
  if (enemy.lastVisibleRenderFrame === frame - 1 && enemy.lastVisibleDrawAt != null) enemy.visibleDrawSeconds = (enemy.visibleDrawSeconds || 0) + Math.max(0, time - enemy.lastVisibleDrawAt);
  enemy.visibleDrawFrames = (enemy.visibleDrawFrames || 0) + 1;
  enemy.lastVisibleDrawAt = time;
  enemy.lastVisibleRenderFrame = frame;
}

export function recordEnemyDeath(run, enemy, time) {
  const visibility = enemy.visibility;
  const alpha = enemyOpacity(enemy.y);
  const clear = visibility?.bodyClear === true;
  const visible = visibility?.visible === true;
  const visibleSeconds = enemy.visibleSeconds || 0;
  const visibleDrawFrames = enemy.visibleDrawFrames || 0;
  const visibleDrawSeconds = enemy.visibleDrawSeconds || 0;
  const audit = run.killViz ||= { schema:3, kills:0, onScreen:0, visibleSum:0, visibleMin:99, visibleMax:0, samples:[],
    hudObscured:0, hidden:0, faded:0, drawnKills:0, neverDrawn:0, drawnVisibleSum:0 };
  audit.kills += 1;
  if (visible) audit.onScreen += 1; else audit.hidden += 1;
  if (!clear) audit.hudObscured += 1;
  if (alpha < 1) audit.faded += 1;
  audit.visibleSum += visibleSeconds;
  audit.visibleMin = Math.min(audit.visibleMin, visibleSeconds);
  audit.visibleMax = Math.max(audit.visibleMax, visibleSeconds);
  if (audit.samples.length < 240) audit.samples.push(+visibleSeconds.toFixed(3));
  if (visibleDrawFrames) audit.drawnKills += 1; else audit.neverDrawn += 1;
  audit.drawnVisibleSum += visibleDrawSeconds;
  enemy.deathAudit = { time, y:enemy.y, alpha, onScreen:visible, visible, bodyClear:clear,
    damageEligible:enemy.damageEligible === true, visibleAt:enemy.visibleAt ?? null,
    firstVisibleDrawAt:enemy.firstVisibleDrawAt ?? null, visibleSeconds, visibleDrawFrames, visibleDrawSeconds,
    bounds:visibility ? {left:visibility.left,right:visibility.right,top:visibility.top,bottom:visibility.bottom} : null };
}
