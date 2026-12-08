import { ENGAGEMENT_Y } from './core.mjs';
import { recordChildPresentation } from './child-emergence.mjs';

export const HUD_BODY_MARGIN = 18;

// The established engagement floor and the visible entry fade must agree.
export function enemyOpacity(worldY) {
  return Math.max(0, Math.min(1, worldY / ENGAGEMENT_Y));
}

// Uses the same projected solid body as collision. Weapon glows, shadows and
// other decorative pixels do not enlarge it. HUD rectangles are cached by the
// caller; no DOM reads or new objects occur when a result is supplied.
export function measureEnemyVisibility(projection, shape, alpha, occluders, result = {}, margin = HUD_BODY_MARGIN) {
  result.alpha = alpha;
  if (!shape) {
    result.bodyClear = result.visible = result.damageEligible = false;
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
  result.visible = clear && alpha >= .5;
  result.damageEligible = safe && alpha >= 1;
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
  const visibleSeconds = enemy.visibleSeconds || 0;
  const visibleDrawFrames = enemy.visibleDrawFrames || 0;
  const visibleDrawSeconds = enemy.visibleDrawSeconds || 0;
  const audit = run.killViz ||= { schema:2, kills:0, onScreen:0, visibleSum:0, visibleMin:99, visibleMax:0, samples:[],
    hudObscured:0, faded:0, drawnKills:0, neverDrawn:0, drawnVisibleSum:0 };
  audit.kills += 1;
  if (clear && alpha === 1) audit.onScreen += 1;
  if (!clear) audit.hudObscured += 1;
  if (alpha < 1) audit.faded += 1;
  audit.visibleSum += visibleSeconds;
  audit.visibleMin = Math.min(audit.visibleMin, visibleSeconds);
  audit.visibleMax = Math.max(audit.visibleMax, visibleSeconds);
  if (audit.samples.length < 240) audit.samples.push(+visibleSeconds.toFixed(3));
  if (visibleDrawFrames) audit.drawnKills += 1; else audit.neverDrawn += 1;
  audit.drawnVisibleSum += visibleDrawSeconds;
  enemy.deathAudit = { time, y:enemy.y, alpha, onScreen:clear && alpha === 1, bodyClear:clear,
    damageEligible:enemy.damageEligible === true, visibleAt:enemy.visibleAt ?? null,
    firstVisibleDrawAt:enemy.firstVisibleDrawAt ?? null, visibleSeconds, visibleDrawFrames, visibleDrawSeconds,
    bounds:visibility ? {left:visibility.left,right:visibility.right,top:visibility.top,bottom:visibility.bottom} : null };
  recordChildPresentation(run, enemy, time);
}
