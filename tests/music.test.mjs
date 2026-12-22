import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, STEPS, chordAt, midiHz, stepNotes, tuneToChord } from '../src/music.mjs';
import { SOUND_NAMES, soundSamples } from '../src/sound-bank.mjs';

const A_MINOR = new Set([9, 11, 0, 2, 4, 5, 7]);
const every = visit => { for (const mood of MOODS) for (const energy of [0, .5, 1]) for (let bar = 0; bar < 32; bar += 1) for (let step = 0; step < STEPS; step += 1) visit(stepNotes({ mood, energy, bar, step, chapter: bar % 5 }), { mood, energy, bar, step }); };

test('every note of the score is in A minor, at a sane level, on an instrument that exists', () => {
  every((notes, at) => { for (const [name, note, level, length] of notes) {
    assert.ok(SOUND_NAMES.includes(name), name);
    if (note) assert.ok(A_MINOR.has(note % 12), `${name} ${note} at ${JSON.stringify(at)}`);
    assert.ok(level > 0 && level <= 1 && length > 0);
    if (name === 'bass') assert.ok(note >= 38 && note <= 64, `bass ${note}`);
  } });
});

test('held melody notes agree with the chord under them', () => {
  every((notes, { mood, bar }) => { for (const [name, note, , length] of notes) {
    if (name !== 'lead' || length < 4) continue;
    const chord = chordAt(mood, bar).notes.map(value => value % 12);
    // A second against a chord note is colour; a semitone is a wrong note.
    for (const tone of chord) { const gap = Math.abs(note % 12 - tone), step = Math.min(gap, 12 - gap); assert.notEqual(step, 1, `${mood} bar ${bar}: ${note} on ${chord}`); }
  } });
});

test('a fuller fight and a Frenzy both add notes', () => {
  const count = options => { let total = 0; for (let bar = 0; bar < 8; bar += 1) for (let step = 0; step < STEPS; step += 1) total += stepNotes({ ...options, bar, step }).length; return total; };
  assert.ok(count({ mood: 'wave', energy: 1 }) > count({ mood: 'wave', energy: .1 }) * 1.3);
  assert.ok(count({ mood: 'frenzy' }) > count({ mood: 'wave', energy: 1 }) * 1.3);
  assert.ok(count({ mood: 'calm' }) < count({ mood: 'wave', energy: .1 }));
});

test('chimes land on the chord that is sounding', () => {
  for (const mood of MOODS) for (let bar = 0; bar < 32; bar += 1) { const chord = chordAt(mood, bar); for (let note = 40; note < 90; note += 1) { const tuned = tuneToChord(note, chord); assert.ok(tuned >= note && tuned - note < 6 && chord.notes.some(value => value % 12 === tuned % 12)); } }
  assert.equal(Math.round(midiHz(69)), 440);
});

test('every sound is finite, leaves headroom, and starts and ends in silence', () => {
  for (const name of SOUND_NAMES) {
    const samples = soundSamples(name); let peak = 0, sum = 0;
    for (const value of samples) { assert.ok(Number.isFinite(value), name); peak = Math.max(peak, Math.abs(value)); sum += value; }
    assert.ok(peak > .5 && peak <= .901, `${name} peak ${peak}`);
    assert.ok(Math.abs(sum / samples.length) < .02, `${name} offset`);
    if (name !== 'sea') assert.ok(Math.abs(samples[0]) < 1e-3 && Math.abs(samples.at(-1)) < 1e-3, `${name} would click`);
    else assert.ok(Math.abs(samples[0] - samples.at(-1)) < .03, 'the sea loop has no seam');
  }
});
