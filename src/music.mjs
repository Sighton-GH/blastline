// The score. Pure data and arithmetic: which notes fall on which sixteenth, for
// a given mood. The player in audio.mjs only turns these into sound.
//
// Everything sits in A minor, and the melodies use its five-note scale, so the
// game's own chimes (tuned from `chordAt`) can land anywhere without clashing.

export const TEMPO = 132;
export const STEPS = 16;
export const STEP_SECONDS = 60 / TEMPO / 4;
export const BEAT_SECONDS = 60 / TEMPO;
export const MOODS = Object.freeze(['calm', 'wave', 'boss', 'frenzy', 'over']);

const A2 = 45;
// Root as semitones above A, then the chord's own notes above that root.
const CHORDS = { Am: [0, [0, 3, 7]], F: [-4, [0, 4, 7]], C: [3, [0, 4, 7]], G: [-2, [0, 4, 7]], Dm: [5, [0, 3, 7]], Em: [-5, [0, 3, 7]] };
const FORM = {
  calm: ['Am', 'Am', 'F', 'F', 'C', 'C', 'G', 'G', 'Dm', 'Dm', 'Am', 'Am', 'F', 'F', 'G', 'G'],
  wave: [
    'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G',
    'F', 'G', 'Am', 'C', 'F', 'G', 'Am', 'Am',
    'Dm', 'Am', 'F', 'G', 'Dm', 'Am', 'F', 'G',
    'Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'G'],
  boss: ['Am', 'Am', 'F', 'Em', 'Am', 'Am', 'Dm', 'Em'],
  frenzy: ['Am', 'F', 'C', 'G', 'F', 'G', 'Am', 'Am'],
  over: ['Am', 'F', 'Dm', 'Am'],
};

export function chordAt(mood, bar) {
  const form = FORM[mood] || FORM.calm;
  const name = form[((bar % form.length) + form.length) % form.length];
  const [root, notes] = CHORDS[name];
  return { name, root: A2 + root, notes: notes.map(note => A2 + root + note) };
}

export const midiHz = note => 440 * 2 ** ((note - 69) / 12);

// Melody bars: [step, midi note, length in steps]. E5 = 76, A4 = 69.
const HOOK = [
  [[0, 76, 3], [3, 76, 3], [6, 74, 2], [8, 72, 4], [12, 74, 2], [14, 76, 2]],
  [[0, 72, 3], [3, 72, 3], [6, 69, 2], [8, 69, 6]],
  [[0, 76, 3], [3, 76, 3], [6, 79, 2], [8, 76, 4], [12, 74, 2], [14, 72, 2]],
  [[0, 74, 3], [3, 74, 3], [6, 71, 2], [8, 74, 6]],
  [[0, 81, 3], [3, 79, 3], [6, 76, 2], [8, 72, 4], [12, 74, 2], [14, 76, 2]],
  [[0, 74, 3], [3, 74, 3], [6, 76, 2], [8, 79, 6]],
  [[0, 76, 3], [3, 74, 3], [6, 72, 2], [8, 69, 8]],
  [[0, 69, 2], [4, 72, 2], [8, 76, 2], [12, 81, 4]],
];
// A slower line for the last half of a long wave.
const VERSE = {
  Am: [[0, 69, 6], [6, 72, 4], [12, 76, 4]], F: [[0, 72, 6], [6, 69, 6]], C: [[0, 76, 6], [6, 74, 2], [8, 72, 6]],
  G: [[0, 74, 6], [6, 71, 4], [12, 74, 4]], Dm: [[0, 74, 6], [6, 69, 4], [12, 74, 4]], Em: [[0, 71, 6], [6, 76, 6]],
};

const ARPS = [
  [0, -1, 1, -1, 2, -1, 1, -1, 3, -1, 2, -1, 1, -1, 2, -1],
  [0, -1, -1, 1, -1, -1, 2, -1, 3, -1, -1, 2, -1, -1, 1, -1],
  [2, -1, 1, -1, 0, -1, 1, 2, -1, 3, -1, 2, -1, 1, -1, 0],
];
const HATS = [.55, 0, .3, 0, .7, 0, .3, 0, .55, 0, .3, 0, .7, 0, .3, .22];

/**
 * All notes on one sixteenth. Each is [instrument, midi note or 0, level, length in steps].
 * `energy` 0 to 1 decides how many layers a wave has; `chapter` picks the pluck pattern.
 */
export function stepNotes({ mood = 'calm', bar = 0, step = 0, energy = .5, chapter = 0 } = {}) {
  const notes = [], chord = chordAt(mood, bar), add = (...note) => notes.push(note);
  const tones = [...chord.notes, chord.notes[0] + 12];
  const last = bar % 4 === 3, half = bar % 8 === 7;

  if (step === 0) {
    const level = { calm: .4, over: .4, wave: .3, boss: .34, frenzy: .3 }[mood];
    // Close voicing around middle C, so changes move by small steps.
    for (const note of chord.notes) { let at = note; while (at < 57) at += 12; while (at > 68) at -= 12; add('pad', at, level, STEPS); }
  }

  if (mood === 'calm' || mood === 'over') {
    if (step === 0) add('bass', chord.root < 43 ? chord.root + 12 : chord.root, .42, 6);
    if (mood === 'calm') {
      const pick = ARPS[(chapter + (bar >> 3)) % ARPS.length][step];
      if (pick >= 0) add('pluck', tones[pick] + 24, step === 0 ? .5 : .32 + .06 * (step % 3), 2);
    } else if (step % 8 === 0) add('bell', tones[(bar + step / 8) % 3] + 24, .3, 6);
    return notes;
  }

  if (mood === 'wave') {
    if (step === 0 || step === 8 || (energy > .45 && step === 10) || (half && step === 14)) add('kick', 0, step === 10 ? .6 : .9, 1);
    if (energy > .3 && (step === 4 || step === 12)) add('snare', 0, .62, 1);
    if (energy > .7 && last && step >= 13) add('snare', 0, .26 + .1 * (step - 13), 1);
    if (HATS[step] && (energy > .5 || step % 4 === 2 || step % 8 === 4)) add('hat', 0, HATS[step], 1);
    if (energy > .6 && half && step === 14) add('openHat', 0, .4, 2);
    const drive = [1, 0, 0, .8, 0, 0, .85, 0, .9, 0, 0, .8, 0, 0, .7, 0][step];
    if (drive) add('bass', chord.root + (step === 14 && !last ? 12 : 0), drive * .85, step === 14 ? 2 : 3);
    const pick = ARPS[(chapter + (bar >> 3)) % ARPS.length][step];
    if (pick >= 0 && (energy > .2 || step % 4 === 0)) add('pluck', tones[pick] + 24, (step % 4 === 0 ? .46 : .34) * (.75 + .25 * energy), 2);
    // The tune rests as often as it plays: two phrases in, two phrases out.
    if (energy > .42 && (bar % 16) >= 8) for (const [at, note, length] of VERSE[chord.name]) if (at === step) add('lead', note, .3, length);
    return notes;
  }

  if (mood === 'boss') {
    if (step % 8 === 0 || step === 6 || step === 14) add('kick', 0, step % 8 === 0 ? .95 : .6, 1);
    if (step === 4 || step === 12) add('snare', 0, .66, 1);
    if (step === 2 || step === 10 || (last && step >= 12)) add('tom', 0, .5 + (last ? .1 : 0), 1);
    if (step % 2 === 0) add('hat', 0, step % 4 === 0 ? .5 : .3, 1);
    // A pressing low line: the home note, leaning up to its neighbour.
    if (step % 2 === 0) add('bass', chord.root + (step === 14 ? 12 : step === 10 ? chord.notes[1] - chord.root : 0), step % 4 === 0 ? .7 : .5, 2);
    if (step % 4 === 3 || step === 0) add('pluck', tones[[0, 2, 1, 2][step >> 2]] + 24, .36, 2);
    if ((bar % 8) >= 4) for (const [at, note, length] of VERSE[chord.name]) if (at === step) add('lead', note - 12, .34, length);
    return notes;
  }

  // Frenzy: four on the floor, running sixteenths and the hook on top.
  if (step % 4 === 0) add('kick', 0, 1, 1);
  if (step === 4 || step === 12) { add('clap', 0, .55, 1); add('snare', 0, .5, 1); }
  if (last && step >= 12) add('snare', 0, .3 + .1 * (step - 12), 1);
  if (step % 4 === 2) add('openHat', 0, .42, 2); else add('hat', 0, step % 2 ? .3 : .5, 1);
  if (step % 4) add('bass', chord.root + (step % 4 === 2 ? 12 : 0), .82, 1);
  add('pluck', tones[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]] + 24, step % 2 ? .22 : .32, 1);
  for (const [at, note, length] of HOOK[bar % HOOK.length]) if (at === step) { add('lead', note, .5, length); add('lead', note - 12, .24, length); }
  if (bar === 0 && step === 0) add('crash', 0, .5, STEPS);
  return notes;
}

/** Nearest note of the sounding chord at or above `note`, so chimes agree with the music. */
export function tuneToChord(note, chord) {
  const classes = new Set(chord.notes.map(value => value % 12));
  let at = Math.round(note);
  while (!classes.has(((at % 12) + 12) % 12)) at += 1;
  return at;
}
