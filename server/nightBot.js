'use strict';
// Mini oyun botu: her oyunda gerçek oyuncunun gördüğünü görür, gecikerek ve arada yanılarak oynar.
const rnd = (a, b) => a + Math.random() * (b - a);
const LAG = [0.75, 0.5, 0.33], SLIP = [0.24, 0.13, 0.06], AIM = [0.75, 0.42, 0.22];

class NightBot {
  constructor(S, bot, skill) { Object.assign(this, { S, bot, skill }); }
  reset(w) { this.w = w; this.id = w.map.mini; Object.assign(this, { to: null, pads: null, seq: [], play: false, ids: [], red: false, balls: new Map(), leg: null, clock: null, wait: 0, taken: 0, off: [rnd(-1, 1), rnd(-1, 1)] }); }
  lag() { return LAG[this.skill] * rnd(0.7, 1.4); }
  on(ev, d, now, t) {
    if (ev !== 'gm') return;
    const me = this.bot.id;
    if (d.k === 'music') { this.pads = null; this.to = null; this.sat = false; }
    else if (d.k === 'seats') { this.pads = d.pads.map((p) => [...p]); this.wait = t + this.lag(); }
    else if (d.k === 'sit') { if (this.pads) this.pads[d.i][2] = d.id; if (d.id === me) this.sat = true; this.to = null; }
    else if (d.k === 'flash') { if (d.n === 1) { this.seq = []; this.play = false; } this.seq.push(Math.random() < SLIP[this.skill] * 0.6 ? (d.c + 1) % 4 : d.c); }
    else if (d.k === 'press') { this.play = true; this.step = 0; this.mid = true; this.wait = t + this.lag(); }
    else if (d.k === 'pad' && d.id === me) { this.step++; if (!d.good) this.play = false; }
    else if (d.k === 'hold') { this.ids = d.ids; if (d.to === me) this.wait = t + this.lag() * 0.6; }
    else if (d.k === 'blast') this.ids = [];
    else if (d.k === 'light') { const lag = d.red && Math.random() < SLIP[this.skill] ? 0.75 : this.lag() * 0.75; this.turn = { red: d.red, at: t + lag }; }
    else if (d.k === 'balloon') this.balls.set(d.b[0], d.b);
    else if (d.k === 'pop') { this.balls.delete(d.i); if (this.to?.i === d.i) this.to = null; }
    else if (d.k === 'leg') { this.leg = d.leg; this.off = [rnd(-1, 1), rnd(-1, 1)]; }
    else if (d.k === 'clock') { this.clock = { at: d.from + d.goal + (Math.random() + Math.random() - 1) * AIM[this.skill] }; }
  }
  others() { return [...this.bot.room.at.values()].filter((p) => p[0] !== this.bot.id).map((p) => ({ id: p[0], x: p[1], y: p[2], z: p[3] })); }
  move(inp, x, z, stop = 0.35) {
    const b = this.bot.body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
    if (d < stop) return true;
    inp.x = dx / d; inp.z = dz / d; return false;
  }
  /** Takılınca zıplar. */
  unstick(inp, now) {
    const b = this.bot.body;
    if (!inp.x && !inp.z) { this.stuck = null; return; }
    if (!this.stuck || Math.hypot(b.x - this.stuck.x, b.z - this.stuck.z) > 0.5) this.stuck = { x: b.x, z: b.z, at: now };
    else if (now - this.stuck.at > 280) { inp.jump = true; this.stuck = null; }
  }
  shovePush(now, p = 0.01) { const { bot } = this; if (Math.random() < p && now > (this.pushAt || 0) && bot.around().some((o) => o.d < 1.7 && o.front)) { this.pushAt = now + 1200; bot.send('push'); } }

  input(now, t) {
    const { S, bot } = this, b = bot.body, inp = { x: 0, z: 0, jump: false }, N = S.NIGHT, roam = () => { if (!this.goal || t > this.goal.till) this.goal = { x: rnd(-7, 7), z: rnd(-7, 7), till: t + rnd(0.8, 2.5) }; this.move(inp, this.goal.x, this.goal.z, 0.6); };
    if (this.id === 'sandalye') {
      if (!this.pads) roam();
      else if (t >= this.wait && !this.sat) {
        if (!this.to || this.pads[this.to.i][2]) { let v0 = Infinity; this.to = null; for (const [i, p] of this.pads.entries()) { if (p[2]) continue; const v = Math.hypot(p[0] - b.x, p[1] - b.z) + rnd(0, 3 - this.skill); if (v < v0) { v0 = v; this.to = { i, x: p[0], z: p[1] }; } } }
        if (this.to) this.move(inp, this.to.x, this.to.z, 0.3); else roam();
      }
    } else if (this.id === 'renk') {
      if (this.play && t >= this.wait && this.step < this.seq.length) {
        if (this.mid) { if (this.move(inp, 0, 0, 1.5)) this.mid = false; }
        else { const [x, z] = N.PADS[this.seq[this.step]]; if (this.move(inp, x, z, 0.8)) { /* düğmenin üstünde, sunucuyu bekler */ } }
      } else if (!this.play) this.move(inp, this.off[0] * 1.5, this.off[1] * 1.5, 0.5);
    } else if (this.id === 'bombapasi') {
      const mine = this.ids.includes(bot.id), all = this.others();
      if (mine) { if (t >= this.wait) { const q = all.filter((o) => !this.ids.includes(o.id)).sort((p, r) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(r.x - b.x, r.z - b.z))[0]; if (q) this.move(inp, q.x, q.z, 0.2); } }
      else {
        const h = all.filter((o) => this.ids.includes(o.id)).sort((p, r) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(r.x - b.x, r.z - b.z))[0], d = h ? Math.hypot(h.x - b.x, h.z - b.z) : 99;
        if (d < 5 + this.skill) { const a = Math.atan2(b.x - h.x, b.z - h.z), edge = Math.max(Math.abs(b.x), Math.abs(b.z)) > 9, k = edge ? Math.atan2(-b.x, -b.z) : a; const s = edge ? a + Math.sign(Math.sin(k - a) || 1) * 1.2 : a; inp.x = Math.sin(s) * 0.95; inp.z = Math.cos(s) * 0.95; } else roam();
      }
    } else if (this.id === 'isik') {
      if (this.turn && t >= this.turn.at) { this.red = this.turn.red; this.turn = null; }
      if (!this.red && b.z < N.TRACK + 0.5) { inp.z = 1; inp.x = Math.sin(t * 0.7 + bot.id) * 0.25; }
    } else if (this.id === 'balon') {
      if (!this.to || !this.balls.has(this.to.i) || t > this.to.till) {
        let v0 = Infinity; this.to = null;
        for (const [i, x, y, z, gold, at] of this.balls.values()) { if (t < at + 0.15) continue; const v = Math.hypot(x - b.x, z - b.z) + (y - 1) * 1.5 - gold * 5 + rnd(0, 4 - this.skill); if (v < v0) { v0 = v; this.to = { i, x, y, z, till: t + 3.5 }; } }
      }
      if (this.to) { const d = Math.hypot(this.to.x - b.x, this.to.z - b.z); this.move(inp, this.to.x, this.to.z, 0.15); if (d < 1.9 && this.to.y - b.y > 1.5 && Math.random() < 0.06) inp.jump = true; }
    } else if (this.id === 'spot') {
      if (this.leg) { const c = S.legAt(this.leg, t - this.lag() * 0.3), r = S.spotR(4) * (0.35 + (2 - this.skill) * 0.22); this.move(inp, c.x + this.off[0] * r, c.z + this.off[1] * r, 0.5); }
      this.shovePush(now);
    } else if (this.id === 'buz') {
      // Dıştan içe düşen halkalardan önce ortaya çekilir
      const r = t < 9 ? 5 : t < 18 ? 3.4 : t < 27 ? 1.8 : 0.5, d = Math.hypot(b.x, b.z);
      if (d > r) { inp.x = -b.x / d; inp.z = -b.z / d; } else { const a = t * 0.8 + bot.id * 1.3; this.move(inp, Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, 0.3); inp.x *= 0.7; inp.z *= 0.7; }
      this.shovePush(now, 0.02);
    } else if (this.id === 'zaman') {
      if (this.clock && t >= this.clock.at) { bot.send('tap', this.clock.at); this.clock = null; inp.jump = true; }
    }
    this.unstick(inp, now);
    return inp;
  }
}
module.exports = { NightBot };
