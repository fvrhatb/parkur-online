'use strict';
// Saklambaç botu. Saklanan kuytu bir yer seçip durur; ebe eşyaları gezer.
// Ebe bot da gerçek ebe gibi yalnızca eşya listesini görür; kimin saklandığını bilmez, kıpırdayandan ve sesten şüphelenir.
const SEE = 13, HUNCH = [0.04, 0.065, 0.1], EAR = [0.1, 0.06];   // baktığı eşyaya sırf şüpheden vurma olasılığı (beceriye göre)
const rnd = (a, b) => a + Math.random() * (b - a);

class HideBot {
  constructor(S, bot, skill) { Object.assign(this, { S, bot, skill, props: new Map(), way: null, goal: null, seen: new Map(), sus: new Map(), noted: new Map(), think: 0 }); }
  /** Yeni tur. */
  reset(w) {
    this.w = w; this.nav = new this.S.Nav(w.map); this.props.clear(); this.seen.clear(); this.sus.clear(); this.noted.clear();
    this.way = this.goal = this.spot = null; this.think = 0; this.settled = false; this.moveAt = Infinity; this.role = null;
  }
  put(p) { const [i, k, x, y, z] = p; this.props.set(i, { i, k, x, y, z }); this.w.put('e' + i, this.S.propEl(k, x, y, z)); }
  drop(i) { this.props.delete(i); this.sus.delete(i); this.w.put('e' + i, null); }
  on(ev, d, now) {
    if (ev === 'hd') { for (const i of [...this.props.keys()]) this.drop(i); this.seen.clear(); this.goal = null; for (const p of d.props) this.put(p); }
    else if (ev === 's' && d.m) for (const p of d.m) {
      const b = this.bot.body, far = Math.hypot(p[2] - b.x, p[4] - b.z);
      this.put(p); this.seen.delete(p[0]);
      // Kıpırdayan eşyayı fark etme şansı iki saniyede bir denenir
      if (far < SEE && now - (this.noted.get(p[0]) ?? 0) > 2000) { this.noted.set(p[0], now); if (Math.random() < 0.22 + this.skill * 0.09) this.sus.set(p[0], now + 9000); }
      if (this.goal?.i === p[0]) this.goal = this.props.get(p[0]);
    } else if (ev === 'fx') {
      if (d.k === 'found' || d.k === 'gone') this.drop(d.i);
      else if (d.k === 'bonk') this.seen.set(d.i, Infinity);
      else if (d.k === 'miss' && this.role === 'seek') this.slowUntil = now + d.ms;
      else if (d.k === 'peep' && this.role === 'seek' && Math.hypot(d.x - this.bot.body.x, d.z - this.bot.body.z) < 16 && Math.random() < EAR[0] + this.skill * EAR[1]) {
        // Sesin geldiği yere en yakın eşyalardan biri
        const near = [...this.props.values()].filter((p) => this.seen.get(p.i) !== Infinity).map((p) => [Math.hypot(p.x - d.x, p.z - d.z), p]).filter((x) => x[0] < 3).sort((a, b) => a[0] - b[0]);
        const q = near[Math.floor(Math.random() * Math.min(3, near.length))]?.[1];
        if (q) { this.sus.set(q.i, now + 12000); this.seen.delete(q.i); }
      }
    }
  }
  /** Rakip ebeler; saklanan botun kaçması için. */
  danger() {
    const b = this.bot.body, V = this.bot.room.view; let d0 = Infinity;
    for (const p of V.players) if (p.side === 'seek') { const at = this.bot.room.at.get(p.id); if (at) d0 = Math.min(d0, Math.hypot(at[1] - b.x, at[3] - b.z)); }
    return d0;
  }
  hidePlace() {
    const { S, w } = this, b = this.bot.body, all = [...this.props.values()]; let best = null;
    for (let k = 0; k < 9; k++) {
      const p = S.freeSpot(w.map, all, 0.7, 1.5, Math.random, 25);
      if (!p) continue;
      const near = all.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 4).length, v = Math.min(near, 4) * 1.5 - p.s * 0.8 + Math.hypot(p.x, p.z) * 0.12 - Math.hypot(p.x - b.x, p.z - b.z) * 0.03 + rnd(0, 4);
      if (!best || v > best.v) best = { x: p.x, z: p.z, v };
    }
    return best;
  }
  go(to, near) { this.way = this.nav.path(this.bot.body, to, [...this.props.values()], near); this.step = 0; return !!this.way; }
  /** Yol boyunca ilerler; vardıysa true. */
  walk(inp, now) {
    const b = this.bot.body, W = this.way;
    if (!W) return true;
    while (this.step < W.length && Math.hypot(W[this.step].x - b.x, W[this.step].z - b.z) < 0.55) this.step++;
    if (this.step >= W.length) return true;
    const q = W[this.step], dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) || 1;
    inp.x = dx / d; inp.z = dz / d;
    if (!this.stuck || Math.hypot(b.x - this.stuck.x, b.z - this.stuck.z) > 0.6) this.stuck = { x: b.x, z: b.z, at: now };
    else if (now - this.stuck.at > 900) { this.stuck = null; inp.jump = true; this.goal = null; this.way = null; this.spot = null; }
    return false;
  }

  input(now, t) {
    const { S } = this, inp = { x: 0, z: 0, jump: false }, me = this.bot.me, searching = t >= S.HIDE.HIDE_S;
    if (me.side !== this.role) { this.role = me.side; this.goal = this.way = this.spot = null; this.think = now + rnd(200, 1500); }
    if (now < this.think) return inp;
    if (me.side === 'hide') {
      if (!this.spot) { this.spot = this.hidePlace(); if (!this.spot || !this.go(this.spot, 0.5)) { this.spot = null; this.think = now + 300; return inp; } this.settled = false; }
      if (!this.settled && this.walk(inp, now)) {
        this.settled = true; this.moveAt = now + rnd(25000, 90000); this.way = null;
        if (Math.random() < 0.5) this.bot.send('swap', Math.floor(Math.random() * S.PROPS.length));
      }
      if (this.settled && searching) {
        const d = this.danger();
        if (now >= this.moveAt && d > 11) this.spot = null;                                      // ortalık boşken yer değiştirir
        else if (d < 2.3 && Math.random() < 0.0015) { this.spot = null; }                         // paniğe kapılır
        else if (d > 7 && Math.random() < 0.0004) this.bot.send('taunt');
      }
      return inp;
    }
    if (!searching) return inp;
    if (!this.goal || !this.props.has(this.goal.i)) {
      const b = this.bot.body; let best = Infinity; this.goal = null;
      for (const [i, until] of this.sus) if (until < now) this.sus.delete(i);
      for (const p of this.props.values()) {
        if (p.y > 0.6 || (this.seen.get(p.i) || 0) > now) continue;
        const d = Math.hypot(p.x - b.x, p.z - b.z) - (this.sus.has(p.i) ? 14 : 0) + ((p.i * 7 + this.bot.id * 31) % 9);
        if (d < best) { best = d; this.goal = p; }
      }
      if (!this.goal || !this.go(this.goal, S.PROPS[this.goal.k].r + 1.1)) { if (this.goal) this.seen.set(this.goal.i, now + 20000); this.goal = null; this.think = now + 250; return inp; }
    }
    if (this.walk(inp, now) && this.goal) {
      const g = this.goal, b = this.bot.body, dx = g.x - b.x, dz = g.z - b.z, d = Math.hypot(dx, dz) || 1;
      if (this.aim !== g.i) { this.aim = g.i; this.aimAt = now + rnd(250, 700); this.sure = this.sus.has(g.i) || Math.random() < HUNCH[this.skill]; }
      if (Math.cos(b.ry - Math.atan2(dx, dz)) < 0.85) { inp.x = (dx / d) * 0.25; inp.z = (dz / d) * 0.25; }
      else if (now >= this.aimAt) {
        if (this.sure && now >= (this.slowUntil || 0) - 1500) this.bot.send('push');
        this.sus.delete(g.i); this.seen.set(g.i, now + 30000); this.goal = null; this.aim = null; this.think = now + rnd(150, 500);
      }
    }
    return inp;
  }
}
module.exports = { HideBot };
