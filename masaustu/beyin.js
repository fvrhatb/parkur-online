'use strict';
// Masaüstü arkadaşının davranışı: ne yapacağına karar verir ve hareketini hesaplar. Electron'a bağlı değildir.
// Konum: x gövdenin ortası, y ayak hizası (ekran koordinatı, aşağı doğru artar).
const G = 2600, WALK = 78, NAP = [180, 420];

class Brain {
  /** area(x, y): o noktadaki ekranın { left, right, top, floor } sınırları; komşu ekran varsa kenarda open işaretli olur. */
  constructor({ area, rnd = Math.random, size = 1, calm = false, x = null }) {
    Object.assign(this, { area, rnd, size, calm, act: 'idle', dir: 1, vx: 0, vy: 0, left: 1.5, to: 0, awake: 0, held: false, air: false, trail: [] });
    const a = area(x ?? 0, 0); this.x = x === null ? a.right - 160 : Math.min(a.right - 40, Math.max(a.left + 40, x)); this.y = area(this.x, a.floor - 5).floor;
  }
  span(a, b) { return a + this.rnd() * (b - a); }
  set(act, s) { this.act = act; this.left = s; }
  /** Hızlı saat gerekiyor mu. */
  get moving() { return this.held || this.air || this.act === 'walk'; }

  /** Sıradaki iş. */
  next() {
    const r = this.rnd();
    if (this.act === 'yawn' && this.awake > 150 && r < 0.6) return this.set('sleep', this.span(...NAP));
    if (this.act === 'sleep') { this.awake = 0; return this.set('yawn', 1.4); }
    if (this.act !== 'idle') return this.set('idle', this.span(1.5, 5));
    if (r < 0.45 && !this.calm) {
      const a = this.area(this.x, this.y - 5), m = 40 * this.size; this.to = this.span(a.left + m, a.right - m);
      if (Math.abs(this.to - this.x) > 60) { this.dir = this.to > this.x ? 1 : -1; return this.set('walk', 60); }
    }
    if (r < 0.75) return this.set('sit', this.span(12, 40));
    if (r < 0.85 || this.awake > 150) return this.set('yawn', 1.4);
    return this.set('idle', this.span(2, 6));
  }

  /** dt saniye ilerler; konum değiştiyse true döner. */
  step(dt, cursor) {
    if (this.held) {
      const t = this.trail; t.push([cursor.x, cursor.y, dt]); while (t.length > 5) t.shift();
      const ox = this.x, oy = this.y; this.x = cursor.x - this.gx; this.y = cursor.y - this.gy;
      if (Math.abs(this.x - ox) > 2) this.dir = this.x > ox ? 1 : -1;
      return this.x !== ox || this.y !== oy;
    }
    this.awake = this.act === 'sleep' ? 0 : this.awake + dt;
    if (this.air) { this.fly(dt); return true; }
    // Görev çubuğu taşındı ya da ekran değişti
    const a = this.area(this.x, this.y - 5);
    if (Math.abs(a.floor - this.y) > 1) { if (a.floor > this.y) { this.air = true; this.vx = this.vy = 0; this.set('fall', 9); } else this.y = a.floor; return true; }
    if (this.act === 'walk') {
      const d = this.to - this.x, s = WALK * this.size * dt;
      if (Math.abs(d) <= s) { this.x = this.to; this.next(); } else this.x += Math.sign(d) * s;
      return true;
    }
    if ((this.left -= dt) <= 0) this.next();
    return false;
  }
  fly(dt) {
    this.vy = Math.min(3200, this.vy + G * dt); this.x += this.vx * dt; this.y += this.vy * dt;
    const m = 40 * this.size, a = this.area(this.x, Math.min(this.y, this.y - 5));
    if (this.x < a.left + m && !a.openL) { this.x = a.left + m; this.vx = Math.abs(this.vx) * 0.5; } else if (this.x > a.right - m && !a.openR) { this.x = a.right - m; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < a.floor) return;
    this.y = a.floor; this.hard = Math.max(this.hard || 0, this.vy);
    if (this.vy > 420) { this.vy *= -0.38; this.vx *= 0.6; return; }
    this.air = false; this.vx = this.vy = 0;
    if (this.hard > 1300) this.set('hit', 1.1); else this.set('idle', 1.2);
    this.hard = 0;
  }

  grab(cursor) { this.held = true; this.air = false; this.gx = cursor.x - this.x; this.gy = cursor.y - this.y; this.x0 = cursor.x; this.y0 = cursor.y; this.trail = []; this.was = this.act; this.time = 0; this.set('held', 9e9); }
  /** Bırakır. Yerinden oynamadıysa tıklamadır: true döner ve el sallar. */
  drop(cursor) {
    if (!this.held) return false;
    this.held = false; this.awake = 0;
    if (Math.hypot(cursor.x - this.x0, cursor.y - this.y0) < 6) { this.y = this.area(this.x, this.y - 5).floor; this.set('wave', 1.35); return true; }
    const t = this.trail, a = t[0], s = t.slice(1).reduce((n, p) => n + p[2], 0), cap = (v) => Math.max(-2400, Math.min(2400, v));
    this.vx = a && s ? cap((cursor.x - a[0]) / s) : 0; this.vy = a && s ? cap((cursor.y - a[1]) / s) : 0;
    this.air = true; this.hard = 0; this.set('fall', 9);
    return false;
  }
  /** Haber verirken durur ve bakar. */
  attend(s) { if (this.held || this.air) return; this.awake = 0; this.set('wave', 1.35); this.talk = s; }
  sleep() { if (!this.held && !this.air) this.set('sleep', 36000); }
}
module.exports = { Brain };
