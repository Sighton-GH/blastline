import { addSafeCounter } from './core.mjs';

export const EMPTY_RECORDS = Object.freeze({ bestScore: 0, bestWave: 1, bestCombo: 0, runs: 0 });

// Records were always persisted as numbers. Reject malformed fields separately
// so one corrupt value cannot poison comparisons or erase other valid records.
export function normalizeRecords(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...EMPTY_RECORDS };
  const counter = field => addSafeCounter(Number.isFinite(value[field]) ? Math.round(value[field]) : 0);
  return { bestScore: counter('bestScore'), bestWave: Math.max(1, counter('bestWave')), bestCombo: counter('bestCombo'), runs: counter('runs') };
}
