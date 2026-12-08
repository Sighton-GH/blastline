// Browser acceptance of the actual body envelope and independently measured
// DOM rectangles. World depth alone cannot establish a visible boss entrance.
export function assessBossEntrance(boss, visual, viewport, occluders, margin = 18) {
  const b = visual?.bounds;
  const finiteBounds = b && ['left', 'right', 'top', 'bottom'].every(key => Number.isFinite(b[key]));
  const withinViewport = Boolean(finiteBounds && b.left >= 0 && b.right <= viewport.width
    && b.top >= 0 && b.bottom <= viewport.height && b.left < b.right && b.top < b.bottom);
  const clearOfHud = Boolean(finiteBounds && occluders.every(r => b.right <= r.left - margin
    || b.left >= r.right + margin || b.bottom <= r.top - margin || b.top >= r.bottom + margin));
  const phaseOne = boss?.phase === 1;
  const fullHealth = Boolean(boss && Number.isFinite(boss.hp) && boss.hp > 0 && boss.hp === boss.maxHp);
  const opaque = visual?.opacity === 1;
  const realAsset = Boolean(visual?.drawn && visual?.asset?.width > 0 && visual?.asset?.height > 0);
  return { pass: withinViewport && clearOfHud && phaseOne && fullHealth && opaque && realAsset,
    withinViewport, clearOfHud, phaseOne, fullHealth, opaque, realAsset, margin, bounds: b ?? null,
    occluders, viewport, boss };
}
