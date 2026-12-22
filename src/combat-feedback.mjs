import { roadHalfWidthAtRow } from './projection.mjs';

// Place landscape encounter announcements in the water beside the road. The
// card's widest ground overlap is at its bottom edge, so this remains clear
// throughout the whole rectangle, including compact rotated phones.
export function combatBannerLayout(projection, bossHud = null) {
  const { width: viewportWidth, height: viewportHeight } = projection;
  const portrait = viewportHeight >= viewportWidth;
  if (portrait) {
    const width = Math.min(viewportWidth - 32, 390);
    const centerY = Math.max(200, Math.min(viewportHeight * .22, 220), (bossHud?.bottom || 0) + 43);
    return { left: (viewportWidth - width) / 2, top: centerY - 35, width, height: 69 };
  }
  const compact = viewportHeight <= 560;
  const top = compact ? Math.max(82, bossHud?.top || 0) : Math.max(116, (bossHud?.bottom || 0) + 9);
  const outerMargin = compact ? 12 : 18;
  const available = viewportWidth / 2 - roadHalfWidthAtRow(projection, top + 69) - outerMargin - 12;
  const width = Math.min(compact ? 260 : 320, available);
  return { left: compact ? viewportWidth - outerMargin - width : outerMargin, top, width, height: 69 };
}

// Between fights the road is empty, so good news takes the middle of the screen.
export function celebrationBannerLayout(projection) {
  const { width: viewportWidth, height: viewportHeight } = projection;
  const compact = viewportHeight <= 560;
  const width = Math.min(viewportWidth - 32, compact ? 330 : 470);
  const height = compact ? 72 : viewportWidth < viewportHeight ? 84 : 104;
  return { left: (viewportWidth - width) / 2, top: Math.round(viewportHeight * (viewportWidth < viewportHeight ? .36 : .29)), width, height };
}

// Coalesce a burst of real events into one readable total. This changes only
// feedback: callers already applied every reward, absorbed hit or casualty.
export function mergeCombatFeedback(floaters, key, value, now, window = .24) {
  if (!key || !Number.isFinite(value) || value <= 0) return null;
  const existing = floaters.find(item => item.feedbackKey === key && item.life > 0 && item.mergeUntil >= now);
  if (!existing) return null;
  existing.feedbackValue += value;
  existing.mergeUntil = now + window;
  existing.life = Math.max(existing.life, .7);
  return existing;
}

export function feedbackText(kind, value, format = number => String(number)) {
  if (kind === 'protected') return 'PROTECTED';
  if (kind === 'breach') return value > 1 ? `BREACH ×${format(value)}` : 'BREACH';
  if (kind === 'plates') return `PLATES −${format(value)}`;
  if (kind === 'loss') return `−${format(value)} SQUAD`;
  return `+${format(value)} POINTS`;
}
