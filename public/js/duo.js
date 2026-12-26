// Ortak kutlamalar: iki kişinin birlikte yaptığı hareketler, davet ve katılma düğmesi.
// Karakterler yalnızca ekranda birbirine yaklaşır; gerçek yerleri değişmez, kimse yerinde tutulmaz.
import * as THREE from 'three';
import { DUO, DUO_MS, DUO_RANGE, duoGap } from '/shared/duo.js';
import { hint } from './hint.js';
import { play } from './audio.js';

const { sin, cos, abs, min, max, PI } = Math;
const ease = (t, a, b) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Hareketlerin süresi (sn); _bekle davet, _yalniz kimse gelmeyince. */
export const DUO_S = { duo_five: 1.9, duo_dance: 4.6, duo_hug: 2.8, duo_rps: 4, duo_lift: 4.2, duo_selfie: 3.4 };
export const DUO_WAIT = DUO_MS / 1000, DUO_ALONE = 2.4;

/**
 * Ortak hareketin duruşu. id: 'duo_five', beklerken 'duo_five_bekle', yalnız kalınca 'duo_five_yalniz'.
 * side: 0 başlatan, 1 katılan. win: taş kağıt makasta 1 kazandı, -1 kaybetti, 0 berabere.
 */
export function poseDuo(id, t, [hl, hr], [fl, fr], P, { side = 0, win = 0 } = {}) {
  const [, kind, mode] = id.split('_');
  if (mode === 'bekle') {
    P.bob = abs(sin(t * 4)) * 0.04;
    if (kind === 'five') hr.position.set(0.35, 1.6 + sin(t * 6) * 0.06, 0.35);
    else if (kind === 'hug') { const k = sin(t * 5) * 0.08; hl.position.set(-0.7 - k, 1, 0.35); hr.position.set(0.7 + k, 1, 0.35); }
    else if (kind === 'rps') { hl.position.set(-0.2, 0.75, 0.5); hr.position.set(0.12, 0.85 + abs(sin(t * 6)) * 0.2, 0.55); }
    else if (kind === 'dance') { P.roll = sin(t * 5) * 0.12; hl.position.set(-0.5, 0.9, 0.25); hr.position.set(0.3, 1, 0.65 + sin(t * 5) * 0.08); }
    else if (kind === 'lift') { P.lean = 0.18; hl.position.set(-0.55, 1.2 + sin(t * 5) * 0.12, 0.2); hr.position.set(0.55, 1.2 - sin(t * 5) * 0.12, 0.2); }
    else { hr.position.set(0.5, 1.45, 0.5); hl.position.set(-0.6, 1 + abs(sin(t * 6)) * 0.3, 0.2); }
    return P;
  }
  if (mode === 'yalniz') {
    // Etrafa bakar, umudu keser; harekete göre küçük bir final
    if (t < 1.1) { P.turn = sin(t * 5.7) * 0.7; hr.position.set(0.4, 1.3, 0.4); return P; }
    const k = t - 1.1;
    if (kind === 'five') { hl.position.set(-0.06, 1.55, 0.35); hr.position.set(0.06 + max(0, 0.4 - k * 2), 1.55, 0.35); P.bob = max(0, sin(k * 8)) * 0.08; }
    else if (kind === 'hug') { hl.position.set(0.2, 0.85, 0.5); hr.position.set(-0.2, 0.95, 0.5); P.roll = sin(k * 5) * 0.12; }
    else if (kind === 'dance') { P.spin = -k * 4.8; }
    else { P.lean = 0.42; hl.position.set(-0.45, 0.38, 0.2); hr.position.set(0.45, 0.38, 0.2); P.turn = sin(k * 9) * 0.1; }
    return P;
  }
  if (kind === 'five') {
    const up = max(0, sin(min(1, max(0, (t - 0.35) / 0.6)) * PI)), swing = ease(t, 0.3, 0.62), down = ease(t, 0.85, 1.15);
    P.bob = up * 0.55 - (t < 0.35 ? ease(t, 0, 0.3) * 0.08 : 0); P.lean = swing * 0.12 * (1 - down);
    hr.position.set(0.5 - 0.5 * swing * (1 - down), 0.7 + swing * 1.0 * (1 - down) + down * 0.7 * abs(cos((t - 1.1) * 9)), 0.02 + swing * 0.58 * (1 - down) + down * 0.2);
    if (up > 0.1) { fl.position.y = 0.05; fr.position.set(0.2, 0.2, -0.15); }
  } else if (kind === 'dance') {
    const s = sin(t * 7.5 + side * PI);
    P.bob = abs(s) * 0.12; P.roll = s * 0.14;
    hl.position.set(-0.36, 0.98 + s * 0.1, 0.58); hr.position.set(0.36, 0.98 - s * 0.1, 0.58);
    fl.position.y = 0.1 + max(0, s) * 0.16; fr.position.y = 0.1 + max(0, -s) * 0.16;
  } else if (kind === 'hug') {
    const k = ease(t, 0, 0.45) * (1 - ease(t, 2.35, 2.75));
    hl.position.set(-0.52 + 0.1 * k, 0.7 + (side ? 0.32 : 0.12) * k, 0.02 + 0.68 * k); hr.position.set(0.52 - 0.1 * k, 0.7 + (side ? 0.12 : 0.32) * k, 0.02 + 0.68 * k);
    P.roll = sin(t * 4) * 0.11 * k * (side ? -1 : 1); P.lean = 0.1 * k;
  } else if (kind === 'rps') {
    if (t < 1.8) { const b = abs(sin((t / 0.6) * PI)); hl.position.set(-0.15, 0.72, 0.48); hr.position.set(0.1, 0.8 + b * 0.42, 0.52); P.bob = b * 0.05; }
    else if (t < 2.4 || !win) { hr.position.set(0.1, 1, 0.75); if (t > 2.4) { hl.position.set(-0.62, 1.05, 0.25); hr.position.set(0.62, 1.05, 0.25); P.roll = sin(t * 6) * 0.08; } }
    else if (win > 0) { const s = sin((t - 2.4) * 9); P.bob = abs(s) * 0.35; hl.position.set(-0.5, 1.5, 0.1); hr.position.set(0.5, 1.5, 0.1); P.turn = s * 0.25; }
    else { P.lean = 0.45; hl.position.set(-0.42, 0.36, 0.25); hr.position.set(0.42, 0.36, 0.25); }
  } else if (kind === 'lift') {
    const k = ease(t, 0.15, 0.7) * (1 - ease(t, 3.6, 4.1));
    if (side) { const s = sin(t * 8); fl.position.set(-0.22, 0.02, 0.3 * k); fr.position.set(0.22, 0.02, 0.3 * k); hl.position.set(-0.55, 0.7 + (0.75 + s * 0.12) * k, 0.1); hr.position.set(0.55, 0.7 + (0.75 - s * 0.12) * k, 0.1); P.roll = s * 0.06 * k; }
    else { hl.position.set(-0.52 + 0.26 * k, 0.7 + 0.72 * k, 0.02 + 0.3 * k); hr.position.set(0.52 - 0.26 * k, 0.7 + 0.72 * k, 0.02 + 0.3 * k); P.roll = sin(t * 4) * 0.05 * k; P.bob = abs(sin(t * 4)) * 0.04 * k; }
  } else {
    const k = ease(t, 0, 0.4), v = t > 1.9 ? abs(sin((t - 1.9) * 7)) * 0.12 : 0;
    P.roll = (side ? 0.13 : -0.13) * k; P.bob = v;
    if (side) { hr.position.set(0.5, 0.7, 0.05); hl.position.set(-0.45, 0.7 + 0.85 * k, 0.3); }
    else { hr.position.set(0.52 - 0.3 * k, 0.7 + 0.85 * k, 0.02 + 0.75 * k); hl.position.set(-0.52, 0.7, 0.05); }
  }
  return P;
}

const HANDS = ['✊', '✋', '✌️'];
export class DuoPlay {
  constructor(game) {
    this.g = game; this.asks = new Map(); this.pairs = [];
    this.box = document.getElementById('duoJoin'); this.box.addEventListener('click', () => this.join());
  }
  get can() { const s = this.g.room?.state; return s === 'LOBBY' || s === 'ROUND_END' || s === 'FINISHED'; }
  at(id) { return id === this.g.me?.id ? this.g.body : this.g.remotes.get(id)?.pos; }
  name(id) { return id === this.g.me?.id ? 'Sen' : this.g.room.players.find((p) => p.id === id)?.name || ''; }
  /** Oda durumu değişti: yarış başlayınca hepsi biter. */
  room() {
    if (this.can) return;
    for (const id of this.asks.keys()) this.stop(id);
    for (const p of this.pairs) for (const id of [p.a, p.b]) this.stop(id);
    this.asks.clear(); this.pairs.length = 0; this.show(null);
  }
  stop(id) { const b = this.g.beanOf(id); if (b?.emo?.startsWith('duo_')) { b.emo = null; b.hush(); } }
  ask({ id, e }) {
    if (!this.can || (this.g.quiet && id !== this.g.me.id)) return;
    this.asks.set(id, { e, at: performance.now() });
    const b = this.g.beanOf(id); b?.emote(`${e}_bekle`); b?.say(`${DUO[e].name}?`);
    if (b?.root.position.distanceTo(this.g.camera.position) < 25) play('say');
  }
  end({ id, quiet }) {
    const a = this.asks.get(id); if (!a) return;
    this.asks.delete(id);
    const b = this.g.beanOf(id); if (!b?.emo?.startsWith('duo_')) return;
    if (quiet) { this.stop(id); return; }
    b.emote(`${a.e}_yalniz`); b.say('Kimse yok mu?');
  }
  go({ id, by, e, h, w }) {
    this.asks.delete(id); this.asks.delete(by);
    if (!this.can) return;
    this.pairs = this.pairs.filter((p) => ![p.a, p.b].some((x) => x === id || x === by));
    const A = this.g.beanOf(id), B = this.g.beanOf(by);
    if (!A || !B) return;
    A.hush(); B.hush();
    A.emote(e); A.duo = { side: 0, win: w === id ? 1 : w ? -1 : 0 }; B.emote(e); B.duo = { side: 1, win: w === by ? 1 : w ? -1 : 0 };
    this.pairs.push({ a: id, b: by, e, h, w, t: 0, did: 0 });
  }
  /** Yakındaki davet; yoksa 0. */
  near() {
    const { g } = this;
    if (!this.can || !g.me?.racer || g.fitting || this.asks.has(g.me.id)) return 0;
    let best = 0, d0 = DUO_RANGE;
    for (const id of this.asks.keys()) { const p = id !== g.me.id && this.at(id), d = p ? Math.hypot(p.x - g.body.x, p.z - g.body.z) : 99; if (d < d0 && abs(p.y - g.body.y) < 1.5) { d0 = d; best = id; } }
    return best;
  }
  /** Katılma düğmesi ya da itme tuşu. */
  join() { const id = this.near(); if (!id) return false; this.g.net.send('duo', id); return true; }
  show(id) {
    const a = id && this.asks.get(id), key = a ? id + a.e : '';
    if (key === this.key) return;
    this.key = key; this.box.hidden = !a;
    if (!a) return;
    const k = document.createElement('kbd'), s = document.createElement('span'); k.textContent = hint('push'); s.textContent = `${this.name(id)}: ${DUO[a.e].name}`;
    this.box.replaceChildren(s, document.createTextNode(' Katıl '), k);
  }

  /** Karakterler yerleştikten sonra: çiftleri karşı karşıya getirir. */
  frame(dt) {
    const { g } = this;
    this.show(g.room ? this.near() : 0);
    const now = performance.now();
    for (const [id, a] of this.asks) if (now - a.at > DUO_MS + 1500) this.end({ id });
    for (const p of [...this.pairs]) {
      const A = g.beanOf(p.a), B = g.beanOf(p.b), S = DUO_S[p.e];
      p.t += dt;
      // Biri kıpırdayınca ikisi de biter
      if (!A || !B || !A.root.visible || !B.root.visible || p.t >= S || A.emo !== p.e || B.emo !== p.e) { this.stop(p.a); this.stop(p.b); this.pairs.splice(this.pairs.indexOf(p), 1); continue; }
      const P = A.root.position, Q = B.root.position, mx = (P.x + Q.x) / 2, mz = (P.z + Q.z) / 2, y = min(P.y, Q.y), in1 = ease(p.t, 0, 0.3) * (1 - ease(p.t, S - 0.25, S)), cam = Math.atan2(g.camera.position.x - mx, g.camera.position.z - mz);
      let dir = Math.hypot(Q.x - P.x, Q.z - P.z) > 0.05 ? Math.atan2(Q.x - P.x, Q.z - P.z) : 0;   // A'dan B'ye
      const gap = duoGap(p.e) / 2, put = (R, x, py, z, ry) => { R.position.set(R.position.x + (x - R.position.x) * in1, R.position.y + (py - R.position.y) * in1, R.position.z + (z - R.position.z) * in1); R.rotation.y = ry; };
      if (p.e === 'duo_lift') {
        put(A.root, mx, y, mz, cam); put(B.root, mx, y + 1.3 * in1 + sin(ease(p.t, 0.1, 0.6) * PI) * 0.4, mz - 0.02, cam);
      } else if (p.e === 'duo_selfie') {
        put(A.root, mx - cos(cam) * gap, y, mz + sin(cam) * gap, cam); put(B.root, mx + cos(cam) * gap, y, mz - sin(cam) * gap, cam);
      } else {
        if (p.e === 'duo_dance') dir += ease(p.t, 0.4, S - 0.4) * PI * 4;
        put(A.root, mx - sin(dir) * gap, P.y, mz - cos(dir) * gap, dir); put(B.root, mx + sin(dir) * gap, Q.y, mz + cos(dir) * gap, dir + PI);
      }
      this.cue(p, A, B, mx, y, mz);
    }
  }
  /** Hareketin sesi ve parıltısı. */
  cue(p, A, B, x, y, z) {
    const { g } = this, near = g.camera.position.distanceTo(A.root.position) < 28, once = (n, t, f) => { if (p.did < n && p.t >= t) { p.did = n; f(); } }, snd = (n) => near && play(n);
    if (p.e === 'duo_five') once(1, 0.62, () => { snd('hit'); g.particles.dust(x, y + 2.1, z, 16, '#ffd93d'); });
    else if (p.e === 'duo_hug') { once(1, 0.5, () => snd('checkpoint')); if (p.t > 0.5 && Math.random() < 0.12) g.particles.dust(x, y + 1.7, z, 1, '#ff5d8f'); }
    else if (p.e === 'duo_dance') { const b = Math.floor(p.t / 0.42); if (b > p.did) { p.did = b; snd('click'); g.particles.dust(x, y, z, 2, ['#ff5d8f', '#ffd93d', '#5cc6e8'][b % 3]); } }
    else if (p.e === 'duo_rps') {
      for (let i = 1; i <= 3; i++) once(i, i * 0.6 - 0.3, () => snd('tick'));
      once(4, 1.8, () => { A.say(HANDS[p.h[0]]); B.say(HANDS[p.h[1]]); snd('push'); });
      once(5, 2.45, () => { snd(p.w ? 'checkpoint' : 'fake'); const W = p.w === p.a ? A : p.w ? B : null; if (W) g.particles.confetti(W.root.position.x, y + 1.6, W.root.position.z, 24); });
    } else if (p.e === 'duo_lift') { once(1, 0.6, () => { snd('pad'); }); once(2, 1, () => { snd('checkpoint'); g.particles.confetti(x, y + 3, z, 26); }); }
    else once(1, 1.8, () => { snd('shot'); g.particles.dust(x, y + 1.6, z, 14, '#ffffff'); });
  }
}
