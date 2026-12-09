import { segmentCircleTime } from './combat-geometry.mjs';
import { BOSS_RIG_CONTOURS } from './boss-rig-contours.mjs';

function makePart(loops, width, height) {
  const edges = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i += 2) {
      const j = (i + 2) % loop.length;
      const x = (loop[i] - width / 2) / height, y = (loop[i + 1] - height) / height;
      const bx = (loop[j] - width / 2) / height, by = (loop[j + 1] - height) / height;
      const length = Math.hypot(bx - x, by - y);
      const tx = (bx - x) / length, ty = (by - y) / length;
      const nx = ty, ny = -tx;
      const minX = Math.min(x, bx), minY = Math.min(y, by), maxX = Math.max(x, bx), maxY = Math.max(y, by);
      edges.push({ x, y, bx, by, length, tx, ty, nx, ny, along: tx * x + ty * y, offset: nx * x + ny * y,
        minX, minY, maxX, maxY });
      left = Math.min(left, minX); top = Math.min(top, minY);
      right = Math.max(right, maxX); bottom = Math.max(bottom, maxY);
    }
  }
  return { edges, left, top, right, bottom };
}

function makeRig(key, asset, width, height, cut, left, right, lift, aim, muzzleLeft, muzzleRight) {
  const anchor = ([x, y]) => Object.freeze({ x: (x - width / 2) / height, y: (y - height) / height });
  return Object.freeze({ asset, width, height, cut, left, right, lift, aim: anchor(aim),
    muzzles: Object.freeze({ left: anchor(muzzleLeft), right: anchor(muzzleRight) }),
    parts: BOSS_RIG_CONTOURS[key].map(loops => makePart(loops, width, height)) });
}

const rigs = Object.freeze({
  reaper: makeRig('reaper', 'bossReaper', 240, 213, 150, 48, 192, .052, [120, 88], [21, 158], [218, 158]),
  marshal: makeRig('marshal', 'bossMarshal', 230, 260, 226, 0, 230, .025, [115, 135], [28, 152], [201, 152]),
  engine: makeRig('engine', 'bossEngine', 240, 246, 184, 0, 240, .034, [120, 110], [62, 24], [175, 24]),
});

export function bossRigDefinition(archetype) {
  return Object.hasOwn(rigs, archetype) ? rigs[archetype] : null;
}

function bootOffset(pose, index) {
  const lift = index === 1 ? pose.liftL : pose.liftR;
  return -lift * pose.rig.lift * pose.strideAmp * pose.height;
}

export function drawArticulatedBoss(target, image, pose) {
  const { rig, height } = pose;
  const scale = height / rig.height;
  const imageX = image.width / rig.width, imageY = image.height / rig.height;
  const mid = rig.width / 2, lowerHeight = rig.height - rig.cut;
  function crop(x, y, w, h, offset = 0) {
    if (w <= 0 || h <= 0) return;
    target.drawImage(image, x * imageX, y * imageY, w * imageX, h * imageY,
      (x - mid) * scale, (y - rig.height) * scale + offset, w * scale, h * scale);
  }
  crop(0, 0, rig.width, rig.cut);
  crop(0, rig.cut, rig.left, lowerHeight);
  crop(rig.right, rig.cut, rig.width - rig.right, lowerHeight);
  crop(rig.left, rig.cut, mid - rig.left, lowerHeight, bootOffset(pose, 1));
  crop(mid, rig.cut, rig.right - mid, lowerHeight, bootOffset(pose, 2));
}

export function bossRigHitShape(pose) {
  return { x: pose.screen.x + pose.sway, y: pose.screen.y + pose.bob,
    height: pose.height, cos: Math.cos(pose.lean), sin: Math.sin(pose.lean), rig: pose.rig,
    leftBoot: bootOffset(pose, 1), rightBoot: bootOffset(pose, 2) };
}

function outside(x0, y0, x1, y1, minX, minY, maxX, maxY, h0, h1, r) {
  return (x0 < minX * h0 - r && x1 < minX * h1 - r)
    || (x0 > maxX * h0 + r && x1 > maxX * h1 + r)
    || (y0 < minY * h0 - r && y1 < minY * h1 - r)
    || (y0 > maxY * h0 + r && y1 > maxY * h1 + r);
}

function partHitTime(part, x0, y0, x1, y1, h0, h1, radius) {
  const { left, top, right, bottom, edges } = part;
  if (outside(x0, y0, x1, y1, left, top, right, bottom, h0, h1, radius)) return Infinity;
  const u = x0 / h0, v = y0 / h0;
  if (u >= left && u <= right && v >= top && v <= bottom) {
    let inside = false;
    for (const e of edges) {
      if ((e.y > v) !== (e.by > v) && u < e.x + (e.bx - e.x) * (v - e.y) / (e.by - e.y)) inside = !inside;
    }
    if (inside) return 0;
  }

  let first = Infinity;
  const dx = x1 - x0, dy = y1 - y0, dh = h1 - h0;
  for (const e of edges) {
    if (outside(x0, y0, x1, y1, e.minX, e.minY, e.maxX, e.maxY, h0, h1, radius)) continue;
    const corner = segmentCircleTime(x0 - e.x * h0, y0 - e.y * h0, x1 - e.x * h1, y1 - e.y * h1, radius);
    if (corner === 0) return 0;
    if (corner < first) first = corner;
    const d0 = e.nx * x0 + e.ny * y0 - e.offset * h0;
    const d1 = e.nx * x1 + e.ny * y1 - e.offset * h1;
    let t;
    if (Math.abs(d0) <= radius) t = 0;
    else if (d0 > radius && d1 <= radius) t = (d0 - radius) / (d0 - d1);
    else if (d0 < -radius && d1 >= -radius) t = (d0 + radius) / (d0 - d1);
    else continue;
    if (t >= first) continue;
    const h = h0 + dh * t;
    const along = e.tx * (x0 + dx * t) + e.ty * (y0 + dy * t) - e.along * h;
    if (along >= 0 && along <= e.length * h) first = t;
  }
  return first;
}

// Sweep relative to both rendered endpoint poses. Over one fixed step the
// local endpoints, scale and boot motion are interpolated linearly.
export function bossRigScreenHitTime(start, end, radius, previous, current) {
  if (!(previous.height > 0 && current.height > 0)) return Infinity;
  const ax = start.x - previous.x, ay = start.y - previous.y;
  const bx = end.x - current.x, by = end.y - current.y;
  const x0 = ax * previous.cos + ay * previous.sin, y0 = -ax * previous.sin + ay * previous.cos;
  const x1 = bx * current.cos + by * current.sin, y1 = -bx * current.sin + by * current.cos;
  const { parts } = current.rig;
  const h0 = previous.height, h1 = current.height;
  const body = partHitTime(parts[0], x0, y0, x1, y1, h0, h1, radius);
  if (body === 0) return 0;
  const left = partHitTime(parts[1], x0, y0 - previous.leftBoot, x1, y1 - current.leftBoot, h0, h1, radius);
  if (left === 0) return 0;
  const right = partHitTime(parts[2], x0, y0 - previous.rightBoot, x1, y1 - current.rightBoot, h0, h1, radius);
  return Math.min(body, left, right);
}
