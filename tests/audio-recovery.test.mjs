import test from 'node:test';
import assert from 'node:assert/strict';

const KEYS = ['navigator', 'AudioContext', 'localStorage'];
const parameter = (value = 0) => ({ value, setValueAtTime() {}, setTargetAtTime(next) { this.value = next; }, cancelScheduledValues() {} });

async function withAudio(name, stored, run) {
  const saved = Object.fromEntries(KEYS.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const world = { starts: 0, sources: [], disconnected: 0, contexts: [], stored: new Map(Object.entries(stored)) };
  const node = () => ({ gain: parameter(1), frequency: parameter(), Q: parameter(), pan: parameter(), delayTime: parameter(), playbackRate: parameter(1),
    threshold: parameter(), knee: parameter(), ratio: parameter(), attack: parameter(), release: parameter(),
    connect(target) { return target; }, disconnect() { world.disconnected += 1; },
    start() { world.starts += 1; world.sources.push(this); }, stop() {} });
  class AudioContext {
    state = 'suspended'; currentTime = 0; sampleRate = 44100; destination = node(); resumes = 0;
    constructor() { world.contexts.push(this); }
    resume() { this.resumes += 1; this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createBuffer(channels, length, rate) { const data = new Float32Array(length); return { sampleRate: rate, duration: length / rate, getChannelData: () => data }; }
  }
  for (const kind of ['Gain', 'BufferSource', 'BiquadFilter', 'Delay', 'StereoPanner', 'DynamicsCompressor', 'WaveShaper']) AudioContext.prototype[`create${kind}`] = node;
  Object.defineProperty(globalThis, 'navigator', { value: { webdriver: true }, configurable: true });
  Object.defineProperty(globalThis, 'AudioContext', { value: AudioContext, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: key => world.stored.get(key) ?? null, setItem: (key, value) => world.stored.set(key, value) }, configurable: true });
  try { await run(await import(`../src/audio.mjs?${name}`), world); }
  finally { for (const [key, descriptor] of Object.entries(saved)) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } }
}

test('nothing sounds or is built before a gesture, and the first one starts it, under browser automation too', () =>
  withAudio('gesture', {}, (audio, world) => {
    audio.shot(); audio.setScene({ mood: 'wave' }); audio.kill(9);
    assert.equal(world.contexts.length, 0);
    audio.unlock();
    assert.equal(world.contexts[0].resumes, 1);
    assert.ok(world.starts >= 1, 'the sea starts');
    audio.setScene({ mood: 'wave' });
    assert.ok(audio.diagnostics().music.running && world.starts > 3, 'music starts');
  }));

test('bursts stay bounded, and finished sounds let go of their nodes', () =>
  withAudio('bursts', {}, (audio, world) => {
    audio.unlock(); audio.setMusicMuted(true);
    const before = world.starts;
    for (let i = 0; i < 500; i += 1) audio.kill();
    assert.equal(world.starts - before, 1, 'simultaneous deaths make one cluster sound');
    for (let i = 0; i < 500; i += 1) audio.purchase();
    const { activeVoices, maxVoices, droppedVoices } = audio.diagnostics();
    assert.equal(activeVoices, maxVoices); assert.ok(droppedVoices > 0);
    for (const source of world.sources) source.onended?.();
    assert.equal(audio.diagnostics().activeVoices, 0);
    assert.ok(world.disconnected >= maxVoices * 2);
  }));

test('constant small sounds leave room for the ones that matter', () =>
  withAudio('priority', {}, (audio, world) => {
    audio.unlock(); audio.setMusicMuted(true);
    for (let i = 0; i < 400; i += 1) { world.contexts[0].currentTime += .07; audio.shot(); audio.hit(); audio.bossHit(); }
    const { activeVoices, maxVoices } = audio.diagnostics();
    assert.ok(activeVoices < maxVoices - 6);
    const before = world.starts; audio.damage(); audio.bossPhase(); assert.equal(world.starts - before, 2);
  }));

test('music and effects have separate switches that are remembered', () =>
  withAudio('switches', {}, (audio, world) => {
    audio.unlock(); audio.setMusicMuted(true);
    assert.equal(world.stored.get('blastline.music-muted.v1'), '1');
    let before = world.starts; world.contexts[0].currentTime += 1; audio.setScene({ mood: 'wave' });
    assert.equal(world.starts, before, 'no music notes'); audio.gateGood(); assert.ok(world.starts > before, 'effects still play');
    audio.setMusicMuted(false); audio.setEffectsMuted(true);
    before = world.starts; audio.explosion(); audio.purchase(); audio.shot(); assert.equal(world.starts, before, 'mute prevents creation as well as output');
    audio.setScene({ mood: 'wave' }); assert.ok(world.starts > before, 'music still plays');
    audio.setMuted(true); assert.equal(audio.isMuted(), true);
    audio.setMuted(false); assert.deepEqual([audio.isMusicMuted(), audio.isEffectsMuted()], [false, true], 'the speaker button gives back what was on');
  }));

test('a player who muted the old version stays muted for both', () =>
  withAudio('legacy', { 'blastline.muted.v1': '1' }, audio => { assert.equal(audio.isMusicMuted(), true); assert.equal(audio.isEffectsMuted(), true); }));

test('a page that was away rejoins the beat instead of rushing through the bars it missed', () =>
  withAudio('away', {}, (audio, world) => {
    audio.unlock(); audio.setScene({ mood: 'wave' });
    audio.sleep(); assert.equal(world.contexts[0].state, 'suspended'); audio.wake();
    world.contexts[0].currentTime = 60; const before = world.starts; audio.setScene({ mood: 'wave' });
    assert.ok(world.starts - before < 20);
    const phase = audio.beatPhase(); assert.ok(phase >= 0 && phase < 1);
  }));
