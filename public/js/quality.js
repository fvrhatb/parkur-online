// Görüntü kalitesi. "Otomatik" yalnızca gölge ve efektleri azaltır; çözünürlüğe dokunmaz, çünkü o görüntüyü bulanıklaştırır.
import { prefs, onPref } from './prefs.js';

const coarse = matchMedia('(pointer: coarse)').matches;
const AUTO = [
  { dpr: coarse ? 1.5 : 2, shadow: coarse ? 1024 : 2048, lite: coarse },
  { dpr: coarse ? 1.5 : 2, shadow: 1024, lite: true },
  { dpr: coarse ? 1.5 : 2, shadow: 0, lite: true, plain: true },
];
const FIXED = {
  // Yalnızca Windows uygulamasında seçilir: ekrandan büyük çizilip küçültülür, gölge keskinleşir, uzak daha geç kaybolur
  ultra: { dpr: 3, over: 1.5, shadow: 4096, lite: false, see: 1.6 },
  high: { dpr: 2, shadow: 2048, lite: false },
  mid: { dpr: 1, shadow: 1024, lite: true },
  low: { dpr: 0.75, shadow: 0, lite: true, plain: true },
};
// Sistem testinden geçen bilgisayarda Otomatik, ölçülen kademeden başlar ve ağırlaşırsa sırayla iner
const LADDER = { names: ['ultra', 'high', 'mid', 'low', 'min'], steps: [FIXED.ultra, ...AUTO, FIXED.low], limit: [55, 44, 25, 25, 25] };
const WINDOW = 2, NEED = 3;        // sn; üst üste bu kadar yavaş ölçüm gerekir, tek takılma sayılmaz
const LIMIT = [44, 25, 25];        // kademenin altına inilen kare/sn

export class Quality {
  /** onSlow: en hafif kademede de yavaşsa bir kez çağrılır. */
  constructor(renderer, sun, onSlow = () => {}) {
    Object.assign(this, { renderer, sun, onSlow, level: 0, t: 0, n: 0, rest: 3, slow: 0, told: false });
    this.apply();
    onPref((k) => { if (k === 'quality' || k === 'best') { this.level = this.slow = 0; this.apply(); } });
  }
  apply() {
    const L = this.forced || this.fixed || this.auto[this.level], { sun } = this, see = this.see;
    this.now = L; this.lite = L.lite; this.plain = !!L.plain;
    this.sharp(); if (see !== this.see) this.onSee?.();
    sun.castShadow = L.shadow > 0;
    if (L.shadow && sun.shadow.mapSize.x !== L.shadow) { sun.shadow.mapSize.set(L.shadow, L.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    this.pause();
  }
  /** Testte ölçülen kademe; testsizse tarayıcıdaki üç basamak. */
  get from() { return window.parkurApp && prefs.best ? LADDER.names.indexOf(prefs.best) : -1; }
  get auto() { return this.from < 0 ? AUTO : LADDER.steps.slice(this.from); }
  get limit() { return this.from < 0 ? LIMIT : LADDER.limit.slice(this.from); }
  /** Sistem testi: kademeyi geçici olarak dayatır, null bırakır. */
  force(name) { this.forced = name ? LADDER.steps[LADDER.names.indexOf(name)] : null; this.level = this.slow = 0; this.apply(); }
  get fixed() { return FIXED[prefs.quality === 'ultra' && !window.parkurApp ? 'high' : prefs.quality]; }
  /** Görüş uzaklığı çarpanı. */
  get see() { return this.now?.see || 1; }
  /** Tarayıcı yakınlaştırılınca ya da pencere başka ekrana taşınınca çözünürlük yeniden ayarlanır. */
  sharp() { this.seen = devicePixelRatio; this.renderer.setPixelRatio(Math.min(devicePixelRatio * (this.now.over || 1), this.now.dpr)); }
  /** Yeni harita yüklenince ilk saniyeler ölçülmez. */
  pause(s = 2) { this.rest = Math.max(this.rest, s); this.t = this.n = 0; }
  /** Her karede çağrılır; dt: gerçek kare süresi (sn). */
  frame(dt) {
    if (devicePixelRatio !== this.seen) this.sharp();
    if (this.forced || this.fixed || document.hidden) return;
    if (dt > 0.5) { this.pause(1); return; }           // sekme değişti
    if (this.rest > 0) { this.rest -= dt; return; }
    this.t += dt; this.n++;
    if (this.t < WINDOW) return;
    const fps = this.n / this.t;
    this.t = this.n = 0;
    this.slow = fps < Math.min(this.limit[this.level], this.cap ? this.cap * 0.75 : 999) ? this.slow + 1 : 0;
    if (this.slow < NEED) return;
    this.slow = 0;
    if (this.level < this.auto.length - 1) { this.level++; this.apply(); } else if (!this.told) { this.told = true; this.onSlow(); }
  }
}
