// All the sound. Effects and the beat are synthesized into buffers once at start, then only played back,
// so nothing is computed at the moment of a click. The PA announcer is assets/voice.bin (tools/voice.py).
// The beat is scheduled one bar ahead by loop(), which the page calls every frame.
import { VOICE, VOICE_RATE } from './voice_index.js';

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const MUTED = params.get('mute') === '1';
let ctx = null; let master; let fx; let music; let pa; let duck;
const buf = {}; const voice = {};
export const settings = { sfx: 0.8, music: 0.6, voice: 0.9 };

// ---------- building blocks (plain sample loops) ----------
const TAU = Math.PI * 2;
function render(seconds, fn) {
  const sr = ctx.sampleRate; const n = Math.floor(seconds * sr);
  const b = ctx.createBuffer(1, n, sr); const d = b.getChannelData(0);
  fn(d, sr, n);
  const fade = Math.min(n, Math.floor(sr * 0.008));
  for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
  return b;
}
const add = {
  // a pitch-dropping thump
  drop(d, sr, { f0, f1, t = 0, len, gain = 1, bend = 18 }) {
    let ph = 0; const s = Math.floor(t * sr); const n = Math.min(d.length - s, Math.floor(len * sr));
    for (let i = 0; i < n; i++) { const x = i / sr; ph += TAU * (f1 + (f0 - f1) * Math.exp(-x * bend)) / sr; d[s + i] += Math.sin(ph) * gain * Math.exp((-x * 5) / len) * Math.min(1, i / 40); }
  },
  // filtered noise with an exponential tail
  noise(d, sr, { t = 0, len, gain = 1, lp = 4000, hp = 0, decay = 5, attack = 0.001 }) {
    const s = Math.floor(t * sr); const n = Math.min(d.length - s, Math.floor(len * sr));
    const a = 1 - Math.exp((-TAU * lp) / sr); const b = hp ? 1 - Math.exp((-TAU * hp) / sr) : 0; let y = 0; let z = 0;
    for (let i = 0; i < n; i++) { const x = i / sr; y += a * (Math.random() * 2 - 1 - y); z += b * (y - z); d[s + i] += (y - z) * gain * Math.min(1, x / attack) * Math.exp((-x * decay) / len); }
  },
  // rubble: a scatter of short dull clicks
  rubble(d, sr, { t = 0, len, count, gain = 1, lp = 1800 }) {
    for (let k = 0; k < count; k++) { const u = Math.random() ** 1.6; add.noise(d, sr, { t: t + u * len, len: 0.02 + Math.random() * 0.05, gain: gain * (1 - u * 0.75) * (0.4 + Math.random()), lp: lp * (0.5 + Math.random()), decay: 6 }); }
  },
  // struck metal: inharmonic partials
  metal(d, sr, { t = 0, f, len, gain = 1, parts = [1, 2.76, 5.4, 8.93, 1.52] }) {
    const s = Math.floor(t * sr); const n = Math.min(d.length - s, Math.floor(len * sr));
    parts.forEach((p, k) => { const g = gain / (1 + k * 0.9); for (let i = 0; i < n; i++) { const x = i / sr; d[s + i] += Math.sin(TAU * f * p * x) * g * Math.exp((-x * (5 + k * 3)) / len); } });
  },
  // a rough horn: detuned saws
  horn(d, sr, { t = 0, f, len, gain = 1, lp = 1400 }) {
    const s = Math.floor(t * sr); const n = Math.min(d.length - s, Math.floor(len * sr)); const a = 1 - Math.exp((-TAU * lp) / sr); let y = 0;
    for (let i = 0; i < n; i++) { const x = i / sr; let v = 0; for (const k of [0.993, 1, 1.008, 0.5]) v += ((f * k * x) % 1) * 2 - 1; y += a * (v / 3 - y); d[s + i] += Math.tanh(y * 2.4) * gain * Math.min(1, x / 0.012) * Math.min(1, (len - x) / 0.12); }
  },
};
const drive = (d, k) => { for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) / Math.tanh(k); };

function build() {
  const R = (name, sec, fn) => { buf[name] = render(sec, fn); };
  R('clack', 0.12, (d, sr) => { add.noise(d, sr, { len: 0.03, gain: 0.9, lp: 5000, hp: 700 }); add.metal(d, sr, { f: 410, len: 0.1, gain: 0.25, parts: [1, 1.7] }); });
  R('stamp', 0.2, (d, sr) => { add.drop(d, sr, { f0: 210, f1: 62, len: 0.17, gain: 1 }); add.noise(d, sr, { len: 0.045, gain: 1, lp: 3200 }); });
  R('quick', 0.24, (d, sr) => { add.drop(d, sr, { f0: 250, f1: 66, len: 0.17, gain: 1 }); add.noise(d, sr, { len: 0.04, gain: 1, lp: 4800 }); add.metal(d, sr, { f: 1180, len: 0.2, gain: 0.16, parts: [1, 1.5] }); });
  R('line', 0.55, (d, sr) => { add.drop(d, sr, { f0: 190, f1: 50, len: 0.3, gain: 0.9 }); add.metal(d, sr, { f: 392, len: 0.5, gain: 0.4 }); add.metal(d, sr, { t: 0.07, f: 587, len: 0.45, gain: 0.35 }); });
  R('wrong', 0.32, (d, sr, n) => { for (let i = 0; i < n; i++) { const x = i / sr; d[i] = (((78 * x) % 1) > 0.5 ? 0.5 : -0.5) * Math.exp(-x * 5) + (((83 * x) % 1) > 0.5 ? 0.35 : -0.35) * Math.exp(-x * 5); } });
  R('miss', 0.16, (d, sr) => add.drop(d, sr, { f0: 170, f1: 90, len: 0.15, gain: 0.7, bend: 10 }));
  R('slab', 0.8, (d, sr) => { add.drop(d, sr, { f0: 120, f1: 34, len: 0.6, gain: 1.3 }); add.noise(d, sr, { len: 0.28, gain: 1.6, lp: 700 }); add.rubble(d, sr, { t: 0.05, len: 0.5, count: 16, gain: 0.7 }); drive(d, 1.6); });
  R('smash', 0.6, (d, sr) => { add.noise(d, sr, { len: 0.16, gain: 1.3, lp: 3200 }); add.drop(d, sr, { f0: 150, f1: 48, len: 0.2, gain: 0.8 }); add.rubble(d, sr, { t: 0.02, len: 0.45, count: 22, gain: 0.9, lp: 2600 }); });
  R('swing', 0.8, (d, sr) => { add.metal(d, sr, { f: 262, len: 0.6, gain: 0.7 }); add.noise(d, sr, { len: 0.2, gain: 1.4, lp: 3600 }); add.drop(d, sr, { f0: 200, f1: 44, len: 0.3, gain: 1 }); add.rubble(d, sr, { t: 0.03, len: 0.6, count: 26, gain: 0.8, lp: 2600 }); });
  R('ready', 0.5, (d, sr) => { add.metal(d, sr, { f: 740, len: 0.4, gain: 0.35 }); add.metal(d, sr, { t: 0.08, f: 988, len: 0.4, gain: 0.35 }); });
  const chord = [[110, 1.0], [165, 0.8], [220, 0.6], [277.2, 0.6]];
  for (let k = 1; k <= 4; k++) {
    R(`bingo${k}`, 0.9 + k * 0.28, (d, sr) => {
      add.drop(d, sr, { f0: 170, f1: 30, len: 0.6 + k * 0.1, gain: 1.5 }); add.noise(d, sr, { len: 0.3, gain: 1.3, lp: 1800 });
      add.metal(d, sr, { f: 196, len: 0.8, gain: 0.4 });
      for (const [f, g] of chord.slice(0, 1 + k)) add.horn(d, sr, { t: 0.02, f, len: 0.55 + k * 0.28, gain: 0.34 * g });
      add.rubble(d, sr, { t: 0.1, len: 0.7, count: 10 * k, gain: 0.6 }); drive(d, 1.5);
    });
  }
  R('pour', 0.45, (d, sr) => add.noise(d, sr, { len: 0.42, gain: 1.4, lp: 900, attack: 0.12, decay: 4 }));
  R('hit', 0.3, (d, sr) => { add.drop(d, sr, { f0: 100, f1: 45, len: 0.22, gain: 0.8 }); add.noise(d, sr, { len: 0.12, gain: 0.8, lp: 900 }); });
  R('ko', 1.3, (d, sr) => { add.drop(d, sr, { f0: 95, f1: 26, len: 1.0, gain: 1.4 }); add.noise(d, sr, { len: 0.5, gain: 1.4, lp: 600 }); add.rubble(d, sr, { t: 0.08, len: 0.95, count: 44, gain: 0.9 }); add.metal(d, sr, { f: 98, len: 1.1, gain: 0.4 }); drive(d, 1.7); });
  R('rumble', 2.2, (d, sr) => { add.noise(d, sr, { len: 2.1, gain: 3.2, lp: 130, attack: 0.35, decay: 3 }); add.rubble(d, sr, { t: 0.2, len: 1.7, count: 36, gain: 0.5 }); });
  R('alarm', 0.5, (d, sr) => { add.horn(d, sr, { f: 233, len: 0.2, gain: 0.32 }); add.horn(d, sr, { t: 0.24, f: 175, len: 0.24, gain: 0.32 }); });
  R('defuse', 0.35, (d, sr) => { add.metal(d, sr, { f: 1500, len: 0.1, gain: 0.4 }); add.noise(d, sr, { t: 0.04, len: 0.28, gain: 0.7, lp: 7000, hp: 1800 }); });
  R('click', 0.06, (d, sr) => { add.noise(d, sr, { len: 0.02, gain: 0.9, lp: 3500 }); add.drop(d, sr, { f0: 260, f1: 120, len: 0.05, gain: 0.6 }); });
  R('heart', 0.5, (d, sr) => { add.drop(d, sr, { f0: 70, f1: 38, len: 0.18, gain: 1.4 }); add.drop(d, sr, { t: 0.2, f0: 64, f1: 34, len: 0.2, gain: 1.1 }); });
  R('step', 0.12, (d, sr) => { add.drop(d, sr, { f0: 130, f1: 58, len: 0.09, gain: 0.8 }); add.noise(d, sr, { len: 0.04, gain: 0.8, lp: 1500 }); add.noise(d, sr, { t: 0.03, len: 0.07, gain: 0.3, lp: 3800, hp: 900 }); });
  R('leap', 0.34, (d, sr) => { add.noise(d, sr, { len: 0.3, gain: 0.7, lp: 2200, hp: 400, attack: 0.1, decay: 4 }); });
  R('shove', 0.34, (d, sr) => { add.drop(d, sr, { f0: 170, f1: 48, len: 0.2, gain: 1.3 }); add.noise(d, sr, { len: 0.07, gain: 1.4, lp: 1600 }); add.horn(d, sr, { t: 0.02, f: 118, len: 0.13, gain: 0.3, lp: 700 }); drive(d, 1.4); });
  // somebody going down: a shout sliding away, then a thud far below
  R('fall', 1.5, (d, sr, n) => { let ph = 0; let y = 0; let z = 0; for (let i = 0; i < n * 0.6; i++) { const x = i / sr; const f = 330 * Math.exp(-x * 1.1) + 14 * Math.sin(TAU * 7 * x); ph += f / sr; const v = (ph % 1) * 2 - 1; y += 0.16 * (v - y); z += 0.03 * (y - z); d[i] += (y - z) * 1.1 * Math.min(1, x / 0.02) * Math.exp(-x * 3.4); } add.drop(d, sr, { t: 0.95, f0: 80, f1: 30, len: 0.5, gain: 0.8 }); add.noise(d, sr, { t: 0.95, len: 0.35, gain: 0.9, lp: 320 }); });
  R('crack', 0.6, (d, sr) => { add.noise(d, sr, { len: 0.05, gain: 1.6, lp: 6000, hp: 500 }); add.rubble(d, sr, { len: 0.5, count: 22, gain: 0.9, lp: 3000 }); add.drop(d, sr, { t: 0.02, f0: 110, f1: 32, len: 0.45, gain: 1.1 }); drive(d, 1.5); });
  // the beat
  R('kick', 0.3, (d, sr) => { add.drop(d, sr, { f0: 150, f1: 40, len: 0.28, gain: 1.2, bend: 30 }); add.noise(d, sr, { len: 0.012, gain: 0.5, lp: 3000 }); drive(d, 1.8); });
  R('snare', 0.24, (d, sr) => { add.noise(d, sr, { len: 0.2, gain: 1, lp: 4200, hp: 300 }); add.drop(d, sr, { f0: 220, f1: 130, len: 0.1, gain: 0.5 }); drive(d, 1.5); });
  R('hat', 0.05, (d, sr) => add.noise(d, sr, { len: 0.045, gain: 0.8, lp: 9000, hp: 4000 }));
  R('pipe', 0.7, (d, sr) => add.metal(d, sr, { f: 147, len: 0.65, gain: 0.5, parts: [1, 2.32, 4.1, 6.7] }));
  for (const [k, f] of [['bassA', 55], ['bassB', 65.4], ['bassC', 49]]) R(k, 0.24, (d, sr) => { add.horn(d, sr, { f, len: 0.22, gain: 0.6, lp: 420 }); });
  R('hum', 4, (d, sr, n) => { let y = 0; for (let i = 0; i < n; i++) { const x = i / sr; y += 0.02 * (Math.random() * 2 - 1 - y); d[i] = Math.sin(TAU * 50 * x) * 0.16 + Math.sin(TAU * 100 * x) * 0.07 + Math.sin(TAU * 36.75 * x) * 0.14 + y * 0.9; } });
}

function play(name, { gain = 1, rate = 1, at = 0, bus = fx, pan = 0 } = {}) {
  if (!ctx || !buf[name]) return;
  const s = ctx.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(g);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus);
  s.start(at);
}

// ---------- the announcer ----------
let talkUntil = 0; let talkPri = 0; let talking = null;
// pri 0 = ball calls, 1 = comments, 2 = rounds and results. A clip never cuts one that matters more.
function say(key, pri = 0, rate = 1) {
  if (!ctx || !voice[key]) return;
  const now = ctx.currentTime;
  if (now < talkUntil && pri < talkPri) return;
  if (talking) { const t = talking; t.g.gain.setTargetAtTime(0, now, 0.012); try { t.s.stop(now + 0.08); } catch { /* already over */ } }
  const s = ctx.createBufferSource(); s.buffer = voice[key]; s.playbackRate.value = rate;
  const g = ctx.createGain(); s.connect(g); g.connect(pa); s.start();
  talking = { s, g }; talkPri = pri;
  // a call only holds the mic while the number is spoken; the echo may be cut
  talkUntil = now + (voice[key].duration / rate) * (pri === 2 ? 0.8 : 0.62);
  duck.gain.cancelScheduledValues(now); duck.gain.setTargetAtTime(pri ? 0.45 : 0.7, now, 0.02); duck.gain.setTargetAtTime(1, talkUntil, 0.12);
}

async function loadVoice() {
  try {
    const bytes = new Uint8Array(await (await fetch('assets/voice.bin')).arrayBuffer());
    const table = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const y = i / 127.5 - 1; table[i] = Math.sign(y) * ((256 ** Math.abs(y) - 1) / 255); }
    for (const [k, [at, n]] of Object.entries(VOICE)) {
      const b = ctx.createBuffer(1, n, VOICE_RATE); const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = table[bytes[at + i]];
      voice[k] = b;
    }
  } catch { /* no announcer: the balls still show the number */ }
}

// The numbers of a turn, one after the other. A new turn replaces what is left of the last one.
let calls = [];
const call = (keys) => { calls = keys.slice(); };
function pump() { if (calls.length && ctx && ctx.currentTime >= talkUntil) say(calls.shift(), 0, 1.12); }

// ---------- the beat: 8 steps per bar ----------
const BARS = [
  { kick: 'x.......', snare: '........', hat: '..x...x.', pipe: '....x...', bass: 'A.......' },
  { kick: 'x..x....', snare: '....x...', hat: 'x.x.x.x.', pipe: '......x.', bass: 'A..A....' },
  { kick: 'x..x..x.', snare: '....x...', hat: 'x.xxx.xx', pipe: '..x.....', bass: 'A.AA..C.' },
  { kick: 'x.x.x.x.', snare: '..x...x.', hat: 'xxxxxxxx', pipe: 'x...x...', bass: 'AAA.BB.C' },
  { kick: 'x.x.x.xx', snare: '..x..xx.', hat: 'xxxxxxxx', pipe: 'x.x.x.x.', bass: 'AABBAACC' },
];
let nextBar = 0; let bar = 0;
function beat(intensity, every) {
  if (!ctx || settings.music <= 0) return;
  const now = ctx.currentTime;
  if (nextBar < now || nextBar > now + 0.12) nextBar = now + 0.01;
  const p = BARS[Math.min(BARS.length - 1, intensity)]; const step = every / 8;
  for (let i = 0; i < 8; i++) {
    const at = nextBar + i * step;
    if (p.kick[i] === 'x') play('kick', { at, bus: music, gain: 0.85 });
    if (p.snare[i] === 'x') play('snare', { at, bus: music, gain: 0.45 });
    if (p.hat[i] === 'x') play('hat', { at, bus: music, gain: i % 2 ? 0.14 : 0.24 });
    if (p.pipe[i] === 'x') play('pipe', { at, bus: music, gain: 0.32, rate: [1, 0.89, 1.19, 0.75][bar % 4] });
    if (p.bass[i] !== '.') play(`bass${p.bass[i]}`, { at, bus: music, gain: 0.55, rate: [1, 1, 1.19, 0.89][(bar >> 2) % 4] });
  }
  bar += 1;
  nextBar += every;
}

const loop = (intensity, every) => { pump(); if (ctx && ctx.state === 'running' && ctx.currentTime >= nextBar - 0.08) beat(intensity, every); };

function levels() {
  if (!ctx) return;
  fx.gain.value = settings.sfx; music.gain.value = settings.music * 0.75; pa.gain.value = settings.voice * 1.05;
}

export const audio = {
  settings,
  play, say, call, loop,
  get ready() { return !!ctx; },
  // Call from the first click: browsers only allow sound after one.
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    if (MUTED) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain(); master.gain.value = 0.8;
      const clip = ctx.createWaveShaper(); const curve = new Float32Array(2049);
      for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; const a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); }
      clip.curve = curve; master.connect(clip); clip.connect(ctx.destination);
      fx = ctx.createGain(); music = ctx.createGain(); pa = ctx.createGain(); duck = ctx.createGain();
      fx.connect(master); music.connect(duck); duck.connect(master); pa.connect(master);
      levels(); build(); loadVoice();
      const hum = ctx.createBufferSource(); hum.buffer = buf.hum; hum.loop = true; const g = ctx.createGain(); g.gain.value = 0.28; hum.connect(g); g.connect(music); hum.start();
    } catch { ctx = null; }
  },
  set(next) { Object.assign(settings, next); levels(); },
  pause(on) { if (ctx) { if (on) ctx.suspend(); else ctx.resume(); } },
};
