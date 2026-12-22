// Every sound in the game, computed once as plain samples. No files to load,
// nothing licensed, and each one plays back as a single buffer, which is far
// cheaper on a phone than building oscillators and filters for every shot.

export const BANK_RATE = 44100;
const TAU = Math.PI * 2;

function randomFrom(seed) {
  let value = seed >>> 0 || 1;
  return () => { value ^= value << 13; value >>>= 0; value ^= value >>> 17; value ^= value << 5; value >>>= 0; return value / 2147483648 - 1; };
}

const seconds = duration => new Float32Array(Math.ceil(duration * BANK_RATE));

/** Two-pole filter whose corner can move. `mode`: 0 low, 1 band, 2 high. */
function filtered(samples, cutoffAt, q = .7, mode = 0) {
  let low = 0, band = 0;
  const damp = 1 / q;
  for (let i = 0; i < samples.length; i += 1) {
    const g = Math.tan(Math.PI * Math.min(.45, cutoffAt(i / BANK_RATE) / BANK_RATE));
    const high = (samples[i] - (damp + g) * band - low) / (1 + g * (g + damp));
    const mid = g * high + band; band = g * high + mid;
    const base = g * mid + low; low = g * mid + base;
    samples[i] = mode === 0 ? base : mode === 1 ? mid * damp : high;
  }
  return samples;
}

function noise(duration, seed) {
  const out = seconds(duration), random = randomFrom(seed);
  for (let i = 0; i < out.length; i += 1) out[i] = random();
  return out;
}

function shape(samples, envelope) {
  for (let i = 0; i < samples.length; i += 1) samples[i] *= envelope(i / BANK_RATE);
  return samples;
}

/** A sine whose pitch falls from `from` to `to`. The body of drums, booms and thuds. */
function sweep(duration, from, to, fall) {
  const out = seconds(duration);
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    phase += TAU * (to + (from - to) * Math.exp(-i / BANK_RATE / fall)) / BANK_RATE;
    out[i] = Math.sin(phase);
  }
  return out;
}

const TABLE = 2048;
function waveTable(harmonics) {
  const table = new Float32Array(TABLE + 1);
  harmonics.forEach((level, index) => {
    if (level) for (let i = 0; i <= TABLE; i += 1) table[i] += level * Math.sin(TAU * (index + 1) * i / TABLE);
  });
  return table;
}

/** A steady tone from a dull and a bright wave, crossfaded by `bright(t)`. */
function tone(duration, frequency, dull, sharp, bright, detune = [0], vibrato = 0) {
  const out = seconds(duration), step = 1 / detune.length;
  detune.forEach((cents, voice) => {
    const rate = frequency * 2 ** (cents / 1200) * TABLE / BANK_RATE;
    let at = voice * TABLE * .37 % TABLE;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / BANK_RATE, index = at | 0, part = at - index, mix = bright(t);
      const a = dull[index] + (dull[index + 1] - dull[index]) * part;
      const b = sharp[index] + (sharp[index + 1] - sharp[index]) * part;
      out[i] += step * (a + (b - a) * mix);
      at += rate * (vibrato ? 1 + vibrato * Math.min(1, t * 5) * Math.sin(TAU * 5.4 * t) : 1);
      if (at >= TABLE) at -= TABLE;
    }
  });
  return out;
}

function mix(...parts) {
  const out = new Float32Array(Math.max(...parts.map(([samples, , at = 0]) => samples.length + Math.round(at * BANK_RATE))));
  for (const [samples, gain, at = 0] of parts) {
    const start = Math.round(at * BANK_RATE);
    for (let i = 0; i < samples.length; i += 1) out[start + i] += samples[i] * gain;
  }
  return out;
}

/** Same peak for every sound, silent first and last samples: loudness is then set in one place, the mixer. */
function finish(samples, attack = .0008, release = .012) {
  let mean = 0, peak = 0;
  for (const value of samples) mean += value;
  mean /= samples.length;
  const inCount = Math.max(1, attack * BANK_RATE), outCount = Math.max(1, Math.min(samples.length / 2, release * BANK_RATE));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = (samples[i] - mean) * Math.min(1, i / inCount, (samples.length - 1 - i) / outCount);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak > 0) for (let i = 0; i < samples.length; i += 1) samples[i] *= .9 / peak;
  return samples;
}

const decay = tau => t => Math.exp(-t / tau);
const DULL = () => waveTable([1, .18, .05]);
const SAW = () => waveTable([1, .5, .33, .25, .2, .16, .13, .11, .09, .07, .055, .04, .03, .02]);
const HOLLOW = () => waveTable([1, .12, .33, .08, .19, .05, .13, .03, .08, .02, .05]);
const BELL = () => waveTable([1, .34, .1, .12, .03]);

const RECIPES = {
  // --- the band ---
  kick: () => finish(mix(
    [shape(sweep(.26, 196, 55, .024), decay(.07)), 1],
    [shape(filtered(noise(.02, 11), () => 5200), decay(.004)), .5])),
  snare: () => finish(mix(
    [shape(filtered(filtered(noise(.2, 12), () => 5200), () => 900, .7, 2), decay(.05)), .9],
    [shape(sweep(.14, 245, 176, .02), decay(.04)), .62])),
  clap: () => finish(mix(...[0, .011, .023].map((at, index) => [
    shape(filtered(noise(index === 2 ? .17 : .03, 13 + index), () => 1500, 1.4, 1), decay(index === 2 ? .045 : .006)), 1, at]))),
  hat: () => finish(shape(filtered(filtered(noise(.06, 17), () => 9500), () => 5200, .7, 2), decay(.014))),
  openHat: () => finish(shape(filtered(filtered(noise(.24, 18), () => 9000), () => 4800, .7, 2), decay(.07))),
  tom: () => finish(mix(
    [shape(sweep(.38, 164.8, 82.4, .04), decay(.12)), 1],
    [shape(filtered(noise(.04, 19), () => 1400), decay(.01)), .35])),
  crash: () => finish(shape(filtered(filtered(noise(1.5, 20), t => 2600 + 6000 * Math.exp(-t / .3)), () => 1500, .7, 2), decay(.36)), .001, .2),
  // Pitched ones are written at A: A2 for bass, A4 for the rest.
  bass: () => finish(shape(tone(.42, 110, DULL(), SAW(), t => .25 + .75 * Math.exp(-t / .06), [0, 6]), t => Math.min(1, t / .004) * Math.exp(-t / .2)), .003, .05),
  pluck: () => finish(shape(tone(.5, 440, DULL(), SAW(), t => .12 + .88 * Math.exp(-t / .09), [-5, 5]), decay(.12)), .002, .08),
  lead: () => finish(shape(tone(.85, 440, HOLLOW(), SAW(), t => .45 * Math.exp(-t / .16) + .3, [-7, 0, 7], .0035), t => .35 * Math.exp(-t / .5) + .65 * Math.exp(-t / .2)), .006, .15),
  pad: () => finish(shape(tone(2.6, 440, DULL(), SAW(), t => .34 + .2 * Math.sin(Math.PI * t / 2.6), [-9, 0, 8]), t => Math.min(1, t / .35) * Math.min(1, (2.6 - t) / 1.1)), .01, .1),
  bell: () => finish(shape(tone(.9, 440, DULL(), BELL(), decay(.12), [0, 3]), decay(.2)), .0015, .2),

  // --- the fight ---
  ...Object.fromEntries([0, 1, 2, 3].map(n => [`shot${n}`, () => finish(mix(
    [shape(filtered(noise(.07, 31 + n), t => 1500 + (5200 + n * 260) * Math.exp(-t / .012)), decay(.014)), 1],
    [shape(sweep(.07, 420 + n * 14, 140, .012), decay(.013)), .5]))])),
  ...Object.fromEntries([0, 1, 2].map(n => [`zap${n}`, () => finish(mix(
    [shape(sweep(.1, 1250 + n * 90, 260, .02), decay(.024)), .7],
    [shape(filtered(noise(.08, 41 + n), t => 1700 + 5600 * Math.exp(-t / .015)), decay(.015)), .7],
    [shape(sweep(.1, 190, 90, .02), decay(.025)), .5]))])),
  ...Object.fromEntries([0, 1, 2].map(n => [`hit${n}`, () => finish(shape(filtered(noise(.045, 51 + n), () => 1500 + n * 170, 1.6, 1), decay(.009)))])),
  ...Object.fromEntries([0, 1, 2].map(n => [`kill${n}`, () => finish(mix(
    [shape(sweep(.15, 380 + n * 30, 125, .02), decay(.032)), .8],
    [shape(filtered(noise(.16, 61 + n), t => 700 + 5200 * Math.exp(-t / .025)), decay(.034)), 1.05]))])),
  explosion: () => finish(mix(
    [shape(sweep(.75, 150, 42, .06), decay(.15)), .85],
    [shape(filtered(noise(.75, 71), t => 220 + 5200 * Math.exp(-t / .07)), t => Math.exp(-t / .16)), 1.2],
    [shape(filtered(noise(.4, 72), () => 700, 1.2, 1), decay(.09)), .3, .05]), .001, .1),
  bossHit: () => finish(mix(
    [shape(tone(.16, 220, DULL(), HOLLOW(), () => .8), decay(.012)), .2],
    [shape(sweep(.12, 660, 110, .008), decay(.018)), .6],
    [shape(filtered(noise(.05, 73), () => 2600, 1.2, 1), decay(.012)), .8])),
  // Everything with a pitch is written at an A, so the player can move it onto
  // the chord that is sounding. A low brass-like swell over a boom:
  bossHorn: () => finish(mix(
    [filtered(shape(tone(1.15, 110, SAW(), SAW(), () => 0, [-8, 0, 8]), t => Math.min(1, t / .06) * Math.exp(-Math.max(0, t - .25) / .3)), t => 420 + 2700 * Math.min(1, t / .1) * Math.exp(-t / .38)), 1],
    [filtered(shape(tone(1.15, 164.81, SAW(), SAW(), () => 0, [-6, 6]), t => Math.min(1, t / .08) * Math.exp(-Math.max(0, t - .25) / .28)), t => 500 + 1700 * Math.exp(-t / .3)), .5],
    [shape(sweep(.8, 120, 41, .08), decay(.17)), .55]), .004, .2),
  shield: () => finish(mix(
    [shape(tone(.32, 880, DULL(), BELL(), decay(.05)), decay(.07)), .8],
    [shape(filtered(noise(.05, 74), () => 2600, 1.2, 1), decay(.01)), .3])),
  plate: () => finish(mix(
    [shape(tone(.16, 440, DULL(), HOLLOW(), () => .7), decay(.03)), .7],
    [shape(filtered(noise(.07, 75), () => 1700, 1.3, 1), decay(.014)), .6])),
  hurt: () => finish(mix(
    [shape(sweep(.3, 320, 90, .03), decay(.06)), .8],
    [filtered(shape(tone(.24, 110, SAW(), SAW(), () => 0, [-14, 14]), decay(.08)), t => 500 + 2400 * Math.exp(-t / .05)), .7],
    [shape(filtered(noise(.12, 76), t => 700 + 4200 * Math.exp(-t / .03)), decay(.03)), .9]), .001, .05),
  click: () => finish(mix(
    [shape(sweep(.05, 1050, 620, .006), decay(.009)), .8],
    [shape(filtered(noise(.02, 77), () => 2600), decay(.004)), .25])),
  // Frenzy: a hit you feel, air rushing up; then the air falling away again.
  frenzyHit: () => finish(mix(
    [shape(sweep(1.1, 210, 38, .11), decay(.28)), 1],
    [shape(filtered(noise(1.1, 78), t => 500 + 7000 * Math.exp(-t / .16)), decay(.17)), .8],
    [shape(sweep(.45, 220, 880, .2), t => Math.sin(Math.PI * Math.min(1, t / .45)) ** 2 * .7), .16]), .001, .2),
  frenzyOut: () => finish(mix(
    [filtered(shape(noise(.8, 79), t => Math.sin(Math.PI * Math.min(1, t / .8)) ** 1.5), t => 260 + 2600 * Math.exp(-t / .22), .9), 1],
    [shape(sweep(.7, 440, 82, .2), t => Math.sin(Math.PI * Math.min(1, t / .7)) ** 1.2), .34]), .01, .15),
  sea: () => {
    const out = filtered(noise(4, 80), () => 420, .6);
    // The end is folded over the start, so the loop has no seam.
    const fold = Math.round(.8 * BANK_RATE), length = out.length - fold, loop = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      const part = i / fold;
      loop[i] = i < fold ? out[i] * Math.sqrt(part) + out[length + i] * Math.sqrt(1 - part) : out[i];
    }
    let peak = 0; for (const value of loop) peak = Math.max(peak, Math.abs(value));
    return loop.map(value => value * .9 / peak);
  },
};

export const SOUND_NAMES = Object.keys(RECIPES);
const made = new Map();
export function soundSamples(name) {
  if (!made.has(name)) made.set(name, RECIPES[name]());
  return made.get(name);
}

/** Computes one more sound; true while there are any left. Lets the menu do this in idle moments. */
export function prepareNextSound() {
  const next = SOUND_NAMES.find(name => !made.has(name));
  if (!next) return false;
  soundSamples(next);
  return made.size < SOUND_NAMES.length;
}
