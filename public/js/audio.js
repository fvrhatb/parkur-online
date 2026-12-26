// Dosyasız ses efektleri: hepsi Web Audio ile üretilir.
import { prefs, setPref, onPref } from './prefs.js';

let ctx = null, master = null, noiseBuf = null, low = 1;
const level = () => (prefs.muted ? 0 : prefs.sfx * 0.45 * low);
onPref(() => { if (master) master.gain.value = level(); });

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = level();
    // Çok ses üst üste binince patlamasın
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15;
    master.connect(lim).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
/** Sesli sohbette biri konuşurken oyun sesini kısar; 1 normaldir. */
export function setDuck(v) { if (v === low) return; low = v; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.08); onDuck.fn?.(); }
export const duck = () => low, onDuck = { fn: null };
export const audioCtx = () => ctx;
export const sfxOut = () => master;
export const isMuted = () => prefs.muted;
export const setMuted = (v) => setPref('muted', v);

function tone(f0, f1, dur, { type = 'sine', vol = 0.5, at = 0 } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(freq, dur, vol = 0.5, at = 0) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t); s.stop(t + dur);
}

const SOUNDS = {
  jump: () => tone(300, 620, 0.16, { vol: 0.35 }),
  land: () => noise(500, 0.1, 0.35),
  pad: () => { tone(180, 900, 0.35, { type: 'triangle', vol: 0.6 }); tone(360, 1500, 0.3, { vol: 0.25, at: 0.04 }); },
  hit: () => { noise(1400, 0.18, 0.9); tone(220, 70, 0.28, { type: 'square', vol: 0.25 }); },
  push: () => noise(900, 0.13, 0.5),
  door: () => { noise(2200, 0.3, 0.8); tone(140, 60, 0.25, { type: 'triangle', vol: 0.6 }); },
  fake: () => { tone(150, 95, 0.14, { type: 'square', vol: 0.3 }); noise(400, 0.1, 0.6); },
  fall: () => tone(700, 120, 0.55, { vol: 0.35 }),
  checkpoint: () => { tone(660, 660, 0.12, { type: 'triangle' }); tone(990, 990, 0.22, { type: 'triangle', at: 0.1 }); },
  tick: () => tone(440, 440, 0.14, { type: 'triangle', vol: 0.6 }),
  go: () => tone(880, 880, 0.45, { type: 'triangle', vol: 0.7 }),
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? 0.6 : 0.16, { type: 'triangle', vol: 0.55, at: i * 0.12 })),
  out: () => { tone(392, 330, 0.2, { type: 'triangle' }); tone(262, 165, 0.45, { type: 'triangle', at: 0.18 }); },
  boom: () => { noise(700, 0.4, 0.5); tone(120, 45, 0.35, { type: 'triangle', vol: 0.35 }); noise(5000, 0.25, 0.12, 0.08); },
  zap: () => { noise(6000, 0.12, 0.3); tone(1500, 120, 0.22, { type: 'sawtooth', vol: 0.16 }); noise(500, 0.35, 0.4, 0.05); },
  enter: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 4 ? 0.8 : 0.14, { type: 'triangle', vol: 0.45, at: i * 0.09 })),
  dive: () => { noise(1500, 0.22, 0.45); tone(420, 180, 0.2, { vol: 0.25 }); },
  grab: () => { tone(190, 260, 0.09, { type: 'square', vol: 0.2 }); noise(700, 0.08, 0.5); },
  say: () => { tone(620, 760, 0.07, { type: 'triangle', vol: 0.35 }); tone(760, 640, 0.08, { type: 'triangle', vol: 0.3, at: 0.08 }); },
  slam: () => { noise(260, 0.5, 1); tone(95, 32, 0.55, { type: 'triangle', vol: 0.7 }); noise(3000, 0.12, 0.3); },
  growl: () => { tone(70, 120, 0.8, { type: 'sawtooth', vol: 0.16 }); tone(74, 128, 0.8, { type: 'square', vol: 0.08 }); noise(300, 0.8, 0.35); },
  roar: () => { noise(900, 2.4, 0.55); noise(260, 2.5, 0.7); tone(130, 52, 1.1, { type: 'sawtooth', vol: 0.22 }); },
  warp: () => { tone(160, 1100, 0.7, { vol: 0.25 }); tone(240, 1650, 0.7, { type: 'triangle', vol: 0.14, at: 0.06 }); },
  gavel: () => { noise(1800, 0.07, 1); tone(240, 90, 0.16, { type: 'square', vol: 0.3 }); tone(480, 200, 0.08, { type: 'triangle', vol: 0.4 }); },
  cash: () => { noise(5200, 0.06, 0.5); tone(1320, 1320, 0.09, { type: 'triangle', vol: 0.4, at: 0.05 }); tone(1980, 1980, 0.5, { type: 'triangle', vol: 0.45, at: 0.13 }); tone(2640, 2640, 0.4, { vol: 0.18, at: 0.13 }); },
  giggle: () => [620, 760, 690, 840, 760, 930].forEach((f, i) => tone(f, f * 1.18, 0.08, { type: 'triangle', vol: 0.34, at: i * 0.095 })),
  cry: () => { for (const [d, o] of [['sawtooth', 0.1], ['triangle', 0.4]]) { tone(420, 760, 0.22, { type: d, vol: o }); tone(760, 430, 0.5, { type: d, vol: o, at: 0.2 }); } },
  fired: () => { [392, 330, 262].forEach((f, i) => tone(f, f * 0.97, i === 2 ? 0.6 : 0.16, { type: 'square', vol: 0.18, at: i * 0.15 })); noise(1200, 0.2, 0.5); },
  shot: () => { noise(5200, 0.05, 0.6); noise(2600, 0.07, 0.5, 0.09); },
  peep: () => { tone(1250, 1750, 0.09, { type: 'triangle', vol: 0.5 }); tone(1500, 2050, 0.11, { type: 'triangle', vol: 0.5, at: 0.12 }); },
  // Sesli sohbet
  vIn: () => { tone(440, 440, 0.09, { type: 'triangle', vol: 0.4 }); tone(660, 660, 0.14, { type: 'triangle', vol: 0.4, at: 0.08 }); },
  vOut: () => { tone(660, 660, 0.09, { type: 'triangle', vol: 0.4 }); tone(440, 440, 0.14, { type: 'triangle', vol: 0.4, at: 0.08 }); },
  vMute: () => tone(520, 300, 0.1, { type: 'triangle', vol: 0.4 }), vUnmute: () => tone(380, 640, 0.1, { type: 'triangle', vol: 0.4 }),
  fx0: () => { for (const at of [0, 0.26]) for (const f of [311, 392]) tone(f, f, at ? 0.55 : 0.18, { type: 'sawtooth', vol: 0.2, at }); },
  fx1: () => { for (let i = 0; i < 34; i++) noise(1700 + (i * 487) % 1900, 0.05, 0.35 * Math.sin(Math.PI * (i + 1) / 36), i * 0.042 + (i * 7 % 5) * 0.004); },
  fx2: () => { tone(190, 90, 0.16, { type: 'triangle', vol: 0.8 }); noise(900, 0.1, 0.5); tone(150, 70, 0.18, { type: 'triangle', vol: 0.8, at: 0.17 }); noise(900, 0.1, 0.5, 0.17); noise(9000, 0.7, 0.35, 0.42); },
  fx3: () => [311, 294, 277, 262].forEach((f, i) => { tone(f, i === 3 ? f * 0.86 : f, i === 3 ? 1 : 0.27, { type: 'sawtooth', vol: 0.2, at: i * 0.3 }); tone(f / 2, f / 2, i === 3 ? 0.9 : 0.25, { type: 'triangle', vol: 0.25, at: i * 0.3 }); }),
  fx4: () => [[523, 0], [523, 0.12], [523, 0.24], [698, 0.38], [880, 0.52], [1047, 0.68]].forEach(([f, at], i) => { tone(f, f, i === 5 ? 0.8 : 0.13, { type: 'square', vol: 0.14, at }); tone(f / 2, f / 2, i === 5 ? 0.8 : 0.13, { type: 'triangle', vol: 0.3, at }); }),
  fx5: () => { for (const s of [0, 0.42, 0.95]) for (let i = 0; i < 4; i++) tone(4300, 4500, 0.035, { vol: 0.16, at: s + i * 0.055 }); },
  fx6: () => [0, 1, 2, 3, 4, 5, 6].forEach((i) => { tone(430 - i * 22, 300 - i * 16, 0.1, { type: 'sawtooth', vol: 0.16, at: i * 0.15 }); noise(1300, 0.08, 0.35, i * 0.15); }),
  fx7: () => { for (let i = 0; i < 4; i++) { tone(640, 960, 0.17, { type: 'square', vol: 0.12, at: i * 0.36 }); tone(960, 640, 0.17, { type: 'square', vol: 0.12, at: i * 0.36 + 0.18 }); } },
  click: () => tone(520, 700, 0.07, { vol: 0.3 }),
};
/** Sahnedeki bir yerden gelen ses: uzaklıkla kısılır, yönüne göre sağdan ya da soldan duyulur. Uzaklığı döndürür. */
export function playAt(name, p, camera) {
  const e = camera.matrixWorld.elements, dx = p.x - e[12], dz = p.z - e[14], d = Math.hypot(dx, dz);
  if (!ctx || prefs.muted || ctx.state !== 'running' || d > 34) return d;
  const g = ctx.createGain(), s = ctx.createStereoPanner(), was = master;
  g.gain.value = Math.min(1, (1 - d / 34) ** 1.4 * 1.15); s.pan.value = d < 0.5 ? 0 : Math.max(-0.9, Math.min(0.9, (dx * e[0] + dz * e[2]) / d));
  g.connect(s).connect(was); master = g;
  try { SOUNDS[name](); } finally { master = was; }
  return d;
}
export function play(name) {
  if (ctx && !prefs.muted && ctx.state === 'running') SOUNDS[name]();
}
