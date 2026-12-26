'use strict';
// Takım oyunlarının kuralları: takım kurma, skor, top ve yumurtalar. Kararlar sunucudadır.
const { halve } = require('./squads');
const STUN = 3, DIVE = 4, TUMBLE = 6;
const GOLDEN_MS = 20000, WIN_GOALS = 5, KICKOFF_MS = 1600;
const TAKE = 1.9, LOOSE_MS = 700;   // yumurtaya uzanma, düşen yumurtanın alınamadığı süre
const BRUSH = 0.3, SPLASH = 1.5;   // boyanın yarıçapı: koşarken ve dalarken
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Oyuncuları iki takıma böler; sonuç: oyuncu -> 0 ya da 1.
 * Grup arkadaşları (unit) ve takım seçenler (want) olabildiğince korunur, sayılar eşitlenir.
 */
function split(list, unit = () => null, random = Math.random) {
  const units = new Map(), side = new Map(), n = [0, 0], half = Math.ceil(list.length / 2);
  for (const p of list) { const u = p.bot ? null : unit(p), k = u ?? p; if (!units.has(k)) units.set(k, []); units.get(k).push(p); }
  const put = (p, t) => { side.set(p, t); n[t]++; };
  // Büyük gruplar önce, botlar en son: botlar yalnızca boşluğu doldurur
  const order = [...units.values()].map((ps) => ({ ps, k: ps.length * 10 - (ps[0].bot ? 5 : 0) + random() })).sort((a, b) => b.k - a.k).map((x) => x.ps);
  for (const ps of order.filter((x) => x.some((p) => p.want === 0 || p.want === 1))) for (const p of ps) { const t = p.want ?? ps.find((q) => q.want != null).want; put(p, n[t] < half ? t : 1 - t); }
  for (const ps of order) {
    if (side.has(ps[0])) continue;
    const t = n[0] === n[1] ? (random() < 0.5 ? 0 : 1) : n[0] < n[1] ? 0 : 1;
    for (const p of ps) put(p, n[t] < half ? t : 1 - t);
  }
  return side;
}

/**
 * Topu dt kadar ilerletir; oyuncuların hızı gelen konumlardan bulunur. hold: santra beklenirken top durur.
 * onHit(id): topa değen. Gol olursa topun çıktığı ucu (-1 ya da 1) döndürür, yoksa 0.
 */
function roll(room, ball, field, dt, hold, onHit) {
  const n = Math.max(1, Math.round(dt * 60)), h = dt / n, hits = [];
  const who = room.racers.map((p) => {
    const o = p.seen || p, rx0 = (p.x - o.x) / dt, rz0 = (p.z - o.z) / dt, sp = Math.hypot(rx0, rz0), k = sp > 40 ? 0 : sp > 14 ? 14 / sp : 1, rx = rx0 * k, rz = rz0 * k;   // doğma ve düzeltme sıçraması vuruş sayılmaz
    // Konumlar düzensiz aralıkla gelir; hız son iki adımın ortalamasıdır
    const vx = (rx + (o.vx ?? rx)) / 2, vz = (rz + (o.vz ?? rz)) / 2;
    p.seen = { x: p.x, z: p.z, vx: rx, vz: rz };
    return { id: p.id, p, y: p.y, x: sp > 40 ? p.x : o.x, z: sp > 40 ? p.z : o.z, vx: k && vx, vz: k && vz, dive: p.a === DIVE };
  });
  if (hold) return 0;
  for (let i = 0; i < n; i++) {
    for (const w of who) { w.x += w.vx * h; w.z += w.vz * h; }
    hits.length = 0;
    const out = room.S.stepBall(ball, field, h, who, hits);
    for (const id of hits) onHit(id);
    if (out) return out;
  }
  return 0;
}

class Teams {
  constructor(room) {
    this.room = room; this.kind = room.map.team;
    this.score = [0, 0]; this.golden = false; this.last = -1; this.eggs = null; this.ball = null; this.at = 0; this.scoredAt = 0;
  }
  get S() { return this.room.S; }
  side(t) { return this.room.racers.filter((p) => p.team === t); }

  /** Tur kurulurken: takımlar ve başlangıç yerleri. */
  form(list) {
    // Takım şovunda arkadaşlar her zaman aynı tarafta kalır
    const { room } = this, h = room.squads && halve(list, room.random), side = h ? new Map(list.map((p) => [p, h.side.get(p.squad)])) : split(list, (p) => (p.member ? room.partyOf?.(p.member.id) : null) ?? null, room.random), n = [0, 0];
    for (const p of list) { p.team = side.get(p); p.spot = p.team + 2 * n[p.team]++; }
    this.size = n;
    // Tek sayıda kişide eksik takım bir puan önde başlar (kuyrukta bir kuyruk)
    if (n[0] && n[1] && n[0] !== n[1] && this.kind === 'ball') this.score[n[0] < n[1] ? 0 : 1] = 1;
    if (this.kind === 'ball') this.ball = this.S.newBall();
    if (this.kind === 'paint') {
      const { paint: P } = room.map;
      this.cells = new Array(P.nx * P.nz).fill(-1); this.fresh = new Map();
      // Eksik takımın fırçası, bir kişinin açığını kapatacak kadar geniştir
      const wide = (a, b) => (a && a < b ? Math.min(1, ((2 * BRUSH + P.size) * (b / a) - P.size) / 2) : BRUSH);
      this.brush = [wide(n[0], n[1]), wide(n[1], n[0])];
    }
    if (this.kind === 'egg') {
      const count = Math.max(5, Math.min(12, list.length + 1)), less = n[0] !== n[1] && n[0] && n[1] ? (n[0] < n[1] ? 0 : 1) : -1;
      this.eggs = Array.from({ length: count }, (_, i) => ({ by: 0, nest: -1, freeAt: 0, ...this.middle(i, count) }));
      if (less >= 0) this.lay(this.eggs[0], less);
      this.count();
    }
  }
  middle(i, n) { const a = (i / n) * 2 * Math.PI, r = i % 2 ? 2.6 : 1.3; return { x: Math.sin(a) * r, y: 0, z: Math.cos(a) * r }; }
  /** Tur başlarken kuyruklar: iki takıma eşit, eksik takıma bir fazla. */
  dealTails() {
    const c = this.room.contact, now = this.room.now(), a = this.side(0), b = this.side(1), k = Math.max(1, Math.ceil(Math.min(a.length, b.length) / 2));
    c.tails.clear();
    for (const [mine, other] of [[a, b], [b, a]]) for (const p of mine.sort(() => this.room.random() - 0.5).slice(0, k + (mine.length < other.length ? 1 : 0))) { c.tails.add(p.id); p.tailAt = now; }
    this.count();
  }
  count() {
    if (this.kind === 'paint') this.score = [0, 1].map((t) => this.cells.reduce((a, c) => a + (c === t), 0));
    if (this.kind === 'egg') this.score = [0, 1].map((t) => this.eggs.filter((e) => e.nest === t).length);
    if (this.kind === 'tail') this.score = [0, 1].map((t) => this.side(t).filter((p) => this.room.contact.tails.has(p.id)).length);
  }
  /** Skoru etkileyen her değişiklik. ev: ekranda gösterilecek olay. */
  tell(ev = null) { this.count(); this.room.out.room('tm', { ...this.view(), ev }); }
  view() {
    return {
      kind: this.kind, score: this.score, golden: this.golden, size: this.size,
      cells: this.cells && this.cells.map((c) => (c < 0 ? '.' : c)).join(''),
      eggs: this.eggs && this.eggs.map((e) => [r2(e.x), r2(e.y), r2(e.z), e.by, e.nest]),
    };
  }

  // ---- Yumurta ----
  lay(e, t) {
    const N = this.room.map.nest, used = new Set(this.eggs.filter((x) => x !== e && x.nest === t).map((x) => x.at));
    let at = 0;
    while (used.has(at)) at++;
    Object.assign(e, { by: 0, nest: t, at, x: ((at % 6) - 2.5) * 1.5, y: 0, z: (t ? 1 : -1) * (N.z + (Math.floor(at / 6) - 0.5) * 1.6) });
  }
  eggOf(p) { return this.eggs?.find((e) => e.by === p.id) || null; }
  /** Tut düğmesi: yakındaki yumurtayı alır. Aldıysa ya da taşıyorsa true. */
  take(p) {
    if (this.kind !== 'egg') return false;
    if (this.eggOf(p)) return true;
    const now = this.room.now();
    let best = null, d0 = TAKE;
    for (const e of this.eggs) {
      if (e.by || e.nest === p.team || now < e.freeAt) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < d0 && Math.abs(e.y - p.y) < 1.8) { best = e; d0 = d; }
    }
    if (!best) return false;
    const stolen = best.nest >= 0;
    Object.assign(best, { by: p.id, nest: -1 });
    p.grabOn = false;
    this.room.act(p); this.last = p.team;
    this.tell({ k: stolen ? 'steal' : 'take', id: p.id });
    return true;
  }
  /** İtilen, tutulan, savrulan ya da düşen yumurtayı elinden kaçırır. */
  spill(p, lost = false) {
    const e = this.eggs && this.eggOf(p);
    if (!e) return;
    const i = this.eggs.indexOf(e);
    Object.assign(e, { by: 0, freeAt: this.room.now() + LOOSE_MS }, lost || Math.abs(p.x) > 11 || Math.abs(p.z) > 16 || p.y < -0.5 ? this.middle(i, this.eggs.length) : { x: p.x, y: 0, z: p.z });
    this.tell({ k: 'spill', id: p.id });
  }

  // ---- Boya ----
  /** Yerdeki herkes bastığı kareyi boyar; dalan daha geniş boyar. Değişenler tek yayında gider. */
  spread() {
    const { room, S } = this, under = this.under ||= [], out = [];
    for (const p of room.racers) {
      if (p.y > 1.7 || p.y < -0.4 || p.a === STUN || p.a === TUMBLE) continue;
      if (p.a !== DIVE && p.y > 0.35 && p.y < 0.75) continue;   // havada
      for (const c of S.paintUnder(room.map, p.x, p.z, p.a === DIVE ? SPLASH : this.brush[p.team], under)) {
        if (this.cells[c] === p.team) continue;
        this.cells[c] = p.team; p.pts++; this.last = p.team;
        out.push(c * 2 + p.team);
      }
    }
    if (!out.length) return;
    this.count();
    room.out.room('paint', { c: out, score: this.score });
  }

  // ---- Akış ----
  /** Oyuncu düştü ya da çıktı. */
  drop(p) { this.spill(p, true); }
  tick(now) {
    const { room } = this, dt = Math.min(0.2, (now - (this.at || now)) / 1000);
    this.at = now;
    if (this.kind === 'egg') {
      const N = room.map.nest;
      for (const e of this.eggs) {
        const p = e.by && room.players.get(e.by);
        if (!e.by) continue;
        if (!p || !p.racer) { Object.assign(e, { by: 0 }, this.middle(this.eggs.indexOf(e), this.eggs.length)); this.tell(); continue; }
        if (p.a === STUN || p.a === TUMBLE) { this.spill(p); continue; }
        e.x = p.x; e.y = p.y; e.z = p.z;
        if (Math.abs(p.x) < N.hx && Math.abs(p.z - (p.team ? N.z : -N.z)) < N.hz && p.y < 1.5) {
          this.lay(e, p.team); p.eggs++; p.pts += 2; this.last = p.team;
          this.tell({ k: 'lay', id: p.id });
        }
      }
    }
    if (this.kind === 'paint') this.spread();
    if (this.kind === 'ball' && dt > 0) this.roll(now, dt);
  }
  roll(now, dt) {
    const { room, ball } = this;
    const out = roll(room, ball, room.map.field, dt, now < this.scoredAt + KICKOFF_MS, (id) => {
      const p = room.players.get(id);
      if (p) { this.last = p.team; (this.touch ||= [0, 0])[p.team] = id; room.act(p); }
    });
    if (!out) return;
    const t = out > 0 ? 0 : 1, by = room.players.get(this.touch?.[t]), own = this.last !== t;
    this.score[t]++; this.scoredAt = now;
    if (by && !own) { by.goals++; by.pts += 3; }
    this.touch = null;
    Object.assign(ball, this.S.newBall());
    this.tell({ k: 'goal', team: t, id: by && !own ? by.id : 0 });
  }

  /** Tur bitti mi? Beraberlikte bir kez altın gol süresi açar. */
  over(now) {
    const { room } = this, [a, b] = this.score;
    if (this.size[0] && this.size[1] && (!this.side(0).length || !this.side(1).length)) return true;
    if (this.kind === 'ball' && Math.max(a, b) >= WIN_GOALS) return true;
    if (this.golden && a !== b) return true;
    if (now < room.endsAt) return false;
    if (a !== b || this.golden || room.practice) return true;
    this.golden = true; room.endsAt = now + GOLDEN_MS;
    this.tell({ k: 'golden' });
    room.sync();
    return false;
  }
  winner() {
    const [a, b] = this.score, A = this.side(0).length, B = this.side(1).length;
    if (!A || !B) return A ? 0 : 1;
    if (a !== b) return a > b ? 0 : 1;
    return this.last >= 0 ? this.last : this.room.random() < 0.5 ? 0 : 1;
  }
}
module.exports = { roll, Teams, split };
