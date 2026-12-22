// Sound and music. Everything is computed on the device (see sound-bank.mjs and
// music.mjs), so there are no files to fetch. The AudioContext is made on the
// first tap or key press, because browsers keep a page silent until then.
// Browser tests exercise the same audio path as players; automation is not a mute switch.

import { BANK_RATE, prepareNextSound, soundSamples } from './sound-bank.mjs';
import { STEP_SECONDS, STEPS, BEAT_SECONDS, chordAt, midiHz, stepNotes, tuneToChord } from './music.mjs';

// The first key once silenced everything; it now belongs to the effects, and a
// player who had muted the game keeps both off until they choose otherwise.
const EFFECTS_KEY = 'blastline.muted.v1';
const MUSIC_KEY = 'blastline.music-muted.v1';
const stored = key => { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } };
const store = (key, value) => { try { globalThis.localStorage?.setItem(key, value ? '1' : '0'); } catch { /* private mode: this session only */ } };
let effectsMuted = stored(EFFECTS_KEY) === '1';
let musicMuted = (stored(MUSIC_KEY) ?? stored(EFFECTS_KEY)) === '1';

const MAX_SFX_VOICES = 28;
const MAX_MUSIC_VOICES = 44;
const QUIET_VOICES = 18; // Shots and ticks give way here, so a kill or a warning always has room.
const LOOKAHEAD = .2;
const EFFECTS_LEVEL = .8;
const MUSIC_LEVEL = .62;
const FADE = .03;

let ctx = null;
let effectsBus = null, musicBus = null, musicTone = null, musicDuck = null;
let instruments = null, padSides = null;
let sea = null;
let activeVoices = 0, peakVoices = 0, droppedVoices = 0, musicVoices = 0;
const buffers = new Map();
const lastAt = new Map();
const crowd = new Map();

const scene = { mood: 'calm', energy: .5, chapter: 0, hushed: false };
const player = { running: false, mood: 'calm', bar: 0, step: 0, next: 0, energy: .5, bars: {} };

function bufferFor(name) {
  let buffer = buffers.get(name);
  if (!buffer) {
    const samples = soundSamples(name);
    buffer = ctx.createBuffer(1, samples.length, BANK_RATE);
    buffer.getChannelData(0).set(samples);
    buffers.set(name, buffer);
  }
  return buffer;
}

function gainNode(value, target) {
  const node = ctx.createGain();
  node.gain.value = value;
  if (target) node.connect(target);
  return node;
}

function panned(value, amount, target) {
  if (!ctx.createStereoPanner) return gainNode(value, target);
  const pan = ctx.createStereoPanner();
  pan.pan.value = amount;
  pan.connect(target);
  return gainNode(value, pan);
}

/** A gentle ceiling: straight through at normal levels, rounding off before full scale. */
function ceilingCurve() {
  const curve = new Float32Array(1025), knee = .8;
  for (let i = 0; i < curve.length; i += 1) {
    const x = i / 512 - 1, size = Math.abs(x);
    curve[i] = size <= knee ? x : Math.sign(x) * (knee + (.96 - knee) * Math.tanh((size - knee) / (.96 - knee)));
  }
  return curve;
}

function buildGraph() {
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = ceilingCurve();
  ceiling.connect(ctx.destination);
  // The compressor adds its own make-up gain; the next stage takes it back out.
  const trim = gainNode(.82, ceiling);
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -15; glue.knee.value = 10; glue.ratio.value = 6;
  glue.attack.value = .004; glue.release.value = .17;
  glue.connect(trim);

  effectsBus = gainNode(effectsMuted ? 0 : EFFECTS_LEVEL, glue);
  musicBus = gainNode(musicMuted ? 0 : MUSIC_LEVEL, glue);
  musicDuck = gainNode(1, musicBus);
  musicTone = ctx.createBiquadFilter();
  musicTone.type = 'lowpass'; musicTone.frequency.value = 16000; musicTone.Q.value = .4;
  musicTone.connect(musicDuck);

  const drums = gainNode(.44, musicTone), pluck = panned(.62, -.38, musicTone);
  // One quiet echo gives the pluck and the tune some air.
  const echo = ctx.createDelay(1), feedback = gainNode(.3), echoOut = panned(.42, .62, musicTone);
  echo.delayTime.value = STEP_SECONDS * 3;
  echo.connect(feedback); feedback.connect(echo); echo.connect(echoOut);
  const lead = panned(.5, .08, musicTone);
  pluck.connect(echo); lead.connect(echo);
  const hats = panned(.62, .3, musicTone);
  // Chord notes spread left, middle and right; mono speakers simply add them up.
  padSides = [panned(.3, -.62, musicTone), gainNode(.26, musicTone), panned(.3, .62, musicTone)];
  instruments = {
    kick: drums, snare: gainNode(.72, musicTone), clap: gainNode(.5, musicTone), tom: gainNode(.5, musicTone), crash: gainNode(.4, musicTone),
    hat: hats, openHat: hats, bass: gainNode(.27, musicTone), pluck, lead, bell: gainNode(.4, musicTone),
  };
}

function ensureContext() {
  if (ctx) return ctx;
  const AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextCtor) return null;
  try { ctx = new AudioContextCtor({ latencyHint: 'interactive' }); buildGraph(); }
  catch { ctx = null; return null; }
  return ctx;
}

function finishVoice(source, gain, isMusic) {
  if (isMusic) musicVoices += 1;
  else { activeVoices += 1; peakVoices = Math.max(peakVoices, activeVoices); }
  source.onended = () => {
    source.onended = null;
    if (isMusic) musicVoices = Math.max(0, musicVoices - 1); else activeVoices = Math.max(0, activeVoices - 1);
    source.disconnect(); gain.disconnect();
  };
}

/**
 * One effect. `every` is the shortest gap between two of the same kind; `quiet`
 * marks the constant small sounds that step aside when the mix is full. Repeats
 * within a moment get softer, so fifty kills read as a crowd and not a wall.
 */
function play(name, { gain = .3, rate = 1, delay = 0, every = 0, key = name, quiet = false } = {}) {
  if (!ctx || effectsMuted || ctx.state === 'closed') return false;
  const now = ctx.currentTime;
  if (every && now - (lastAt.get(key) ?? -Infinity) < every) return false;
  if (activeVoices >= (quiet ? QUIET_VOICES : MAX_SFX_VOICES)) { droppedVoices += 1; return false; }
  let level = gain;
  if (every) {
    const seen = crowd.get(key), recent = seen ? seen.count * Math.exp(-(now - seen.at) / .22) : 0;
    crowd.set(key, { at: now, count: recent + 1 });
    level /= Math.sqrt(1 + recent * .55);
    lastAt.set(key, now);
  }
  const source = ctx.createBufferSource();
  source.buffer = bufferFor(name);
  source.playbackRate.value = rate;
  const volume = gainNode(level, effectsBus);
  source.connect(volume);
  finishVoice(source, volume, false);
  source.start(now + delay);
  return true;
}

const vary = (amount = .04) => 1 + (Math.random() * 2 - 1) * amount;
const pick = (name, count) => `${name}${Math.floor(Math.random() * count)}`;
/** Chimes borrow the chord that is sounding, so they always belong to the music. */
const chime = (notes, { gain = .2, gap = .06, name = 'bell', delay = 0 } = {}) => notes.forEach((note, index) =>
  play(name, { gain, rate: midiHz(note) / 440, delay: delay + index * gap }));
/** Speed that moves a sound written at A onto the chord note nearest above `note`. */
const onChord = (note, written) => midiHz(tuneToChord(note, currentChord())) / written;
function currentChord() { return chordAt(player.mood, player.bar); }
function chordNotes(low, count) {
  const chord = currentChord(), notes = [];
  for (let at = tuneToChord(low, chord); notes.length < count; at = tuneToChord(at + 1, chord)) notes.push(at);
  return notes;
}

// --- switches and life cycle ---

export function unlock() {
  const context = ensureContext();
  if (!context) return;
  if (!isMuted()) wake();
  startSea();
}
/** Computes the next sound while the menu is idle. Returns false when all are ready. */
export function prepare() { return prepareNextSound(); }
/** A hidden page goes silent and stops spending battery on sound. */
export function sleep() { if (ctx?.state === 'running') ctx.suspend?.()?.catch?.(() => {}); }
export function wake() { if (ctx && !isMuted() && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.()?.catch?.(() => {}); }

export function isSupported() { return Boolean(globalThis.AudioContext || globalThis.webkitAudioContext); }
export function isMusicMuted() { return musicMuted; }
export function isEffectsMuted() { return effectsMuted; }
export function isMuted() { return musicMuted && effectsMuted; }
function glide(param, value, time = FADE) {
  param.cancelScheduledValues(ctx.currentTime);
  param.setTargetAtTime(value, ctx.currentTime, time);
}
export function setEffectsMuted(value) {
  effectsMuted = Boolean(value);
  store(EFFECTS_KEY, effectsMuted);
  if (effectsBus) glide(effectsBus.gain, effectsMuted ? 0 : EFFECTS_LEVEL);
  rest();
}
export function setMusicMuted(value) {
  musicMuted = Boolean(value);
  store(MUSIC_KEY, musicMuted);
  if (musicBus) glide(musicBus.gain, musicMuted ? 0 : MUSIC_LEVEL);
  if (musicMuted) player.running = false;
  rest();
}
/** With both switches off the sound engine stops, once the fade is over. */
function rest() {
  if (!isMuted()) wake();
  else setTimeout(() => { if (isMuted()) sleep(); }, 200);
}
let beforeMute = { music: false, effects: false };
export function setMuted(value) {
  if (value) {
    if (!isMuted()) beforeMute = { music: musicMuted, effects: effectsMuted };
    setMusicMuted(true); setEffectsMuted(true);
  } else { setMusicMuted(beforeMute.music); setEffectsMuted(beforeMute.effects); }
}
export function toggleMute() { setMuted(!isMuted()); return isMuted(); }

function startSea() {
  if (!ctx || sea) return;
  const source = ctx.createBufferSource();
  source.buffer = bufferFor('sea'); source.loop = true;
  source.connect(gainNode(.035, effectsBus));
  source.start();
  sea = source;
}

// --- music ---

/** What is going on, told once a frame. The music follows at its next sixteenth. */
export function setScene({ mood = 'calm', energy = .5, chapter = 0, hushed = false } = {}) {
  scene.mood = mood; scene.energy = energy; scene.chapter = chapter;
  if (scene.hushed !== hushed) {
    scene.hushed = hushed;
    if (musicTone) glide(musicTone.frequency, hushed ? 850 : 16000, .09);
  }
  pump();
}

/** 0 on the beat, rising to 1 just before the next; null when no music plays. */
export function beatPhase() {
  if (!player.running || !ctx) return null;
  const since = ctx.currentTime - (player.next - player.step * STEP_SECONDS);
  return ((since / BEAT_SECONDS) % 1 + 1) % 1;
}

function enterMood(mood) {
  player.bars[player.mood] = player.bar + (player.step > 0 ? 1 : 0);
  player.mood = mood;
  // Frenzy and the end of a run always open on their first bar; the rest pick up where they left off.
  // Leaving a fight for a menu lands on C major, the chord the wave-clear chime spells out.
  player.bar = mood === 'frenzy' || mood === 'over' ? 0 : mood === 'calm' ? 4 : player.bars[mood] || 0;
  player.step = 0;
}

function pump() {
  if (!ctx || musicMuted || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (!player.running || player.next < now - .02) {
    // First start, or the page was away: rejoin a moment from now instead of rushing to catch up.
    player.running = true;
    player.next = now + .05;
  }
  while (player.next < now + LOOKAHEAD) {
    if (scene.mood !== player.mood) enterMood(scene.mood);
    if (player.step === 0) player.energy = scene.energy;
    for (const [name, note, level, length] of stepNotes({ mood: player.mood, bar: player.bar, step: player.step, energy: player.energy, chapter: scene.chapter })) {
      playNote(name, note, level, length, player.next);
    }
    player.next += STEP_SECONDS;
    player.step += 1;
    if (player.step === STEPS) { player.step = 0; player.bar += 1; }
  }
}

function playNote(name, note, level, length, at) {
  if (musicVoices >= MAX_MUSIC_VOICES) return;
  const source = ctx.createBufferSource();
  source.buffer = bufferFor(name);
  const rate = note ? midiHz(note) / (name === 'bass' ? 110 : 440) : 1;
  source.playbackRate.value = rate;
  const volume = gainNode(level, name === 'pad' ? padSides[note % 3] : instruments[name]);
  source.connect(volume);
  const held = length * STEP_SECONDS, full = source.buffer.duration / rate;
  finishVoice(source, volume, true);
  source.start(at);
  if (note && full > held + .12) {
    volume.gain.setValueAtTime(level, at + held);
    volume.gain.setTargetAtTime(0, at + held, .025);
    source.stop(at + held + .16);
  }
}

/** Music steps back for a moment so a big sound can land. */
function duck(depth, hold) {
  if (!musicDuck || musicMuted) return;
  const now = ctx.currentTime, gain = musicDuck.gain;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(depth, now, .012);
  gain.setTargetAtTime(1, now + hold, .14);
}

// --- effects ---

export function shot(frenzy = false) {
  play(frenzy ? pick('zap', 3) : pick('shot', 4), { gain: (frenzy ? .15 : .13) * vary(.16), rate: vary(.05), every: .06, key: 'shot', quiet: true });
}
export function hit() { play(pick('hit', 3), { gain: .075, rate: vary(.06), every: .06, key: 'hit', quiet: true }); }

// A streak climbs A minor's five-note scale, bent to the chord of the moment.
const STREAK_SCALE = [0, 3, 5, 7, 10];
export function streakPitch(streak = 0) {
  const step = Math.max(0, Math.min(13, Math.floor((Number(streak) || 0) / 4)));
  return 220 * 2 ** ((STREAK_SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
}
export function kill(streak = 0) {
  if (!play(pick('kill', 3), { gain: .3, rate: vary(.07), every: .045, key: 'kill' }) || streak < 2) return;
  const note = 69 + 12 * Math.log2(streakPitch(streak) / 440);
  play('bell', { gain: .07, rate: midiHz(tuneToChord(note, currentChord()) + 12) / 440, every: .11, key: 'blip', quiet: true });
}
export function explosion() {
  if (play('explosion', { gain: .52, rate: vary(.08), every: .09 })) duck(.72, .12);
}
export function frenzy() {
  play('frenzyHit', { gain: .75 });
  chime([69, 72, 76, 81], { gain: .2, gap: .055, delay: .05 });
  duck(.35, .16);
}
export function frenzyEnd() { play('frenzyOut', { gain: .3 }); }

export function waveClear(flawless = false) {
  chime(flawless ? [72, 76, 79, 84, 88] : [67, 72, 76], { gain: .26, gap: .09 });
  duck(.45, .6);
}
export function gameOver() {
  play('bossHorn', { gain: .4, rate: .75 });
  chime([76, 72, 69, 64], { gain: .24, gap: .3, delay: .15 });
  duck(.3, .9);
}
export function gateGood() { chime(chordNotes(72, 3), { gain: .2, gap: .055 }); }
export function gateBad() { chime(chordNotes(57, 3).reverse(), { gain: .34, gap: .075, name: 'pluck' }); }
/** The horn plays a root and its fifth, so it sits on the chord's root. */
const hornRate = () => midiHz(currentChord().root) / 110;
export function bossHit() { play('bossHit', { gain: .19, rate: onChord(57, 220), every: .1, quiet: true }); }
export function bossPhase() { if (play('bossHorn', { gain: .6, rate: hornRate(), every: .3 })) duck(.5, .5); }
/** Something is coming: two low knocks, unlike any reward sound. */
export function warning() {
  play('bossHorn', { gain: .34, rate: hornRate() * 1.5, every: .3, key: 'warning' });
  for (const delay of [0, .16]) play('tom', { gain: .45, rate: 1.5, delay });
  duck(.6, .3);
}
export function squadBlock(protectedHit) {
  play(protectedHit ? 'shield' : 'plate', { gain: protectedHit ? .16 : .2, rate: protectedHit ? onChord(76, 880) : onChord(64, 440), every: .09, key: 'block' });
}
export function damage() { play('hurt', { gain: .72, rate: hornRate(), every: .1 }); }
export function uiClick() { play('click', { gain: .22 }); }
export function purchase() { chime(chordNotes(76, 2), { gain: .22, gap: .06 }); }
export function streak(level = 2) {
  const tier = Math.max(2, Math.min(10, Math.round(level)));
  chime(chordNotes(64 + tier, 3), { gain: .12 + Math.min(5, tier) * .012, gap: .04 });
}

export function diagnostics() {
  return { supported: isSupported(), contextState: ctx?.state || 'locked', muted: isMuted(), musicMuted, effectsMuted,
    activeVoices, peakVoices, droppedVoices, maxVoices: MAX_SFX_VOICES, musicVoices, ambience: Boolean(sea),
    music: { running: player.running, mood: player.mood, bar: player.bar, step: player.step, energy: player.energy } };
}
