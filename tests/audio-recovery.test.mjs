import test from 'node:test';
import assert from 'node:assert/strict';

test('native deploy audio unlock works under browser automation and mute remains functional', async () => {
  const descriptors = Object.fromEntries(['navigator','AudioContext','localStorage'].map(key => [key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const stored = new Map();
  let starts = 0;
  const startedSources = [];
  let disconnected = 0;
  const parameter = () => ({ value:0, setValueAtTime(){}, exponentialRampToValueAtTime(){} });
  const node = () => ({ gain:parameter(),frequency:parameter(),connect(target){return target;},start(){starts+=1;startedSources.push(this);},stop(){},disconnect(){disconnected+=1;} });
  class AudioContext {
    state='running'; currentTime=0; sampleRate=8000; destination=node();
    createGain(){return node();} createBufferSource(){return node();}
    createBiquadFilter(){return node();} createOscillator(){return node();}
    createBuffer(channels,length){return { sampleRate:this.sampleRate,getChannelData(){return new Float32Array(length);} };}
  }
  Object.defineProperty(globalThis,'navigator',{value:{webdriver:true},configurable:true});
  Object.defineProperty(globalThis,'AudioContext',{value:AudioContext,configurable:true});
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)},configurable:true});
  try {
    const audio=await import('../src/audio.mjs?audio-recovery');
    assert.equal(audio.isSupported(),true);
    assert.doesNotThrow(()=>audio.unlock());
    assert.equal(starts,2,'ambient source and modulation start normally under webdriver');
    audio.setMuted(true); assert.equal(audio.isMuted(),true);
    assert.equal(stored.get('blastline.muted.v1'),'1');
    audio.setMuted(false); audio.purchase();
    assert.ok(starts>2,'sound effects remain active');
    const beforeKills = starts;
    for (let i=0;i<500;i++) audio.kill();
    assert.equal(starts-beforeKills,1,'simultaneous deaths produce a bounded cluster cue');
    for (let i=0;i<500;i++) audio.purchase();
    assert.equal(audio.diagnostics().activeVoices,32,'dense event bursts cannot grow the audio graph without limit');
    assert.ok(audio.diagnostics().droppedVoices>0);
    audio.setMuted(true);
    const beforeMuted = starts; audio.explosion(); audio.purchase(); audio.shot();
    assert.equal(starts,beforeMuted,'mute prevents creation as well as output');
    for (const source of startedSources) source.onended?.();
    assert.equal(audio.diagnostics().activeVoices,0,'ended sources release all bounded voices');
    assert.ok(disconnected>=64,'completed graph nodes are disconnected');
  } finally {
    for(const [key,descriptor] of Object.entries(descriptors)) {
      if(descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
    }
  }
});

test('ordinary impacts read the audio clock once per synchronous batch and keep the real-time cooldown', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let now = 0, clockReads = 0, starts = 0;
  const parameter = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({
    gain: parameter(), frequency: parameter(), connect(target) { return target; },
    start() { starts += 1; }, stop() {}, disconnect() {},
  });
  class AudioContext {
    state = 'running'; sampleRate = 8000; destination = node();
    get currentTime() { clockReads += 1; return now; }
    createGain() { return node(); } createBufferSource() { return node(); }
    createBiquadFilter() { return node(); } createOscillator() { return node(); }
    createBuffer(channels, length) {
      return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(length) };
    }
  }
  Object.defineProperty(globalThis, 'AudioContext', { value: AudioContext, configurable: true });
  try {
    const audio = await import('../src/audio.mjs?ordinary-hit-batch');
    audio.unlock();
    const ambientStarts = starts;
    audio.hit();
    assert.equal(starts, ambientStarts + 1, 'the first eligible hit starts immediately');
    const firstReads = clockReads;
    now = .04;
    for (let i = 0; i < 4096; i += 1) audio.hit();
    assert.equal(clockReads, firstReads, 'no native clock reads for the rest of the batch');
    assert.equal(starts, ambientStarts + 1);
    await Promise.resolve();
    audio.hit();
    assert.equal(starts, ambientStarts + 2, 'the next eligible batch plays normally');
    await Promise.resolve();
    now = .06;
    audio.hit();
    assert.equal(starts, ambientStarts + 2, 'separate batches still obey 35 ms real-time throttle');
    await Promise.resolve();
    now = .1;
    audio.setMuted(true);
    const beforeMuted = clockReads;
    audio.hit();
    assert.equal(clockReads, beforeMuted);
    assert.equal(starts, ambientStarts + 2);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'AudioContext', descriptor);
    else delete globalThis.AudioContext;
  }
});
