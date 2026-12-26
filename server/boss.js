'use strict';
// Patron savaşı: patronun canı ve saldırıları, bombalar, takımın ortak canı. Karar hep sunucudadır.
const RACING = 'RACING';
const r2 = (v) => Math.round(v * 100) / 100;

class Boss {
  constructor(room) { this.room = room; this.quiet = true; this.done = new Map(); for (const p of room.alive) this.done.set(p.id, { dmg: 0, downs: 0 }); }
  get B() { return this.room.S.BOSS; }
  get t() { return this.room.t; }
  tally(p) { if (!this.done.has(p.id)) this.done.set(p.id, { dmg: 0, downs: 0 }); return this.done.get(p.id); }

  begin() {
    const { room, B } = this, { S } = room, n = room.alive.length;
    this.b = S.BOSSES[room.map.boss]; this.n = n;
    this.full = this.hp = S.bossHp(this.b, n); this.lives = this.life0 = S.bossLives(this.b, n);
    Object.assign(this, { atks: [], jump: null, openTo: 0, nextAt: B.START_S, count: 0, bombs: [], fly: [], seq: 0, dropAt: 1, won: null, last: '' });
    room.alive.forEach((p) => { p.downTo = 0; p.safeTo = 0; p.mt = 0; p.bomb = null; });
  }
  get phase() { return this.room.S.phaseOf(this.hp, this.full); }
  at(t = this.t) { return this.room.S.bossAt(this.b.at, this.jump, t); }
  get open() { return this.t < this.openTo; }
  get over() { return this.won !== null; }
  say(d) { this.room.out.room('gm', d); }
  /** Odaya giren ya da geri dönen için tam durum. */
  tell(p) { if (this.room.state === RACING) this.room.out.player(p.id, 'gm', this.full_()); }
  full_() { return { k: 'all', hp: this.hp, max: this.full, lives: this.lives, open: this.openTo, atks: this.atks, jump: this.jump, bombs: this.bombs.map((b) => this.bombRow(b)), down: this.room.racers.filter((p) => this.t < p.downTo).map((p) => [p.id, p.downTo]) }; }
  bombRow(b) { return [b.i, r2(b.x), r2(b.z), b.by, b.at]; }

  tick() {
    const { room, B } = this, { t } = this;
    if (room.state !== RACING || this.over) return;
    if (!this.started) { this.started = true; this.say(this.full_()); }
    this.land(t); this.attack(t); this.drop(t);
    for (const p of room.racers) {
      if (p.downTo && t >= p.downTo) { p.downTo = 0; p.safeTo = t + B.SAFE_S; this.say({ k: 'up', id: p.id, safe: p.safeTo }); }
      else if (!p.downTo && t >= p.safeTo && this.atks.some((a) => room.S.danger(a, this.when(p, t), p.x, p.y, p.z))) this.hurt(p, t);
      if (this.over) return;
    }
  }
  /** Oyuncunun son konumunu bildirdiği an: kendi ekranında gördüğüne göre vurulur. */
  when(p, t) { return Math.max(t - 0.35, Math.min(t, p.mt || t)); }
  attack(t) {
    const { room, b, B } = this, { S } = room, ph = this.phase;
    this.atks = this.atks.filter((a) => t < a.e + 0.1);
    if (this.open) return;
    if (this.openTo) { this.openTo = 0; this.nextAt = t + b.gap[ph]; this.say({ k: 'open', to: 0 }); return; }   // toparlandı
    if (t < this.nextAt) return;
    if (this.count >= b.count[ph]) { this.count = 0; this.openTo = t + b.open[ph]; this.say({ k: 'open', to: this.openTo }); return; }
    const list = b.attacks[ph], pick = list.length > 1 ? list.filter((k) => k !== this.last) : list, kind = pick[Math.floor(room.random() * pick.length)], at = this.at(t);
    const up = room.racers.filter((p) => !p.downTo), targets = (up.length ? up : room.racers).map((p) => ({ x: p.x, z: p.z })).sort(() => room.random() - 0.5);
    // Tek başına oynayana daha uzun uyarı verilir
    const a = S.makeAttack(kind, { b, at, t, warn: b.warn[ph] * (this.n === 1 ? 1.15 : 1), phase: ph, targets, random: room.random });
    for (const x of a.list) { x.i = ++this.seq; for (const k of Object.keys(x)) if (typeof x[k] === 'number') x[k] = Math.round(x[k] * 1000) / 1000; }
    this.last = kind; this.count++; this.atks.push(...a.list); if (a.jump) this.jump = a.jump;
    this.nextAt = a.end + b.gap[ph];
    this.say({ k: 'atk', kind, list: a.list, jump: a.jump });
  }

  // ---- Bombalar ----
  drop(t) {
    const { room } = this, [most, every] = room.S.bombsFor(this.n);
    if (t < this.dropAt || this.bombs.length >= most) { if (this.bombs.length >= most) this.dropAt = t + every; return; }
    this.dropAt = t + every;
    const at = this.at(t), R = this.B.ARENA - 2; let x = 0, z = 0;
    for (let k = 0; k < 12; k++) { x = (room.random() * 2 - 1) * R; z = (room.random() * 2 - 1) * R; if (Math.hypot(x - at.x, z - at.z) > this.b.r + 2.5 && !this.bombs.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) break; }
    const b = { i: ++this.seq, x, z, by: 0, at: r2(t + 0.9) };   // gökten iner, o ana dek alınamaz
    this.bombs.push(b); this.say({ k: 'bomb', b: this.bombRow(b) });
  }
  /** Tutma tuşu: yakındaki bombayı alır. */
  take(p) {
    const { room, B, t } = this;
    if (p.bomb || p.downTo || this.over) return false;
    let best = null, d0 = B.TAKE;
    for (const b of this.bombs) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (!b.by && t >= b.at && p.y < 1.6 && d < d0) { best = b; d0 = d; } }
    if (!best) return false;
    best.by = p.id; p.bomb = best; p.grabOn = false; room.act(p);
    this.say({ k: 'take', id: p.id, i: best.i });
    return true;
  }
  /** Elindeki bombayı yere bırakır. */
  spill(p) {
    const b = p.bomb; if (!b) return;
    p.bomb = null; b.by = 0; const m = this.B.ARENA - 1; b.x = Math.max(-m, Math.min(m, p.x)); b.z = Math.max(-m, Math.min(m, p.z)); b.at = r2(this.t + 0.3);
    if (this.room.state === RACING) this.say({ k: 'bomb', b: this.bombRow(b) });
  }
  /** İtme tuşu: bomba fırlatır. Patrona yeterince dönükse kendisi ona yönelir. */
  hit(id) {
    const { room, B, t } = this, p = room.players.get(id), b = p?.bomb;
    if (!p?.racer || !b || p.downTo || this.over) return;
    room.act(p); p.bomb = null;
    const at = this.at(t + B.FLY_S), dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1, fx = Math.sin(p.ry), fz = Math.cos(p.ry), good = !at.air && d - this.b.r < B.THROW && (dx * fx + dz * fz) / d > 0.6;
    const m = B.ARENA - 1, to = good ? { x: at.x - (dx / d) * this.b.r, z: at.z - (dz / d) * this.b.r } : { x: Math.max(-m, Math.min(m, p.x + fx * 7)), z: Math.max(-m, Math.min(m, p.z + fz * 7)) };
    this.fly.push({ b, t: t + B.FLY_S, by: p.id, good, x: to.x, z: to.z });
    this.say({ k: 'throw', id, i: b.i, x: r2(p.x), y: r2(p.y + 1.6), z: r2(p.z), tx: r2(to.x), tz: r2(to.z), t: r2(t), good });
  }
  land(t) {
    if (!this.fly.length) return;
    for (const f of this.fly.filter((x) => t >= x.t)) {
      if (!f.good) { Object.assign(f.b, { by: 0, x: f.x, z: f.z, at: r2(t) }); this.say({ k: 'bomb', b: this.bombRow(f.b) }); continue; }
      this.bombs.splice(this.bombs.indexOf(f.b), 1);
      const open = t < this.openTo, n = Math.min(this.hp, open ? this.B.HIT_OPEN : this.B.HIT_SHUT), was = this.phase, p = this.room.players.get(f.by);
      this.hp -= n; if (p) this.tally(p).dmg += n;
      this.say({ k: 'boom', id: f.by, i: f.b.i, x: r2(f.x), z: r2(f.z), n, open, hp: this.hp, phase: this.phase > was ? this.phase : 0 });
      if (this.hp <= 0) { this.won = true; break; }
    }
    this.fly = this.fly.filter((x) => t < x.t);
  }
  hurt(p, t) {
    this.spill(p); this.lives--; this.tally(p).downs++;
    p.downTo = r2(t + this.B.DOWN_S);
    this.say({ k: 'down', id: p.id, to: p.downTo, lives: this.lives });
    if (this.lives <= 0) this.won = false;
  }
  /** Yerde yatan kıpırdayamaz. */
  frozen(p) { return this.room.state === RACING && !!p.downTo; }
  left(p) { this.spill(p); }

  /** manual: yetkili bitirdi, ödül yok. */
  end(manual = false) {
    const { room } = this, won = this.won === true && !manual, list = room.alive, v = (p) => { const d = this.tally(p); return d.dmg * 10 - d.downs; };
    const order = [...list].sort((a, b) => v(b) - v(a));
    this.won = won;
    for (const p of order) { if (!manual) p.afk = p.active ? 0 : p.afk + 1; if (won && !p.bot) { p.wins++; p.beat = Math.max(p.beat || 0, room.map.boss + 1); } p.bomb = null; }
    // Birlikte kazanılır: herkesin ödülü aynıdır
    if (!manual) room.settle(order, new Set(won ? order : []), null, true, { mode: 'boss', level: room.map.boss, won, share: won ? 1 : (this.full - this.hp) / this.full });
    this.started = false;
    room.finishShow(order.map((p) => ({ id: p.id, name: p.name, color: p.color, time: null, passed: won, done: false, team: null, squad: null, dmg: this.tally(p).dmg, downs: this.tally(p).downs })), null);
  }
  view() {
    const { room } = this;
    return { k: 'boss', boss: room.map.boss, hp: this.hp, max: this.full, lives: this.lives, life0: this.life0, won: room.state === 'FINISHED' ? this.won === true : null, secs: room.state === 'FINISHED' ? Math.round((room.startAt && this.t) || 0) : 0 };
  }
}
module.exports = { Boss };
