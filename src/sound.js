// All audio is synthesized with Web Audio: no files to load, nothing licensed.
// Old Map: slow minor orchestral-style pad + soft game-show chimes.
// Northwoods: original upbeat arena tune, swish for good answers, horn buzzer for bad ones.

const NOTE = (semitonesFromA4) => 440 * 2 ** (semitonesFromA4 / 12);

let audioContext;
let master;
let musicTimer;
let currentTheme = 'old-map';
let enabled = false;

function context() {
  if (!audioContext) {
    audioContext = new AudioContext();
    master = audioContext.createGain();
    master.gain.value = 0.5;
    master.connect(audioContext.destination);
  }
  return audioContext;
}

// One shaped oscillator note through an optional low-pass filter.
function tone({ freq, start, length, type = 'sine', volume = 0.2, attack = 0.02, cutoff = 0, glideTo = 0 }) {
  const ctx = context();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  let output = osc;
  if (cutoff) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    osc.connect(filter);
    output = filter;
  }
  output.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

function noise({ start, length, volume = 0.3, from = 6000, to = 800, type = 'bandpass' }) {
  const ctx = context();
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(gain).connect(master);
  source.start(start);
}

// --- music loops -------------------------------------------------------------

// D minor → B♭ → G minor → A: four bars of slow pad with a high, sparse melody.
const OLD_MAP_CHORDS = [[-7, -4, 0], [-11, -7, -4], [-14, -11, -7], [-12, -8, -5]];
const OLD_MAP_MELODY = [5, null, 3, 0, 1, null, -2, null, -4, null, -2, 0, 1, null, null, null];

function scheduleOldMapBar(barStart, barIndex) {
  const beat = 1.25;
  const chord = OLD_MAP_CHORDS[barIndex % 4];
  for (const step of chord) {
    tone({ freq: NOTE(step - 12), start: barStart, length: beat * 4.2, type: 'triangle', volume: 0.05, attack: 1.2, cutoff: 900 });
  }
  tone({ freq: NOTE(chord[0] - 24), start: barStart, length: beat * 4, type: 'sine', volume: 0.07, attack: 0.6 });
  for (let i = 0; i < 4; i++) {
    const note = OLD_MAP_MELODY[(barIndex % 4) * 4 + i];
    if (note !== null) tone({ freq: NOTE(note + 12), start: barStart + i * beat, length: beat * 1.6, type: 'sine', volume: 0.035, attack: 0.25 });
  }
  return beat * 4;
}

// Original 4-bar arena groove: kick/snare, bass, punchy brass-like stabs.
const ARENA_BASS = [-21, -21, -14, -16];
const ARENA_STABS = [[3, 7, 10], [3, 7, 10], [5, 8, 12], [2, 7, 10]];
const ARENA_LEAD = [10, 12, 15, 12, 10, 7, 10, null, 12, 15, 17, 15, 19, 17, 15, 12];

function scheduleArenaBar(barStart, barIndex) {
  const beat = 60 / 128;
  const bar = barIndex % 4;
  for (let i = 0; i < 4; i++) {
    const t = barStart + i * beat;
    tone({ freq: 110, glideTo: 40, start: t, length: 0.25, volume: 0.35 }); // kick
    if (i % 2 === 1) noise({ start: t, length: 0.18, volume: 0.18, from: 3000, to: 1500 }); // snare
    noise({ start: t + beat / 2, length: 0.05, volume: 0.05, from: 9000, to: 7000, type: 'highpass' }); // hat
    tone({ freq: NOTE(ARENA_BASS[bar]), start: t, length: beat * 0.9, type: 'sawtooth', volume: 0.08, cutoff: 500 });
  }
  for (const offset of [0, 1.5, 3]) {
    for (const step of ARENA_STABS[bar]) {
      tone({ freq: NOTE(step - 12), start: barStart + offset * beat, length: beat * 0.6, type: 'sawtooth', volume: 0.035, cutoff: 2200, attack: 0.01 });
    }
  }
  for (let i = 0; i < 4; i++) {
    const note = ARENA_LEAD[bar * 4 + i];
    if (note !== null) tone({ freq: NOTE(note), start: barStart + i * beat, length: beat * 0.8, type: 'square', volume: 0.025, cutoff: 3000 });
  }
  return beat * 4;
}

function startMusic() {
  stopMusic();
  const ctx = context();
  const scheduleBar = currentTheme === 'northwoods' ? scheduleArenaBar : scheduleOldMapBar;
  let nextBarTime = ctx.currentTime + 0.1;
  let barIndex = 0;
  // Look-ahead scheduler: queue bars a little before they're due so timing stays tight.
  const queue = () => {
    while (nextBarTime < ctx.currentTime + 1.5) {
      nextBarTime += scheduleBar(nextBarTime, barIndex++);
    }
  };
  queue();
  musicTimer = setInterval(queue, 400);
}

function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
}

// --- public API ----------------------------------------------------------------

export function setSoundEnabled(value) {
  enabled = value;
  if (!enabled) {
    stopMusic();
    if (audioContext) master.gain.setTargetAtTime(0, audioContext.currentTime, 0.05);
    return;
  }
  context().resume();
  master.gain.setTargetAtTime(0.5, audioContext.currentTime, 0.05);
  startMusic();
}

export function setSoundTheme(theme) {
  currentTheme = theme;
  if (enabled) startMusic();
}

// good: true for a strong answer, false for a weak one.
export function playResult(good) {
  if (!enabled) return;
  const t = context().currentTime + 0.02;
  if (currentTheme === 'northwoods') {
    if (good) {
      noise({ start: t, length: 0.45, volume: 0.35, from: 7000, to: 900 });
      noise({ start: t + 0.08, length: 0.3, volume: 0.15, from: 4000, to: 600, type: 'lowpass' });
    } else {
      tone({ freq: 92, start: t, length: 0.9, type: 'square', volume: 0.18, attack: 0.01, cutoff: 1400 });
      tone({ freq: 97, start: t, length: 0.9, type: 'sawtooth', volume: 0.12, attack: 0.01, cutoff: 1400 });
    }
  } else if (good) {
    [0, 4, 7, 12].forEach((step, i) =>
      tone({ freq: NOTE(step + 3), start: t + i * 0.11, length: 0.9, type: 'sine', volume: 0.16, attack: 0.01 }));
  } else {
    tone({ freq: NOTE(-14), start: t, length: 0.45, type: 'triangle', volume: 0.2, cutoff: 1200 });
    tone({ freq: NOTE(-19), start: t + 0.35, length: 0.8, type: 'triangle', volume: 0.2, cutoff: 1000 });
  }
}

// Countdown tick for the last seconds; the final call (secondsLeft 0) sounds the horn.
export function playTick(secondsLeft) {
  if (!enabled) return;
  const t = context().currentTime + 0.01;
  if (secondsLeft === 0) {
    tone({ freq: 92, start: t, length: 1.1, type: 'square', volume: 0.2, attack: 0.01, cutoff: 1400 });
    return;
  }
  const northwoods = currentTheme === 'northwoods';
  tone({ freq: northwoods ? 1320 : 880, start: t, length: 0.12, type: northwoods ? 'square' : 'sine', volume: 0.08, attack: 0.005 });
}
