// Touch steering. On an upright phone the squad goes to the finger, one to one.
// On tablets and phones on their side that means dragging a thumb across 350 to
// 540 pixels, which no resting hand can reach, so there the drag is relative:
// put a thumb down anywhere, move it a comfortable distance, and the squad
// covers the whole road. A quick tap still sends the squad to that spot.
export const THUMB_TRAVEL = 290;
export const TAP_MS = 220;

/** How far the squad moves per pixel of thumb. 1 means follow the finger. */
export function touchGain(roadHalf, laneLimit) {
  const travel = 2 * laneLimit * Math.max(1, roadHalf);
  return travel > THUMB_TRAVEL * 1.08 ? travel / THUMB_TRAVEL : 1;
}

/** Starts a drag. Returns null when the squad should simply follow the finger. */
export function beginThumbDrag(clientX, targetX, roadHalf, laneLimit) {
  const gain = touchGain(roadHalf, laneLimit);
  return gain > 1 ? { clientX, targetX, gain, roadHalf: Math.max(1, roadHalf), laneLimit } : null;
}

/** New squad target. At the rail the anchor moves along, so turning back answers at once. */
export function moveThumbDrag(drag, clientX) {
  const raw = drag.targetX + (clientX - drag.clientX) * drag.gain / drag.roadHalf;
  const target = Math.max(-drag.laneLimit, Math.min(drag.laneLimit, raw));
  if (target !== raw) { drag.targetX = target; drag.clientX = clientX; }
  return target;
}
