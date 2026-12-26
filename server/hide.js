'use strict';
// Saklambaç: roller, kılıklar, yakalama ve puan. Karar hep sunucudadır.
// Ebelere kimin nerede olduğu gönderilmez: saklananlar, gerçek eşyalarla aynı listede rastgele numarayla gider.
const RACING = 'RACING';
const r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;

class Hide {
  constructor(room) {
    this.room = room; this.quiet = true; this.total = new Map(); this.was = new Map(); this.props = [];
    for (const p of room.alive) { this.total.set(p.id, 0); this.was.set(p.id, 0); }
  }
  get H() { return this.room.S.HIDE; }
  get seekers() { return this.room.racers.filter((p) => p.role === 'seek'); }
  get hiders() { return this.room.racers.filter((p) => p.role === 'hide'); }
  /** Saklanma bitti, ebeler arıyor. */
  get searching() { return this.room.state === RACING && this.room.t >= this.H.HIDE_S; }

  /** Tur kurulurken: ebeler, kılıklar ve gerçek eşyalar. */
  begin() {
    const { room } = this, { S } = room, list = room.alive.map((p) => [this.was.get(p.id) ?? 0, room.random(), p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    const n = S.seekersFor(list.length);
    this.got = new Map(); this.opened = false;
    list.forEach((p, i) => {
      Object.assign(p, { role: i < n ? 'seek' : 'hide', first: i < n ? 'seek' : 'hide', kind: this.randomKind(), code: 0, caughtAt: null, hitAt: 0, missUntil: 0, tauntAt: 0, swapAt: 0, seen: null, catches: 0 });
      if (i < n) this.was.set(p.id, (this.was.get(p.id) ?? 0) + 1);
      this.got.set(p.id, 0);
    });
    this.props = S.layProps(room.map, room.random).map((p) => ({ ...p, x: r2(p.x), y: r1(p.y), z: r2(p.z), ry: r2(p.ry) }));
    this.renumber();
  }
  randomKind() { const { S, map, random } = this.room; return S.propAt(map.kinds[Math.floor(random() * map.kinds.length)]); }
  /** Gerçek ve sahte eşyalar tek torbadan rastgele numara alır; numaradan hangisinin oyuncu olduğu anlaşılmaz. */
  renumber() {
    const { random } = this.room, bag = Array.from({ length: 900 }, (_, i) => i + 100);
    const draw = () => bag.splice(Math.floor(random() * bag.length), 1)[0];
    for (const p of this.props) p.code = draw();
    for (const p of this.hiders) p.code = draw();
  }
  give(p, n) { this.got.set(p.id, (this.got.get(p.id) || 0) + n); this.total.set(p.id, (this.total.get(p.id) || 0) + n); }

  /** Ebenin göreceği eşya listesi: gerçekler ve saklananlar karışık. */
  fake(p) { return [p.code, p.kind, r2(p.x), r1(p.y), r2(p.z), r2(p.ry)]; }
  real(p) { return [p.code, p.k, p.x, p.y, p.z, p.ry]; }
  /** Rolüne göre eşya listesini gönderir. Saklanan, kimin hangi kılıkta olduğunu da bilir. */
  tell(p) {
    const { room } = this;
    if (room.state !== RACING) return;
    if (p.racer && p.role === 'hide') room.out.player(p.id, 'hd', { props: this.props.map((q) => this.real(q)), who: this.hiders.map((q) => [q.id, q.kind]) });
    else room.out.player(p.id, 'hd', { props: this.searching ? [...this.props.map((q) => this.real(q)), ...this.hiders.map((q) => this.fake(q))].sort((a, b) => a[0] - b[0]) : [], who: [] });
  }
  tellAll() { for (const p of this.room.players.values()) this.tell(p); }

  /** Saniyede yirmi kez giden konumlar, role göre ayrı. */
  cast(now) {
    const { room } = this, at = (p) => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.ry), p.a], all = room.racers, seek = this.seekers, m = [];
    if (room.state !== RACING) { room.out.room('s', { t: now, p: all.map(at) }); return; }
    if (this.searching) for (const q of this.hiders) { const f = this.fake(q), key = f.join(); if (key !== q.seen) { q.seen = key; m.push(f); } }
    const forSeek = { t: now, p: seek.map(at), ...(m.length && { m }) }, forHide = { t: now, p: all.map(at) };
    for (const p of room.players.values()) room.out.player(p.id, 's', p.racer && p.role === 'hide' ? forHide : forSeek);
  }

  tick(now) {
    const { room } = this, { H } = this;
    if (room.state !== RACING) return;
    if (!this.started) { this.started = true; this.tellAll(); }
    if (!this.seekers.length && this.hiders.length > 1) this.turn(this.hiders[Math.floor(room.random() * this.hiders.length)]);   // ebelerin hepsi çıktı
    if (!this.searching) return;
    if (!this.opened) {
      this.opened = true; this.renumber();
      for (const p of this.hiders) { p.peepAt = room.startAt + (H.HIDE_S + H.PEEP_S + room.random() * 3) * 1000; p.seen = this.fake(p).join(); p.stay = H.HIDE_S; }
      this.tellAll(); room.sync();
    }
    const last = room.endsAt - now < H.PEEP_S * 1000;
    for (const p of this.hiders) {
      if (now >= p.peepAt) { p.peepAt = now + (last ? H.PEEP_LAST_S : H.PEEP_S) * 1000; this.sound(p); }
    }
    this.accrue();
    if (last && !this.hurry) { this.hurry = true; for (const p of this.hiders) p.peepAt = Math.min(p.peepAt, now + room.random() * H.PEEP_LAST_S * 1000); }
  }
  /** Yakalanmadan geçen her beş saniyenin puanı. */
  accrue() {
    const { H } = this, t = Math.min(this.room.t, H.HIDE_S + H.SEEK_S) + 1e-6;
    for (const p of this.hiders) while (t >= p.stay + H.STAY_S) { p.stay += H.STAY_S; if (p.active) this.give(p, H.P_STAY); }
  }
  /** Saklananın sesi; yeri biraz bulanık gider. */
  sound(p) {
    const { room, H } = this, j = () => (room.random() * 2 - 1) * H.PEEP_JITTER;
    room.out.room('fx', { k: 'peep', x: r1(p.x + j()), y: r1(p.y), z: r1(p.z + j()) });
  }
  get over() { return this.searching && !this.hiders.length; }

  // ---- Oyuncu işlemleri ----
  /** Kılık değiştirir; kind verilmezse sıradaki. */
  swap(id, kind) {
    const { room } = this, p = room.players.get(id), now = room.now(), { kinds } = room.map, { S } = room;
    if (room.state !== RACING || !p?.racer || p.role !== 'hide' || now - p.swapAt < this.H.SWAP_MS) return;
    const i = kinds.indexOf(S.PROPS[p.kind].id), next = Number.isInteger(kind) && kinds.includes(S.PROPS[kind]?.id) ? kind : S.propAt(kinds[(i + 1) % kinds.length]);
    p.swapAt = now; p.kind = next; room.act(p);
    for (const q of room.players.values()) if (q.racer && q.role === 'hide') room.out.player(q.id, 'fx', { k: 'swap', id, kind: next });
  }
  /** Saklanan bilerek ses çıkarır. */
  taunt(id) {
    const { room } = this, p = room.players.get(id), now = room.now();
    if (!this.searching || !p?.racer || p.role !== 'hide' || now - p.tauntAt < this.H.TAUNT_MS) return;
    p.tauntAt = now; room.act(p); this.give(p, this.H.P_TAUNT);
    this.sound(p);
    room.out.player(id, 'fx', { k: 'taunt', n: this.H.P_TAUNT });
  }
  /** Ebe önündeki eşyaya vurur. */
  hit(id) {
    const { room, H } = this, { S } = room, p = room.players.get(id), now = room.now();
    if (!p?.racer || p.role !== 'seek' || !this.searching || now - p.hitAt < H.HIT_MS || now < p.missUntil) return;
    p.hitAt = now; room.act(p);
    room.out.room('fx', { k: 'push', id, to: 0 });
    const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
    let best = null, s0 = Infinity;   // yakın olan ve baktığı yönde duran önce gelir
    for (const q of [...this.props, ...this.hiders]) {
      const dx = q.x - p.x, dz = q.z - p.z, D = Math.hypot(dx, dz), d = Math.max(0, D - S.PROPS[q.k ?? q.kind].r), face = D < 0.4 ? 1 : (dx * fx + dz * fz) / D, s = d - face * 2.5;
      if (d < H.HIT_RANGE && s < s0 && Math.abs(q.y - p.y) < 1.8 && face > 0.45) { best = q; s0 = s; }
    }
    if (!best) return;
    if (best.role) { this.catch(best, p); return; }
    p.missUntil = now + H.MISS_HIT_MS; p.misses = (p.misses || 0) + 1;
    room.out.room('fx', { k: 'bonk', i: best.code });
    room.out.player(id, 'fx', { k: 'miss', ms: H.MISS_MS });
  }
  catch(q, by) {
    const { room } = this;
    this.give(by, this.H.P_CATCH); by.catches++;
    room.out.room('fx', { k: 'found', id: q.id, by: by.id, i: q.code, x: r2(q.x), y: r1(q.y), z: r2(q.z) });
    q.caughtAt = room.t;
    this.turn(q);
  }
  /** Saklanan ebe olur. */
  turn(q) {
    q.role = 'seek'; q.hitAt = this.room.now() + this.H.TURN_MS - this.H.HIT_MS;
    this.room.sync(); this.tell(q);
  }
  /** Odadan çıkan: ebelerin listesinden eşyası da kalkar. */
  left(p) { if (this.room.state === RACING && p.role === 'hide' && p.code) this.room.out.room('fx', { k: 'gone', i: p.code, id: p.id }); }
  /** Ebeler, saklanma süresi boyunca yerinden kıpırdayamaz. */
  frozen(p) { return this.room.state === RACING && p.role === 'seek' && !this.searching; }

  /** Tur bitti. manual: yetkili bitirdi, ödül yok. */
  end(manual = false) {
    const { room, H } = this, now = room.now(), left = this.hiders, list = room.alive;
    if (this.opened) this.accrue();
    for (const p of left) this.give(p, p.active ? H.P_END : 0);
    if (!left.length && this.searching) for (const p of list) if (p.first === 'seek' && p.active) this.give(p, H.P_ALL);
    const last = room.stage === room.plan.length - 1, by = (m) => (a, b) => m.get(b.id) - m.get(a.id) || (a.caughtAt ?? 1e9) * -1 + (b.caughtAt ?? 1e9);
    // Son turda ödül, üç turun toplamına göredir
    const order = [...list].sort(by(last ? this.total : this.got)), half = Math.max(1, Math.floor(order.length / 2)), passed = new Set(order.slice(0, half));
    if (!manual) { for (const p of order) p.afk = p.active ? 0 : p.afk + 1; room.settle(order, passed, null, last); }
    const rows = [...list].sort(by(this.total)).map((p) => ({ id: p.id, name: p.name, color: p.color, time: null, passed: true, done: false, team: null, squad: null, pts: this.total.get(p.id), got: this.got.get(p.id), role: p.first, safe: p.role === 'hide', catches: p.catches }));
    this.started = this.opened = this.hurry = false;
    if (last) room.finishShow(rows, list.find((p) => p.id === rows[0]?.id) || null);
    else { room.state = 'ROUND_END'; room.results = rows; room.endsAt = now + room.S.ROUND_END_MS + 2000; room.sync(); }
    if (!manual && room.out.kick) for (const p of order) if (!p.bot && p.afk >= room.S.AFK_ROUNDS) room.out.kick(p.id, 'Üst üste iki turda hiç oynamadığın için odadan çıkarıldın.');
  }
  view() {
    const { room } = this;
    return { left: this.hiders.length, open: this.searching, from: room.startAt + this.H.HIDE_S * 1000, pts: [...this.total].filter(([id]) => room.players.has(id)), who: room.state === 'ROUND_END' || room.state === 'FINISHED' ? room.alive.filter((p) => p.role === 'hide').map((p) => [p.id, p.kind, p.code]) : null };
  }
}
module.exports = { Hide };
