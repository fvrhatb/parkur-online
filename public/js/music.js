// Kodla üretilen sekiz müzik döngüsü. Dosya ve telif yok.
import { prefs, onPref } from './prefs.js';
import { audioCtx, duck, onDuck } from './audio.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// Her dizi 16 adımlık ölçülerden oluşur; sayılar MIDI notası, 0 susar
const SONGS = {
  lobby: {
    bpm: 96, lead: 'sine', gain: 0.9,
    chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]],
    tune: [
      [76, 0, 0, 79, 0, 0, 83, 0, 81, 0, 79, 0, 76, 0, 0, 0], [72, 0, 0, 76, 0, 0, 79, 0, 76, 0, 74, 0, 72, 0, 0, 0],
      [69, 0, 0, 72, 0, 0, 76, 0, 77, 0, 76, 0, 72, 0, 0, 0], [74, 0, 0, 71, 0, 0, 74, 0, 79, 0, 0, 0, 77, 0, 74, 0],
    ],
    bass: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], kick: [0, 8], hat: [4, 12],
  },
  race: {
    bpm: 138, lead: 'triangle', gain: 1,
    chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
    tune: [
      [69, 0, 72, 76, 0, 76, 74, 0, 72, 0, 74, 76, 0, 72, 69, 0], [69, 0, 72, 77, 0, 77, 76, 0, 72, 0, 69, 72, 0, 74, 72, 0],
      [67, 0, 72, 76, 0, 79, 76, 0, 72, 0, 74, 76, 0, 74, 72, 0], [71, 0, 74, 79, 0, 79, 77, 0, 74, 0, 71, 74, 0, 76, 74, 71],
    ],
    bass: [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0], kick: [0, 4, 8, 12], hat: [2, 6, 10, 14], snare: [4, 12],
  },
  final: {
    bpm: 150, lead: 'sawtooth', gain: 0.75,
    chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]],
    tune: [
      [74, 74, 0, 77, 0, 76, 74, 0, 81, 0, 77, 0, 74, 0, 76, 77], [74, 74, 0, 77, 0, 79, 77, 0, 82, 0, 81, 0, 77, 0, 74, 0],
      [76, 76, 0, 79, 0, 77, 76, 0, 84, 0, 82, 0, 79, 0, 76, 0], [73, 73, 0, 76, 0, 79, 76, 0, 81, 0, 0, 0, 81, 79, 77, 76],
    ],
    bass: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1], kick: [0, 4, 8, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], snare: [4, 12],
  },
  // İkinci yarış parçası: majör, zıplayan ritim
  race2: {
    bpm: 128, lead: 'square', gain: 0.95,
    chords: [[62, 66, 69], [67, 71, 74], [59, 62, 66], [57, 61, 64]],
    tune: [
      [74, 0, 0, 78, 0, 0, 81, 0, 78, 0, 74, 0, 76, 78, 0, 0], [79, 0, 0, 83, 0, 0, 79, 0, 78, 0, 76, 0, 74, 76, 0, 0],
      [71, 0, 0, 74, 0, 0, 78, 0, 76, 0, 74, 0, 71, 74, 0, 0], [73, 0, 76, 0, 81, 0, 76, 0, 79, 0, 78, 0, 76, 0, 73, 0],
    ],
    bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0], kick: [0, 6, 8, 14], hat: [2, 4, 6, 10, 12, 14], snare: [4, 12],
  },
  // Hayatta kalma: gergin, boşluklu, saat gibi
  survival: {
    bpm: 118, lead: 'triangle', gain: 1,
    chords: [[52, 55, 59], [53, 57, 60], [52, 55, 59], [51, 54, 59]],
    tune: [
      [76, 0, 0, 0, 0, 0, 77, 76, 0, 0, 0, 0, 71, 0, 0, 0], [77, 0, 0, 0, 0, 0, 79, 77, 0, 0, 0, 0, 72, 0, 0, 0],
      [76, 0, 0, 79, 0, 0, 83, 0, 0, 0, 82, 0, 79, 0, 76, 0], [75, 0, 0, 78, 0, 0, 83, 0, 0, 81, 0, 0, 78, 0, 75, 0],
    ],
    bass: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0], kick: [0, 8], hat: [0, 4, 8, 12], tick: [2, 6, 10, 14],
  },
  // Takım: marş gibi, trampetli
  team: {
    bpm: 124, lead: 'square', gain: 0.95,
    chords: [[60, 64, 67], [65, 69, 72], [55, 59, 62], [60, 64, 67]],
    tune: [
      [72, 0, 72, 72, 76, 0, 79, 0, 76, 0, 72, 0, 74, 0, 0, 0], [77, 0, 77, 77, 81, 0, 84, 0, 81, 0, 77, 0, 79, 0, 0, 0],
      [74, 0, 74, 74, 79, 0, 83, 0, 79, 0, 74, 0, 77, 0, 74, 0], [76, 0, 79, 0, 84, 0, 79, 0, 76, 0, 74, 0, 72, 0, 0, 0],
    ],
    bass: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1], kick: [0, 4, 8, 12], hat: [2, 6, 10, 14], snare: [4, 6, 7, 12, 14, 15],
  },
  // Podyum: parlak, zafer havası
  podium: {
    bpm: 112, lead: 'sawtooth', gain: 0.95, loud: true,
    chords: [[53, 57, 60, 65], [55, 59, 62, 67], [57, 60, 64, 69], [60, 64, 67, 72]],
    tune: [
      [77, 0, 0, 77, 77, 0, 81, 0, 0, 0, 84, 0, 0, 0, 81, 0], [79, 0, 0, 79, 79, 0, 83, 0, 0, 0, 86, 0, 0, 0, 83, 0],
      [81, 0, 0, 81, 84, 0, 88, 0, 0, 0, 86, 0, 84, 0, 83, 0], [84, 0, 0, 0, 0, 0, 79, 0, 84, 0, 0, 0, 0, 0, 0, 0],
    ],
    bass: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0], kick: [0, 6, 8], hat: [2, 4, 6, 10, 12, 14], snare: [4, 12],
  },
  // Kar: çıngıraklı ve çanlı
  snow: {
    bpm: 126, lead: 'bell', gain: 1,
    chords: [[55, 59, 62], [60, 64, 67], [57, 60, 64], [62, 66, 69]],
    tune: [
      [79, 0, 0, 0, 83, 0, 81, 0, 79, 0, 0, 0, 74, 0, 0, 0], [76, 0, 0, 0, 79, 0, 84, 0, 83, 0, 0, 0, 79, 0, 0, 0],
      [81, 0, 0, 0, 84, 0, 83, 0, 81, 0, 0, 0, 76, 0, 0, 0], [78, 0, 81, 0, 86, 0, 84, 0, 83, 0, 81, 0, 78, 0, 74, 0],
    ],
    bass: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], kick: [0, 8], hat: [0, 2, 4, 6, 8, 10, 12, 14], snare: [4, 12], sleigh: true,
  },
};
// Patron: ağır ve gergin; ejderde daha hızlı
SONGS.boss = {
  bpm: 134, lead: 'square', gain: 0.9,
  chords: [[45, 52, 57], [45, 52, 57], [41, 48, 53], [43, 50, 55]],
  tune: [
    [69, 0, 0, 69, 0, 0, 72, 0, 71, 0, 69, 0, 68, 0, 0, 0], [69, 0, 0, 69, 0, 0, 76, 0, 74, 0, 72, 0, 71, 0, 0, 0],
    [65, 0, 0, 65, 0, 0, 69, 0, 72, 0, 69, 0, 65, 0, 0, 0], [67, 0, 71, 0, 74, 0, 71, 0, 68, 0, 71, 0, 76, 0, 0, 0],
  ],
  bass: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1], kick: [0, 3, 8, 11], hat: [2, 6, 10, 14], snare: [4, 12],
};
SONGS.boss2 = {
  bpm: 152, lead: 'sawtooth', gain: 0.8,
  chords: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]],
  tune: [
    [74, 0, 77, 0, 81, 0, 77, 0, 74, 0, 77, 0, 82, 0, 81, 0], [74, 0, 77, 0, 82, 0, 77, 0, 74, 0, 70, 0, 74, 0, 0, 0],
    [70, 0, 74, 0, 79, 0, 74, 0, 70, 0, 74, 0, 82, 0, 79, 0], [73, 0, 76, 0, 81, 0, 76, 0, 73, 0, 69, 0, 73, 0, 76, 0],
  ],
  bass: [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0], kick: [0, 4, 8, 12], hat: [2, 3, 6, 10, 11, 14], snare: [4, 12],
};
// Mini oyunlar: zıpır ve kıvrak
SONGS.mini = {
  bpm: 140, lead: 'triangle', gain: 1,
  chords: [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]],
  tune: [
    [72, 0, 76, 0, 79, 0, 76, 0, 72, 0, 79, 0, 84, 0, 0, 0], [77, 0, 81, 0, 84, 0, 81, 0, 77, 0, 84, 0, 81, 0, 0, 0],
    [79, 0, 83, 0, 86, 0, 83, 0, 79, 0, 86, 0, 83, 0, 79, 0], [84, 0, 0, 79, 0, 0, 76, 0, 72, 0, 0, 0, 72, 0, 0, 0],
  ],
  bass: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0], kick: [0, 6, 8, 14], hat: [2, 4, 10, 12], snare: [4, 12],
};
export const SONG_IDS = Object.keys(SONGS);
/** Odanın o anki parçası. Yarışlarda iki parça turdan tura değişir. */
export function songFor(r, map) {
  if (r.state === 'LOBBY') return 'lobby';
  if (r.state === 'FINISHED') return r.practice ? 'lobby' : 'podium';
  if (map.kind === 'hide') return r.final ? 'final' : 'lobby';   // ses avında müzik hafif kalsın
  if (map.kind === 'boss') return map.boss === 2 ? 'boss2' : 'boss';
  if (map.kind === 'mini') return 'mini';
  if (r.final && !r.single) return 'final';
  if (map.team) return 'team';
  if (map.kind === 'survival') return 'survival';
  if (map.theme === 'winter') return 'snow';
  return (r.seed ?? 0) % 2 ? 'race2' : 'race';
}

/** Bir döngünün sesini üretir. ctx: canlı ya da çevrimdışı ses bağlamı. */
export function scheduler(ctx, out, id) {
  const S = SONGS[id], bus = ctx.createGain(), soft = ctx.createBiquadFilter(), step = 60 / S.bpm / 4;
  soft.type = 'lowpass'; soft.frequency.value = id === 'lobby' ? 2600 : 3600;
  bus.gain.value = 0; bus.connect(soft).connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const note = (type, m, t, len, vol, attack = 0.008) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    if (type === 'bell') { note('sine', m, t, len * 1.6, vol, 0.004); note('sine', m + 12, t, len, vol * 0.45, 0.004); note('sine', m + 19, t, len * 0.5, vol * 0.2, 0.004); return; }
    o.type = type; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.02);
  };
  const hit = (t, freq, len, vol, type = 'highpass') => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + len);
  };
  const kick = (t) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.2);
  };
  return {
    bus, step, gain: S.gain,
    play(n, t) {
      const i = n % 16, bar = Math.floor(n / 16) % 8, c = S.chords[bar % 4], tune = S.tune[bar % 4][i];
      if (i === 0) for (const m of c) note('sine', m, t, step * 15, 0.07, 0.12);
      if (S.bass[i]) note('triangle', c[0] - 12 + (i > 11 && bar % 2 ? 7 : 0), t, step * 1.8, 0.28);
      // Ezgi her sekiz ölçünün ilk ikisinde susar, döngü yormaz
      if (tune && bar > 1) note(S.lead, tune, t, step * 2.4, S.lead === 'sawtooth' ? (S.loud ? 0.075 : 0.055) : S.lead === 'square' ? 0.06 : 0.13);
      else if (bar <= 1 && i % 4 === 2) note('sine', c[(i >> 2) % c.length] + 12, t, step * 2, 0.07);
      if (S.kick.includes(i)) kick(t);
      if (S.hat.includes(i)) hit(t, S.sleigh ? 7800 : 6500, S.sleigh ? 0.09 : 0.04, S.sleigh ? (i % 4 ? 0.05 : 0.09) : 0.07);
      if (S.tick?.includes(i)) hit(t, i % 4 === 2 ? 2600 : 2100, 0.025, 0.11, 'bandpass');
      if (S.snare?.includes(i)) hit(t, 1400, 0.11, 0.12, 'bandpass');
    },
  };
}

export class Music {
  /** clock: sunucu saati (ms); finalde temponun ne zaman artacağını bilir. */
  constructor(clock = () => 0) {
    this.want = 'lobby'; this.cur = null; this.clock = clock; this.rushAt = 0;
    onPref(() => this.level()); onDuck.fn = () => this.level();
    setInterval(() => this.tick(), 60);
  }
  /** id: SONGS içindeki ad ya da null. rushAt: temponun yükseleceği sunucu saati, 0 yükselmez. */
  set(id, rushAt = 0) { this.want = id; this.rushAt = rushAt; }
  /** Son saniyelerde tempo 4 saniyede %18 artar. */
  get speed() { return this.rushAt ? 1 + 0.18 * Math.max(0, Math.min(1, (this.clock() - this.rushAt) / 4000)) : 1; }
  get vol() { return prefs.muted || document.hidden ? 0 : prefs.music * 0.42 * duck(); }
  level() { if (this.cur) this.cur.s.bus.gain.setTargetAtTime(this.vol * this.cur.s.gain, this.ctx.currentTime, 0.12); }
  tick() {
    const ctx = this.ctx = audioCtx();
    if (!ctx || ctx.state !== 'running') return;
    const v = this.vol, now = ctx.currentTime;
    if (this.cur && (this.cur.id !== this.want || !v)) {
      const { s } = this.cur; this.cur = null;
      s.bus.gain.cancelScheduledValues(now); s.bus.gain.setTargetAtTime(0, now, 0.18);
      setTimeout(() => s.bus.disconnect(), 1200);
    }
    if (!this.cur && this.want && v) { this.cur = { id: this.want, s: scheduler(ctx, ctx.destination, this.want), n: 0, at: now + 0.1 }; this.level(); }
    const c = this.cur;
    if (!c) return;
    if (c.at < now - 0.3) c.at = now + 0.05;                      // sekme uyuduysa kaçan notaları yığma
    while (c.at < now + 0.2) { c.s.play(c.n++, c.at); c.at += c.s.step / this.speed; }
  }
}
