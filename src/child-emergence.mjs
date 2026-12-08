import { MAX_ACTIVE_ENEMIES } from './core.mjs';
import { roadHalfWidthAtRow } from './projection.mjs';

// These are visual records, never actors or damage targets. Their lifetime must
// not hold a pooled corpse, a wave, a reward or a physical spawn slot open.
export const CHILD_PRESENTATION_LIMIT = MAX_ACTIVE_ENEMIES * 2;
export const CHILD_UNPAINTED_SECONDS = .5;
export const CHILD_PRESENTATION_SECONDS = Object.freeze({ birth: .06, impact: .05, collapse: .24 });
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const EMPTY_PRESENTATIONS = Object.freeze([]);
const auditFor = run => run.childPresentationAudit ||= { queued: 0, omitted: 0, expiredUnpainted: 0,
  expiredPainted: 0, completed: 0, birthDraws: 0, impactDraws: 0, collapseDraws: 0, peak: 0 };

export function pruneChildPresentations(run, time) {
  const queue = run.childPresentations;
  if (!queue?.length) return queue || EMPTY_PRESENTATIONS;
  const audit = auditFor(run);
  let write = 0;
  for (const record of queue) {
    if (record.done) { audit.completed += 1; continue; }
    if (record.firstPaintAt === null && time - record.killedAt > CHILD_UNPAINTED_SECONDS) {
      audit.expiredUnpainted += 1; continue;
    }
    // A hidden/resized presentation cannot accumulate indefinitely. Combat
    // pause holds this clock, while accelerated updates still prune old events.
    if (record.firstPaintAt !== null && time - record.firstPaintAt > 1.2) {
      audit.expiredPainted += 1; continue;
    }
    queue[write++] = record;
  }
  queue.length = write;
  return queue;
}

export function recordChildPresentation(run, enemy, time) {
  const death = enemy.deathAudit;
  if (enemy.childPresentationClaimed || enemy.splitParentId == null ||
      !['swarmer', 'transport'].includes(enemy.splitKind) || (enemy.visibleDrawFrames || 0) !== 0 ||
      !death?.damageEligible || !death.bodyClear || death.alpha !== 1 ||
      !Number.isFinite(enemy.spawnedAt) || !Number.isFinite(time) || enemy.spawnedAt > time ||
      enemy.splitCount !== (enemy.splitKind === 'swarmer' ? 2 : 4) ||
      !Number.isInteger(enemy.splitIndex) || enemy.splitIndex < 0 || enemy.splitIndex >= enemy.splitCount ||
      !Number.isInteger(enemy.birthFrame) || enemy.birthFrame < 0 || enemy.birthFrame > 3 ||
      ![enemy.x, enemy.y, enemy.splitParentX, enemy.splitParentY, enemy.birthX, enemy.birthY].every(Number.isFinite)) return null;
  const queue = pruneChildPresentations(run, time);
  const audit = auditFor(run);
  if (queue.length >= CHILD_PRESENTATION_LIMIT) { audit.omitted += 1; return null; }
  const record = {
    childPresentation: true, id: enemy.id, parentId: enemy.splitParentId,
    kind: enemy.splitKind, index: enemy.splitIndex, count: enemy.splitCount,
    x: enemy.x, y: enemy.y, previousX: enemy.x, previousY: enemy.y,
    parentX: enemy.splitParentX, parentY: enemy.splitParentY,
    birthX: enemy.birthX, birthY: enemy.birthY,
    birthFrame: enemy.birthFrame, deathFrame: enemy.deathFrame ?? enemy.birthFrame,
    type: 'grunt', bob: 0, hitFlash: 0,
    spawnedAt: enemy.spawnedAt, killedAt: time,
    firstPaintAt: null, phaseAt: null, lastPaintTime: null, lastPaintFrame: -1,
    phase: 'birth', progress: 0, done: false, birthDraws: 0, impactDraws: 0, collapseDraws: 0,
    pose: null,
  };
  (run.childPresentations ||= []).push(record);
  enemy.childPresentationClaimed = true;
  audit.queued += 1;
  audit.peak = Math.max(audit.peak, run.childPresentations.length);
  return record;
}

export function childPresentationFrame(record, time, frame, result = {}) {
  const now = Math.max(time, record.lastPaintTime ?? time);
  result.time = now;
  result.firstPaintAt = record.firstPaintAt ?? now;
  result.phaseAt = record.phaseAt ?? now;
  result.phase = record.phase;
  result.newFrame = record.lastPaintFrame !== frame;
  result.done = record.done;
  if (result.newFrame && !result.done) {
    if (now - result.phaseAt >= CHILD_PRESENTATION_SECONDS[result.phase]) {
      if (result.phase === 'collapse') result.done = true;
      else {
        result.phase = result.phase === 'birth' ? 'impact' : 'collapse';
        result.phaseAt = now;
      }
    }
  }
  result.progress = clamp((now - result.phaseAt) / CHILD_PRESENTATION_SECONDS[result.phase], 0, 1);
  return result;
}

// Commit only when the renderer actually draws this body. A callback may
// advance at most one stage, so a low-refresh frame cannot skip both the birth
// and impact. These counters deliberately do not alter liveDrawFrames/killViz.
export function paintChildPresentation(run, record, time, frame) {
  const next = childPresentationFrame(record, time, frame, record.nextPaint ||= {});
  if (next.done) { record.done = true; return false; }
  record.firstPaintAt = next.firstPaintAt;
  record.phaseAt = next.phaseAt;
  record.phase = next.phase;
  record.progress = next.progress;
  if (next.newFrame) {
    record.lastPaintFrame = frame;
    record[`${record.phase}Draws`] += 1;
    auditFor(run)[`${record.phase}Draws`] += 1;
  }
  record.lastPaintTime = next.time;
  return true;
}

function bodyBox(index, count, height, aspect, progress, reduced, result, spacingAspect = aspect) {
  const side = count === 4 ? (index < 2 ? -1 : 1) : (index ? 1 : -1);
  const row = count === 4 ? index % 2 : 0;
  const angle = reduced ? 0 : side * (.18 + .48 * progress);
  const sine = Math.sin(angle), cosine = Math.cos(angle), halfWidth = height * aspect / 2;
  const offsetX = side * height * (spacingAspect * .5 + .20 + (reduced ? 0 : progress * .12));
  const offsetY = row * height * .44 + (reduced ? 0 : progress * height * .10);
  result.rotation = angle; result.offsetX = offsetX; result.offsetY = offsetY;
  result.left = offsetX - halfWidth * cosine + Math.min(0, height * sine);
  result.right = offsetX + halfWidth * cosine + Math.max(0, height * sine);
  result.top = offsetY - height * cosine - Math.abs(halfWidth * sine);
  result.bottom = offsetY + Math.abs(halfWidth * sine);
  return result;
}

// Separate actual siblings in two columns; transport pairs occupy two depth
// rows. The union of their complete rotated sprite rectangles stays on deck.
// The whole visual group may shrink slightly at a narrow road edge; colliders
// and physical world positions are never changed by this decorative fan.
export function childPresentationPose(record, projection, screen, height, aspect, reduced = false, result = {}, paintState = record, layoutAspect = aspect) {
  const progress = paintState.phase === 'collapse' ? paintState.progress : 0;
  const count = record.count === 4 ? 4 : 2;
  const scratch = result.scratch ||= {};
  let h = height, left, right, top, bottom, roadLeft, roadRight, centerY;
  for (let attempt = 0; attempt < 4; attempt++) {
    left = top = Infinity; right = bottom = -Infinity;
    for (let index = 0; index < count; index++) {
      // A common worst-pose envelope keeps siblings aligned even when their
      // actual animation frames have different widths or phase progress.
      bodyBox(index, count, h, layoutAspect, 1, reduced, scratch);
      left = Math.min(left, scratch.left); right = Math.max(right, scratch.right);
      top = Math.min(top, scratch.top); bottom = Math.max(bottom, scratch.bottom);
    }
    top = Math.min(top, reduced ? -h : -Math.hypot(h, h * layoutAspect / 2));
    centerY = Math.min(screen.y, projection.height - 2 - bottom);
    const roadHalf = Math.max(0, roadHalfWidthAtRow(projection, centerY + top) - 2);
    roadLeft = projection.centerX - roadHalf; roadRight = projection.centerX + roadHalf;
    const available = roadRight - roadLeft;
    if (right - left <= available) break;
    if (available <= 0) { h = 0; continue; }
    h *= available / (right - left) * .99;
  }
  const centerX = clamp(screen.x, roadLeft - left, roadRight - right);
  bodyBox(record.index, count, h, aspect, progress, reduced, scratch, layoutAspect);
  result.x = centerX + scratch.offsetX; result.y = centerY + scratch.offsetY;
  result.groupX = centerX; result.groupY = centerY;
  result.rotation = scratch.rotation; result.height = h;
  result.left = centerX + scratch.left; result.right = centerX + scratch.right;
  result.top = centerY + scratch.top; result.bottom = centerY + scratch.bottom;
  result.roadLeft = roadLeft; result.roadRight = roadRight;
  result.alpha = paintState.phase === 'collapse' ? 1 - progress : 1;
  result.impactAlpha = paintState.phase === 'impact' ? .32 * (1 - paintState.progress) : 0;
  return result;
}
