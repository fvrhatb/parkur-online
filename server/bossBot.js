'use strict';
// Patron savaşı botu: yerdeki işaretlerden kaçar, bombayı taşır, zayıf nokta açılınca atar.
const REACT = [0.65, 0.42, 0.25], MISS = [0.2, 0.1, 0.04];   // saldırıyı fark etme süresi ve hiç fark etmeme olasılığı (beceriye göre)
const DIRS = [[0, 0], ...Array.from({ length: 12 }, (_, i) => [Math.sin((i * Math.PI) / 6), Math.cos((i * Math.PI) / 6)])];

class BossBot {
  constructor(S, bot, skill) { Object.assign(this, { S, bot, skill }); }
  reset(w) { this.w = w; Object.assign(this, { b: this.S.BOSSES[w.map.boss], atks: [], bombs: new Map(), openTo: 0, jump: null, mine: 0, down: 0, next: 0, last: { x: 0, z: 0 }, hopAt: 0, el: null, at: 0 }); this.stand(0); }
  /** Patronun gövdesi: havadayken yoktur. */
  stand(t) {
    const p = this.S.bossAt(this.b.at, this.jump, t), key = p.air ? '-' : p.x.toFixed(2) + p.z.toFixed(2);
    this.pos = p;
    if (key !== this.el) { this.el = key; this.w.put('boss', p.air ? null : this.S.bossEl(this.b, p.x, p.z)); }
  }
  /** Dalganın geleceği sıçramadan bellidir; öbürleri işareti çıkınca görülür. */
  see(a, i, l) { if (Math.random() < MISS[this.skill]) return; this.atks.push({ ...a, from: (a.k === 'ring' ? l[0].w : a.w) + REACT[this.skill] * (0.7 + Math.random() * 0.6) }); }
  bomb([i, x, z, by, at]) { this.bombs.set(i, { i, x, z, by, at }); if (by === this.bot.id) this.mine = i; }
  on(ev, d) {
    if (ev !== 'gm') return;
    if (d.k === 'all') { this.atks = []; d.atks.forEach((a, i, l) => this.see(a, i, l)); this.jump = d.jump; this.openTo = d.open; this.bombs.clear(); this.mine = 0; d.bombs.forEach((b) => this.bomb(b)); }
    else if (d.k === 'atk') { d.list.forEach((a, i, l) => this.see(a, i, l)); if (d.jump) this.jump = d.jump; }
    else if (d.k === 'open') { this.openTo = d.to; this.throwAt = 0; }
    else if (d.k === 'bomb') { if (this.mine === d.b[0]) this.mine = 0; this.bomb(d.b); }
    else if (d.k === 'take') { const b = this.bombs.get(d.i); if (b) b.by = d.id; if (d.id === this.bot.id) { this.mine = d.i; this.hold = Math.random() < 0.55 + this.skill * 0.15; } }
    else if (d.k === 'throw') { const b = this.bombs.get(d.i); if (b) b.by = -1; if (d.id === this.bot.id) this.mine = 0; }
    else if (d.k === 'boom') this.bombs.delete(d.i);
    else if (d.k === 'down') { if (d.id === this.bot.id) { this.down = d.to; this.mine = 0; } }
  }
  pull(t, b) { [b.pullX, b.pullZ] = this.S.shove(this.live || [], t, b.x, b.z); }

  goal(t) {
    const b = this.bot.body, { pos } = this, dx = pos.x - b.x, dz = pos.z - b.z, d = Math.hypot(dx, dz) || 1, open = t < this.openTo;
    if (this.mine) {
      const near = this.b.r + 5.5, far = this.b.r + (open || !this.hold ? 7.5 : 9);
      if (d > far) return { x: pos.x - (dx / d) * near, z: pos.z - (dz / d) * near, fire: false };
      return { x: b.x, z: b.z, face: [dx / d, dz / d], fire: open || !this.hold };
    }
    let best = null, v0 = Infinity;
    for (const o of this.bombs.values()) {
      if (o.by) continue;
      // Hepsi aynı bombaya koşmasın
      const v = Math.hypot(o.x - b.x, o.z - b.z) + ((o.i * 7 + this.bot.id * 5) % 6);
      if (v < v0) { v0 = v; best = o; }
    }
    if (best) return { x: best.x, z: best.z, bomb: best };
    const a = this.bot.id * 2.4; return { x: Math.max(-12, Math.min(12, pos.x + Math.sin(a) * 9)), z: Math.max(-12, Math.min(9, pos.z * 0.3 + Math.cos(a) * 9)) };
  }
  input(now, t) {
    const { S } = this, bot = this.bot, b = bot.body, inp = { x: 0, z: 0, jump: false };
    this.live = this.atks = this.atks.filter((a) => t < a.e + 0.1);
    if (this.t0 !== t) { this.t0 = t; this.stand(t); }
    if (t < this.down) return inp;
    if (t >= this.next || t < this.next - 1) { this.next = t + 0.1; this.decide(t, now); }
    inp.x = this.last.x; inp.z = this.last.z; inp.jump = this.hop; this.hop = false;
    return inp;
  }
  decide(t, now) {
    const { S, bot } = this, b = bot.body, g = this.goal(t), sp = S.RUN_SPEED * b.slow, see = this.atks.filter((a) => t >= a.from), R = S.BOSS.ARENA - 0.7;
    if (g.bomb && Math.hypot(g.x - b.x, g.z - b.z) < S.BOSS.TAKE - 0.3 && t >= g.bomb.at && now - this.at > 250) { this.at = now; bot.send('grab', true); bot.send('grab', false); }
    if (g.fire && Math.cos(b.ry - Math.atan2(g.face[0], g.face[1])) > 0.9 && now - this.at > 200) { this.at = now + 200; bot.send('push'); }
    let best = Infinity, pick = DIRS[0], hop = false;
    const jumps = b.grounded && see.some((a) => a.k === 'ring' || a.k === 'arms' || a.k === 'tiles') ? 2 : 1;
    for (let j = 0; j < jumps; j++) for (const D of DIRS) {
      let x = b.x, z = b.z, cost = j * 0.4;
      for (let s = 1; s <= 13; s++) {
        const dt = 0.1, tt = t + s * dt, ox = x, oz = z, [px, pz] = S.shove(see, tt, x, z);
        x = Math.max(-R, Math.min(R, x + (D[0] * sp + px) * dt)); z = Math.max(-R, Math.min(R, z + (D[1] * sp + pz) * dt));
        const high = (h) => (j ? Math.max(0, 10 * h - 13 * h * h) : b.grounded ? 0 : Math.max(0, b.y + b.vy * h - 13 * h * h)), y = high(s * dt), y1 = high((s - 0.5) * dt), mx = (x + ox) / 2, mz = (z + oz) / 2;
        // Vuruştan az önce orada olmak da tehlikelidir
        for (const a of see) if (S.danger(a, tt, x, y - (y ? 0.12 : 0), z) || S.danger(a, tt - 0.05, mx, y1 - (y1 ? 0.12 : 0), mz) || (a.k !== 'ring' && a.k !== 'arms' && S.danger(a, tt + 0.12, x, y, z))) cost += 60 / (1 + s * 0.15);
        const bd = Math.hypot(x - this.pos.x, z - this.pos.z); if (!this.pos.air && bd < this.b.r + 0.7) cost += 1.5;
        if (s === 6) cost += Math.hypot(g.x - x, g.z - z) * 1.2;
      }
      if (cost < best) { best = cost; pick = D; hop = !!j; }
    }
    if (pick === DIRS[0] && g.face && Math.cos(b.ry - Math.atan2(g.face[0], g.face[1])) < 0.93) pick = [g.face[0] * 0.2, g.face[1] * 0.2];
    this.last = { x: pick[0], z: pick[1] }; this.hop = hop;
  }
}
module.exports = { BossBot };
