// Fully procedural WebAudio -- no binary audio assets. The AudioContext is constructed
// lazily on the first user gesture (unlock()) so autoplay policies never block it.
// Browser tests exercise the same audio path as players; automation is not a mute switch.

let ctx = null;
let masterGain = null;
let sfxGain = null;
const MUTE_KEY = 'blastline.muted.v1';
// Persisted mute preference: mobile sessions reload constantly, and a player who
// mutes should stay muted across them.
let muted = (() => { try { return globalThis.localStorage?.getItem(MUTE_KEY) === '1'; } catch { return false; } })();
let noiseBuffer = null;
let ambience = null;
let lastShotAt = -Infinity;
let activeVoices = 0;
let peakVoices = 0;
let droppedVoices = 0;

const MAX_SFX_VOICES = 32;
const SHOT_MIN_INTERVAL = .06;

function releaseVoiceOnEnd(source, ...nodes) {
  activeVoices += 1;
  peakVoices = Math.max(peakVoices, activeVoices);
  let released = false;
  source.onended = () => {
    if (released) return;
    released = true;
    activeVoices = Math.max(0, activeVoices - 1);
    source.disconnect();
    for (const node of nodes) node.disconnect();
    source.onended = null;
  };
}

function voiceAvailable() {
  if (!ctx || muted || ctx.state === 'closed') return false;
  if (activeVoices < MAX_SFX_VOICES) return true;
  droppedVoices += 1;
  return false;
}

function ensureContext() {
  if (ctx) return ctx;
  const AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextCtor) return null;
  ctx = new AudioContextCtor();
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 1;
  masterGain.connect(ctx.destination);
  sfxGain = ctx.createGain();
  sfxGain.gain.value = .55;
  sfxGain.connect(masterGain);
  return ctx;
}

function getNoiseBuffer() {
  if (!ctx) return null;
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return noiseBuffer;
}

function playNoiseBurst({ duration = .05, gain = .04, filterType = 'lowpass', freqStart = 4000, freqEnd = 800, delay = 0 } = {}) {
  if (!voiceAvailable()) return;
  const t0 = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer();
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + duration);
  source.connect(filter).connect(g).connect(sfxGain);
  releaseVoiceOnEnd(source, filter, g);
  source.start(t0);
  source.stop(t0 + duration + .02);
}

function playTone({ type = 'sine', freqStart, freqEnd = null, duration = .12, gain = .05, delay = 0 } = {}) {
  if (!voiceAvailable()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + duration);
  osc.connect(g).connect(sfxGain);
  releaseVoiceOnEnd(osc, g);
  osc.start(t0);
  osc.stop(t0 + duration + .02);
}

export function unlock() {
  const context = ensureContext();
  if (context && context.state === 'suspended') context.resume()?.catch(() => {});
  startAmbience();
}

export function isSupported() { return Boolean(globalThis.AudioContext || globalThis.webkitAudioContext); }
export function isMuted() { return muted; }
export function setMuted(value) {
  muted = Boolean(value);
  try { globalThis.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* private mode: session-only mute */ }
  if (masterGain) masterGain.gain.value = muted ? 0 : 1;
}
export function toggleMute() { setMuted(!muted); return muted; }

export function shot() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  if (t - lastShotAt < SHOT_MIN_INTERVAL) return;
  lastShotAt = t;
  const jitter = 1 + (Math.random() * 2 - 1) * .08;
  playNoiseBurst({ duration: .05, gain: .035, freqStart: 4000 * jitter, freqEnd: 800 * jitter });
}

let lastHitAt = -Infinity;
const HIT_MIN_INTERVAL = .035;
export function hit() {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (t - lastHitAt < HIT_MIN_INTERVAL) return;
  lastHitAt = t;
  playNoiseBurst({ duration: .025, gain: .03, filterType: 'bandpass', freqStart: 2000, freqEnd: 2000 });
}

let lastKillAt = -Infinity;
let lastKillToneAt = -Infinity;
// Five notes that agree with each other in any order, so a fast streak climbs
// like a tune instead of a siren.
const STREAK_SCALE = [0, 2, 4, 7, 9];
export function streakPitch(streak = 0) {
  const step = Math.max(0, Math.min(14, Math.floor((Number(streak) || 0) / 4)));
  return 220 * 2 ** ((STREAK_SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
}
export function kill(streak = 0) {
  if (!ctx || ctx.currentTime - lastKillAt < .04) return;
  lastKillAt = ctx.currentTime;
  playNoiseBurst({ duration: .12, gain: .045, freqStart: 1200, freqEnd: 300 });
  if (streak < 2 || ctx.currentTime - lastKillToneAt < .09) return;
  lastKillToneAt = ctx.currentTime;
  const pitch = streakPitch(streak);
  playTone({ type: 'triangle', freqStart: pitch, freqEnd: pitch * 1.02, duration: .09, gain: .016 });
}

export function frenzy() {
  playTone({ type: 'sawtooth', freqStart: 160, freqEnd: 880, duration: .34, gain: .034 });
  [587.33, 739.99, 880, 1174.66].forEach((freq, index) => playTone({ type: 'triangle', freqStart: freq, duration: .2, gain: .034, delay: .1 + index * .055 }));
}

export function waveClear(flawless = false) {
  const notes = flawless ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [392, 523.25, 659.25];
  notes.forEach((freq, index) => playTone({ type: 'triangle', freqStart: freq, duration: index === notes.length - 1 ? .42 : .15, gain: .042, delay: index * .085 }));
}

let lastExplosionAt = -Infinity;
export function explosion() {
  if (!ctx || ctx.currentTime - lastExplosionAt < .08) return;
  lastExplosionAt = ctx.currentTime;
  playNoiseBurst({ duration: .3, gain: .08, freqStart: 900, freqEnd: 100 });
  playTone({ type: 'sawtooth', freqStart: 130, freqEnd: 45, duration: .3, gain: .04 });
}

export function diagnostics() {
  return { supported:isSupported(), contextState:ctx?.state || 'locked', muted,
    activeVoices, peakVoices, droppedVoices, maxVoices:MAX_SFX_VOICES, ambience:Boolean(ambience) };
}

export function gateGood() {
  [523.25, 659.25, 783.99].forEach((freq, index) => playTone({ type: 'triangle', freqStart: freq, duration: .16, gain: .045, delay: index * .05 }));
}

export function gateBad() {
  [523.25, 415.3, 349.23].forEach((freq, index) => playTone({ type: 'triangle', freqStart: freq, duration: .18, gain: .045, delay: index * .05 }));
}

let lastBossHitAt = -Infinity;
const BOSS_HIT_MIN_INTERVAL = .05;
export function bossHit() {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (t - lastBossHitAt < BOSS_HIT_MIN_INTERVAL) return;
  lastBossHitAt = t;
  playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 90, duration: .09, gain: .05 });
}

export function bossPhase() {
  playTone({ type: 'sawtooth', freqStart: 220, freqEnd: 40, duration: .5, gain: .06 });
  playNoiseBurst({ duration: .4, gain: .06, freqStart: 1200, freqEnd: 150 });
}

let lastSquadBlockAt = -Infinity;
export function squadBlock(protectedHit) {
  if (!ctx || muted || ctx.currentTime - lastSquadBlockAt < .08) return;
  lastSquadBlockAt = ctx.currentTime;
  if (protectedHit) playTone({ type: 'sine', freqStart: 740, freqEnd: 520, duration: .09, gain: .035 });
  else playNoiseBurst({ duration: .055, gain: .048, filterType: 'bandpass', freqStart: 2450, freqEnd: 1100 });
}

export function damage() {
  playTone({ type: 'square', freqStart: 300, freqEnd: 90, duration: .18, gain: .045 });
}

export function uiClick() {
  playTone({ type: 'square', freqStart: 900, duration: .04, gain: .025 });
}

export function purchase() {
  [660, 880].forEach((freq, index) => playTone({ type: 'triangle', freqStart: freq, duration: .1, gain: .035, delay: index * .05 }));
}

export function streak(level = 2) {
  const tier = Math.max(2, Math.min(10, Math.round(level)));
  const root = 392 * (1 + (tier - 2) * .08);
  [1, 1.26, 1.5].forEach((ratio, index) => playTone({
    type: 'triangle', freqStart: root * ratio, freqEnd: root * ratio * 1.04,
    duration: .12 + index * .025, gain: .027 + Math.min(5, tier) * .004, delay: index * .035,
  }));
}

function startAmbience() {
  if (!ctx || ambience) return;
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer();
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = .07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain).connect(filter.frequency);
  const gain = ctx.createGain();
  gain.gain.value = .018;
  source.connect(filter).connect(gain).connect(masterGain);
  source.start();
  lfo.start();
  ambience = { source, lfo };
}
