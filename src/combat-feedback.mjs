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
