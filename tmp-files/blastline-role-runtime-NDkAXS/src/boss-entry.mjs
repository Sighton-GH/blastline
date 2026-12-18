// Conservative bounds for the full production marching rig, including its
// maximum 0.05-radian lean, bob, lateral sway and small boot spread. The damage
// ellipse excludes equipment tips and cannot establish whole-art visibility.
export function bossEntryBounds(pose, aspect) {
  const h = pose.height, halfWidth = h * aspect / 2;
  return {
    left: pose.screen.x - halfWidth - h * .065,
    right: pose.screen.x + halfWidth + h * .065,
    top: pose.screen.y - h * 1.04,
    bottom: pose.screen.y + h * .04,
  };
}

// Search only at encounter/layout boundaries, never every rendered frame.
// The minimum is the current depth when reframing, so a camera change cannot
// move an existing boss backward. Damage and encounter clocks are independent.
export function visibleBossEntry(poseAtY, aspect, viewport, occluders, { minimum = .16, maximum = .75, margin = 18 } = {}) {
  const lower = Math.max(.16, minimum), upper = Math.max(lower, maximum);
  function measure(y) {
    const bounds = bossEntryBounds(poseAtY(y), aspect);
    const clear = bounds.left >= 0 && bounds.right <= viewport.width
      && bounds.top >= 0 && bounds.bottom <= viewport.height
      && occluders.every(r => bounds.right <= r.left - margin || bounds.left >= r.right + margin
        || bounds.bottom <= r.top - margin || bounds.top >= r.bottom + margin);
    return { y, clear, bounds };
  }
  const first = measure(lower);
  if (first.clear || upper === lower) return first;
  // Side panels can make clearance non-monotonic as the hull grows. Bracket
  // the first clear interval instead of assuming a clear endpoint exists.
  let previous = lower;
  for (let sample = 1; sample <= 64; sample += 1) {
    const y = lower + (upper - lower) * sample / 64;
    const candidate = measure(y);
    if (candidate.clear) {
      let low = previous, high = y;
      for (let step = 0; step < 28; step += 1) {
        const middle = (low + high) / 2;
        if (measure(middle).clear) high = middle;
        else low = middle;
      }
      return measure(high);
    }
    previous = y;
  }
  // Preserve an explicit failure for layouts that cannot fit the existing
  // walking endpoint. Never label a clipped hull as visible.
  return measure(upper);
}
