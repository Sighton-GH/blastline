// Historical wave/config contract copied from src/core.mjs at
// f213a7b865536c5a87d68ae894424de8d2d071de (recovery baseline).
// Keeps the old analytical models reproducible while production balance changes.
// This module is NEVER imported by game.js and is not a release acceptance gate.
// The actual-runtime policy harness and natural play validate current balance.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const MAX_ACTIVE_ENEMIES = 220;

export const DIFFICULTIES = Object.freeze({
  recruit: Object.freeze({
    id: 'recruit', label: 'Recruit', tagline: 'Room to recover',
    density: 0.5, pressure: 0.78, cadence: 0.76, recoveryTroops: 16,
  }),
  veteran: Object.freeze({
    id: 'veteran', label: 'Veteran', tagline: 'The intended fight',
    density: 1, pressure: 1, cadence: 1, recoveryTroops: 13,
  }),
  elite: Object.freeze({
    id: 'elite', label: 'Elite', tagline: 'No wasted movement',
    density: 1.25, pressure: 1.25, cadence: 1.2, recoveryTroops: 10,
  }),
});

export function normalizeDifficulty(value) {
  return DIFFICULTIES[value] ? value : 'veteran';
}

export function getWaveConfig(waveIndex = 1, difficulty = 'veteran') {
  const wave = clamp(Math.floor(Number.isFinite(waveIndex) ? waveIndex : 1), 1, 1_000_000);
  const mode = DIFFICULTIES[normalizeDifficulty(difficulty)];
  const logScale = Math.log2(wave + 1);
  const duration = Math.min(38, 26 + (wave - 1) * 0.65);
  const activeTarget = Math.min(
    MAX_ACTIVE_ENEMIES,
    Math.round((64 + (wave - 1) * 17) * mode.density),
  );
  const hordeSize = Math.min(84, Math.max(36, Math.round((44 + wave * 2.2) * mode.density)));
  const spawnInterval = Math.max(0.5, (2.3 - logScale * 0.28) / mode.cadence);
  const enemySpeed = Math.min(0.085, 0.048 + logScale * 0.004) * (0.97 + (mode.pressure - 1) * 0.12);
  const bossIndex = Math.max(1, Math.round(wave / 3));
  const bossHp = Math.round(Math.min(1e12, (bossIndex === 1 ? 320 : 420) * Math.pow(1.55, Math.min(60, bossIndex - 1)) * (0.92 + mode.pressure * 0.08)));
  const composition = {
    grunt: Math.max(0.38, 0.82 - logScale * 0.055),
    gunner: Math.min(0.2, Math.max(0, (wave - 1) * 0.014)),
    shield: Math.min(0.18, Math.max(0, (wave - 2) * 0.012)),
    heavy: Math.min(0.16, Math.max(0, (wave - 3) * 0.011)),
    demolition: Math.min(0.12, Math.max(0, (wave - 4) * 0.009)),
    sprinter: Math.min(0.16, Math.max(0, (wave - 1) * 0.016)),
    reflector: Math.min(0.1, Math.max(0, (wave - 5) * 0.008)),
    swarmer: Math.min(0.12, Math.max(0, (wave - 7) * 0.01)),
    warden: Math.min(0.08, Math.max(0, (wave - 5) * 0.008)),
    bulwark: Math.min(0.09, Math.max(0, (wave - 4) * 0.009)),
    sapper: Math.min(0.1, Math.max(0, (wave - 3) * 0.012)),
    technical: Math.min(0.07, Math.max(0, (wave - 6) * 0.008)),
    transport: Math.min(0.05, Math.max(0, (wave - 8) * 0.006)),
  };
  const total = Object.values(composition).reduce((sum, value) => sum + value, 0);
  for (const key of Object.keys(composition)) composition[key] /= total;
  return Object.freeze({
    wave,
    difficulty: mode.id,
    duration,
    activeTarget,
    activeCap: MAX_ACTIVE_ENEMIES,
    hordeSize,
    spawnInterval,
    enemySpeed,
    bossHp,
    bossPhaseCount: 3,
    bossCadence: Math.max(0.62, 1.48 / mode.cadence - logScale * 0.035),
    pressure: mode.pressure,
    bossReward: 700 + wave * 90,
    composition: Object.freeze(composition),
  });
}
