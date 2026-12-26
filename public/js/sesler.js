// Karakter sesleri, seyirci ve yaklaşan engeller. Hepsi kodla üretilir; dosya ve telif yok.
// Üreten işlevler (ctx, out, ...) alır, böylece testte çevrimdışı da ölçülür.
import { prefs } from './prefs.js';
import { audioCtx, sfxOut } from './audio.js';
import { hash, poseAt, trainRun, TRAIN_SPAN, windAt } from '/shared/obstacles.js';

const VOWEL = { a: [820, 1250], i: [320, 2300], u: [340, 820], o: [470, 900] };
// Her ses: süre, perde eğrisi (tabanın katı), başta ve sonda söylenen ünlü, titreşim
const WORDS = {
  hop: { s: 0.15, f: [1, 1.65], v: ['u', 'i'], vol: 1.1 },
  of: { s: 0.24, f: [1.25, 0.6], v: ['o', 'u'], vol: 1.1 },
  aaa: { s: 0.85, f: [2.1, 1.7, 0.75], v: ['a', 'a'], vib: 11, vol: 0.6 },
  hih: { s: 0.1, f: [0.9, 1.15], v: ['i', 'i'], vol: 1.1 },
  yay: { s: 0.6, f: [1.1, 1.9, 1.7], v: ['a', 'i'], vib: 7, vol: 0.7 },
};

/** Kısa, komik bir karakter sesi. pitch: kişinin tonu. */
export function voice(ctx, out, word, { pitch = 1, vol = 1, pan = 0, at = 0 } = {}) {
  const W = WORDS[word], t = ctx.currentTime + at, end = t + W.s, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), base = 300 * pitch;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(base * W.f[0], t);
  W.f.slice(1).forEach((k, i, l) => o.frequency.exponentialRampToValueAtTime(base * k, t + (W.s * (i + 1)) / l.length));
  if (W.vib) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = W.vib; d.gain.value = base * 0.07; l.connect(d).connect(o.frequency); l.start(t); l.stop(end); }
  for (const k of [0, 1]) {
    const f = ctx.createBiquadFilter(), a = ctx.createGain(); f.type = 'bandpass'; f.Q.value = 5; a.gain.value = k ? 0.6 : 1;
    f.frequency.setValueAtTime(VOWEL[W.v[0]][k] * pitch ** 0.4, t); f.frequency.linearRampToValueAtTime(VOWEL[W.v[1]][k] * pitch ** 0.4, end);
    o.connect(f).connect(a).connect(g);
  }
  const top = W.vol * vol * 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, top), t + 0.02); g.gain.setValueAtTime(Math.max(0.0002, top), t + W.s * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, end);
  p.pan.value = pan; g.connect(p).connect(out); o.start(t); o.stop(end + 0.02);
}

const cache = new WeakMap();
/** Bağlama ait hazır gürültü ve alkış kayıtları; ilk gerektiğinde hesaplanır. */
function tape(ctx) {
  let T = cache.get(ctx);
  if (T) return T;
  const R = ctx.sampleRate, hiss = ctx.createBuffer(1, R * 2, R), h = hiss.getChannelData(0), claps = ctx.createBuffer(2, R * 2.6, R);
  for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  for (let n = 0; n < 620; n++) {
    // Alkış birden başlar, sonunda seyrelir
    const u = Math.random() ** 1.5, a = Math.floor(u * R * 2.4), len = Math.floor(R * (0.006 + Math.random() * 0.009)), v = 0.05 + Math.random() * 0.12, side = Math.random();
    for (const c of [0, 1]) { const d = claps.getChannelData(c), k = v * (c ? side : 1 - side) * 1.4; for (let i = 0; i < len * 3 && a + i < d.length; i++) d[a + i] += (Math.random() * 2 - 1) * k * Math.exp(-i / (len * 0.45)); }
  }
  T = { hiss, claps }; cache.set(ctx, T);
  return T;
}
function crowdVoices(ctx, out, n, vowel, f, s, vol) {
  const t = ctx.currentTime;
  for (let i = 0; i < n; i++) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), b = f[0] + Math.random() * (f[1] - f[0]), t0 = t + Math.random() * 0.14, end = t0 + s * (0.85 + Math.random() * 0.25);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(b * 0.86, t0); o.frequency.linearRampToValueAtTime(b * 1.12, t0 + s * 0.35); o.frequency.linearRampToValueAtTime(b * 0.82, end);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol / Math.sqrt(n), t0 + s * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, end);
    for (const k of [0, 1]) { const q = ctx.createBiquadFilter(); q.type = 'bandpass'; q.Q.value = 4; q.frequency.value = VOWEL[vowel][k] * (0.92 + Math.random() * 0.16); o.connect(q).connect(g); }
    p.pan.value = Math.random() * 1.6 - 0.8; g.connect(p).connect(out); o.start(t0); o.stop(end + 0.02);
  }
}
/** Seyirci: 'clap' alkış, 'ooo' şaşkınlık, 'cheer' tezahürat. */
export function crowd(ctx, out, kind, vol = 1) {
  const t = ctx.currentTime, T = tape(ctx);
  if (kind !== 'ooo') {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = T.claps; s.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = vol * (kind === 'cheer' ? 1.3 : 0.9); s.connect(g).connect(out); s.start(t);
  }
  if (kind === 'ooo') crowdVoices(ctx, out, 9, 'o', [170, 330], 1.1, vol * 0.75);
  if (kind === 'cheer') {
    crowdVoices(ctx, out, 11, 'a', [260, 560], 2.1, vol * 0.4);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = T.hiss; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.16, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 2.4);
    for (const d of [0.35, 0.9]) { const o = ctx.createOscillator(), w = ctx.createGain(); o.frequency.setValueAtTime(1700, t + d); o.frequency.exponentialRampToValueAtTime(2700, t + d + 0.14); o.frequency.exponentialRampToValueAtTime(1900, t + d + 0.38); w.gain.setValueAtTime(0.0001, t + d); w.gain.linearRampToValueAtTime(vol * 0.07, t + d + 0.03); w.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.4); o.connect(w).connect(out); o.start(t + d); o.stop(t + d + 0.42); }
  }
}

// ---- Yaklaşan engeller ----
// tür: süzgeç, frekans, keskinlik, ses, duyulduğu uzaklık (m), saniyedeki vuruş
const NEAR = {
  sweeper: ['bandpass', 520, 1.1, 0.5, 5], pendulum: ['bandpass', 300, 1.2, 0.8, 8], ball: ['lowpass', 170, 0.7, 1.3, 13],
  train: ['lowpass', 330, 0.8, 1.2, 24, 8], wind: ['bandpass', 850, 0.6, 0.5, 13], drum: ['lowpass', 130, 0.7, 0.6, 9],
};
export const MAX_NEAR = 8;
/** Süren tek engel sesi; volume ve pan her adımda verilir. */
export function drone(ctx, out, kind) {
  const [type, freq, q, , , beat] = NEAR[kind], s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
  s.buffer = tape(ctx).hiss; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
  let last = f, l = null;
  if (beat) { const m = ctx.createGain(), d = ctx.createGain(); l = ctx.createOscillator(); l.frequency.value = beat; m.gain.value = 0.6; d.gain.value = 0.4; l.connect(d).connect(m.gain); f.connect(m); last = m; l.start(); }
  s.connect(f); last.connect(g).connect(p).connect(out); s.start(0, Math.random() * 1.5);
  return {
    set(v, pan) { const t = ctx.currentTime; g.gain.setTargetAtTime(v, t, 0.07); p.pan.setTargetAtTime(pan, t, 0.07); },
    stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => { s.stop(); l?.stop(); p.disconnect(); }, 500); },
  };
}
export function horn(ctx, out, vol, pan) {
  const t = ctx.currentTime, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
  for (const f of [392, 494, 587]) for (const d of [0, 0.24]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(vol * 0.2, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + (d ? 0.5 : 0.18)); o.connect(g).connect(p); o.start(t + d); o.stop(t + d + 0.52); }
}
const pose = { x: 0, y: 0, z: 0, angle: 0 };
/** Engelin kulağa en yakın noktasına uzaklık ve o anki gücü (0-1): [güç, x, z]. */
export function loudness(el, t, me, world) {
  const N = NEAR[el.type];
  if (!N || (el.type === 'train' && el.off)) return null;
  poseAt(el, t, pose, world);
  let { x, y, z } = pose, k = 1;
  if (pose.gone) return null;
  if (el.type === 'sweeper') { const c = Math.cos(pose.angle), s = -Math.sin(pose.angle), u = Math.max(-el.len, Math.min(el.len, (me.x - x) * c + (me.z - z) * s)); x += c * u; z += s * u; k = Math.min(1, (Math.abs(el.speed) * Math.abs(u)) / 5); }
  else if (el.type === 'pendulum') { x += Math.sin(pose.angle) * el.len; y -= Math.cos(pose.angle) * el.len; k = Math.max(0.15, Math.cos(pose.angle * 1.4)); }
  else if (el.type === 'wind') { k = windAt(el, t); z = Math.max(z - el.d / 2, Math.min(z + el.d / 2, me.z)); x = me.x - Math.sign(el.v) * 2; y = me.y; }
  else if (el.type === 'drum') { x = Math.max(x - el.len / 2, Math.min(x + el.len / 2, me.x)); y = me.y; z = me.z; k = Math.min(1, t / 70); }
  const d = Math.hypot(x - me.x, y - me.y - 0.7, z - me.z), far = N[4];
  return d >= far || k <= 0.02 ? null : [(1 - d / far) ** 2 * k, x, z];
}

/** Oyunun durumunu izleyip sesleri çalar. */
export class Sounds {
  constructor() { this.live = new Map(); this.anims = new Map(); this.seen = null; this.next = 0; this.spoke = 0; this.trains = new Map(); }
  get ctx() { const c = audioCtx(); return c && !prefs.muted && prefs.sfx > 0 && c.state === 'running' && !document.hidden ? c : null; }
  /** Kişinin değişmeyen tonu. */
  pitch(id) { return 0.82 + hash(id, 71) * 0.62; }
  say(word, id, vol = 1, pan = 0) {
    const { ctx } = this;
    if (ctx && prefs.voices) voice(ctx, sfxOut(), word, { pitch: this.pitch(id), vol, pan });
  }
  crowd(kind, vol = 1) { const { ctx } = this; if (ctx && prefs.crowd) crowd(ctx, sfxOut(), kind, vol); }
  /** Oda durumu değişti: bitirenlere alkış, son anda geçene "ooo", taca tezahürat. */
  room(r, me) {
    const old = this.seen;
    this.seen = r && { state: r.state, epoch: r.epoch, done: new Set(r.players.filter((p) => p.finish !== null).map((p) => p.id)) };
    if (!old || !r || r.lesson) return;
    if (r.state === 'FINISHED' && old.state !== 'FINISHED') { this.crowd('cheer'); return; }
    if (r.state === 'ROUND_END' && old.state === 'RACING') { this.crowd('clap', 0.8); return; }
    if (r.state !== 'RACING' || old.epoch !== r.epoch) return;
    const fresh = [...this.seen.done].filter((id) => !old.done.has(id));
    if (!fresh.length) return;
    if (fresh.includes(me)) this.say('yay', me);
    // Kontenjanın son yeri ya da son saniyeler
    const last = !r.practice && !r.squads && r.quota > 1 && this.seen.done.size >= r.quota;
    this.crowd(last ? 'ooo' : 'clap', fresh.includes(me) ? 1 : 0.45);
  }
  hush() { for (const d of this.live.values()) d.stop(); this.live.clear(); }
  /** Her karede çağrılır; saniyede 12 kez iş yapar. ear: {x,y,z}, right: kameranın sağ yönü. */
  frame(g, now, t, ear, right) {
    if (now < this.next) return;
    this.next = now + 80;
    const { ctx } = this, on = ctx && g.room?.state === 'RACING' && !g.replay.on && ear;
    if (!on) { if (this.live.size) this.hush(); this.anims.clear(); return; }
    const pan = (x, z) => { const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, ((dx * right.x + dz * right.z) / d) * Math.min(1, d / 4))); };
    // Engeller: en gürültülü sekizi
    const list = [];
    for (const el of g.map.els) {
      if (!NEAR[el.type] || (el.type !== 'drum' && Math.abs(el.z - ear.z) > 40)) continue;
      const l = loudness(el, t, ear, g.world);
      if (l) list.push([el, ...l]);
      // Tünelden çıkan tren düdük çalar
      if (el.type === 'train' && !el.off) { const s = trainRun(el, t), out = s > 0 && s < TRAIN_SPAN / 2, was = this.trains.get(el.i); this.trains.set(el.i, out); if (out && was === false && Math.abs(el.z - ear.z) < 9) horn(ctx, sfxOut(), 0.75, pan(el.x - el.dir * 12, el.z)); }
    }
    list.sort((a, b) => b[1] - a[1]); list.length = Math.min(list.length, MAX_NEAR);
    const keep = new Set(list.map((l) => l[0].i));
    for (const [i, d] of this.live) if (!keep.has(i)) { d.stop(); this.live.delete(i); }
    for (const [el, k, x, z] of list) {
      if (!this.live.has(el.i)) this.live.set(el.i, drone(ctx, sfxOut(), el.type));
      this.live.get(el.i).set(k * NEAR[el.type][3], pan(x, z));
    }
    // Yakındaki oyuncular
    if (!prefs.voices) return;
    for (const [id, r] of g.remotes) {
      const was = this.anims.get(id); this.anims.set(id, r.anim);
      if (was === undefined || was === r.anim || now < this.spoke) continue;
      const d = Math.hypot(r.pos.x - ear.x, r.pos.y - ear.y, r.pos.z - ear.z), word = r.anim === 3 || r.anim === 6 ? 'of' : r.anim === 2 && Math.random() < 0.4 ? 'hop' : null;
      if (!word || d > 14) continue;
      this.spoke = now + 160;
      this.say(word, id, 0.55 * (1 - d / 14) ** 1.5, pan(r.pos.x, r.pos.z));
    }
  }
}
