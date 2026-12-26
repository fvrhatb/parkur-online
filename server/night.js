'use strict';
// Mini oyun gecesi: arka arkaya kısa oyunlar. Kimse geceden elenmez, puanlar toplanır.
// Gizli anlar (müziğin susması, ışığın yanması, renk sırası) ancak gerçekleşince gönderilir.
const RACING = 'RACING';
const r2 = (v) => Math.round(v * 100) / 100;

/** Oyunların kuralları. g: gece, t: oyunun saniyesi. score(p): büyük olan önde. */
const RULES = {
  sandalye: {
    begin(g) { g.round = 0; this.music(g, 0.6); },
    music(g, t) { g.pads = null; g.stopAt = t + 3.5 + g.rnd() * 4.5; g.say({ k: 'music', round: ++g.round }); },
    tick(g, t) {
      const { N } = g;
      if (!g.pads) {
        if (t < g.stopAt) return;
        const n = g.S.seatsFor(g.racers.length), pads = [];
        for (let k = 0; pads.length < n && k < 400; k++) { const x = r2((g.rnd() * 2 - 1) * 9.3), z = r2((g.rnd() * 2 - 1) * 9.3); if (!pads.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3 - k * 0.005)) pads.push([x, z, 0]); }
        g.pads = pads; g.till = t + 7; g.say({ k: 'seats', pads });
        return;
      }
      let new_ = false;
      for (const [i, c] of g.pads.entries()) {
        if (c[2]) continue;
        const p = g.near(c[0], c[1], N.SIT_R, (q) => !g.pads.some((o) => o[2] === q.id) && q.y < 0.6);
        if (p) { c[2] = p.id; new_ = true; g.add(p, 10 - g.pads.filter((o) => o[2]).length * 0.01); g.say({ k: 'sit', i, id: p.id }); }
      }
      if (new_ && g.pads.every((c) => c[2])) g.till = Math.min(g.till, t + 1.4);
      if (t < g.till) return;
      if (g.round >= N.CHAIRS) g.over = true; else this.music(g, t + 0.4);
    },
  },
  renk: {
    begin(g) { g.step = 0; this.show(g, 0.8); },
    show(g, t) {
      const n = g.N.SEQ[g.step], s = [];
      while (s.length < n) { const c = Math.floor(g.rnd() * 4); if (c !== s.at(-1)) s.push(c); }
      g.seq = s; g.flash = 0; g.phase = 'show'; g.at = t; for (const p of g.racers) Object.assign(p, { ok: 0, bad: false, pad: -1 });
    },
    tick(g, t) {
      const { N } = g;
      if (g.phase === 'show') {
        if (t < g.at) return;
        if (g.flash < g.seq.length) { g.say({ k: 'flash', c: g.seq[g.flash], n: ++g.flash, of: g.seq.length }); g.at = t + N.FLASH_S; return; }
        g.phase = 'play'; g.till = t + 3 + g.seq.length * 2.3; g.say({ k: 'press', till: r2(g.till) });
        for (const p of g.racers) p.pad = g.S.padAt(p.x, p.z);   // gösterim biterken üstünde duran, inip yeniden basmalı
        return;
      }
      for (const p of g.racers) {
        const c = p.y < 0.6 ? g.S.padAt(p.x, p.z) : -1;
        if (c === p.pad) continue;
        p.pad = c;
        if (c < 0 || p.bad || p.ok >= g.seq.length) continue;
        const good = g.seq[p.ok] === c;
        if (good) { p.ok++; g.add(p, 1 + (p.ok === g.seq.length ? Math.max(0, g.till - t) * 0.01 : 0)); } else p.bad = true;
        g.say({ k: 'pad', id: p.id, c, good, done: p.ok === g.seq.length });
      }
      if (t < g.till && g.racers.some((p) => !p.bad && p.ok < g.seq.length)) return;
      if (++g.step >= N.SEQ.length) g.over = true; else this.show(g, t + 1.4);
    },
  },
  bombapasi: {
    begin(g) { g.round = 0; g.bombs = []; g.at = 1.5; for (const p of g.racers) Object.assign(p, { passAt: 0, passBy: 0, heldS: 0 }); },
    deal(g, t) {
      const l = [...g.racers].sort(() => g.rnd() - 0.5), n = Math.max(1, Math.round(l.length / 4));
      g.bombs = l.slice(0, n).map((p) => p.id); g.boomAt = t + 7 + g.rnd() * 5; g.round++;
      for (const id of g.bombs) g.p(id).passAt = t;
      g.say({ k: 'hold', ids: g.bombs });
    },
    tick(g, t, dt) {
      const { N } = g;
      if (!g.bombs.length) { if (t >= g.at) this.deal(g, t); return; }
      g.bombs = g.bombs.filter((id) => g.p(id)?.racer);
      for (const [i, id] of g.bombs.entries()) {
        const p = g.p(id); g.add(p, -dt * 0.01);
        if ((t - p.passAt) * 1000 < N.PASS_MS) continue;
        const q = g.near(p.x, p.z, N.PASS, (o) => o !== p && !g.bombs.includes(o.id) && Math.abs(o.y - p.y) < 1.4 && !(p.passBy === o.id && t - p.passAt < 1.6));
        if (!q) continue;
        g.bombs[i] = q.id; q.passAt = t; q.passBy = p.id; g.room.act(p); g.say({ k: 'hold', ids: g.bombs, from: id, to: q.id });
      }
      if (t < g.boomAt && g.bombs.length) return;
      for (const id of g.bombs) { g.add(g.p(id), -10); }
      g.say({ k: 'blast', ids: g.bombs }); g.bombs = []; g.at = t + 2;
      if (g.round >= N.BOOMS) { g.over = true; }
    },
  },
  isik: {
    begin(g) { g.red = false; g.at = 2.5 + g.rnd() * 2; g.say({ k: 'light', red: false }); },
    tick(g, t) {
      const { N } = g;
      if (t >= g.at) {
        g.red = !g.red; g.at = t + (g.red ? N.RED_GRACE_S + 1.3 + g.rnd() * 1.2 : 1.8 + g.rnd() * 2.6); g.mark = false; g.redAt = t + N.RED_GRACE_S;
        g.say({ k: 'light', red: g.red });
      }
      for (const p of g.racers) {
        if (p.done) continue;
        if (p.z >= N.TRACK) { p.done = true; g.set(p, 1000 - t); g.say({ k: 'in', id: p.id, n: g.racers.filter((q) => q.done).length }); continue; }
        g.set(p, p.z);
        if (!g.red || t < g.redAt) { p.mx = null; continue; }
        if (p.mx === null || p.mx === undefined) { p.mx = p.x; p.mz = p.z; continue; }
        if (Math.hypot(p.x - p.mx, p.z - p.mz) < N.RED_MOVE) continue;
        // Kıpırdayan başa döner
        g.home(p); p.mx = p.x; p.mz = p.z; g.say({ k: 'caught', id: p.id });
      }
      if (g.racers.every((p) => p.done)) g.over = true;
    },
  },
  balon: {
    begin(g) { g.balls = []; g.fresh = 0; for (let i = 0; i < 4 + g.racers.length * 2; i++) this.blow(g, 0); },
    blow(g, t) {
      const high = g.rnd(), b = { i: ++g.fresh, x: r2((g.rnd() * 2 - 1) * 10.8), y: r2(1 + (high < 0.45 ? 0 : 0.5 + g.rnd() * 1.6)), z: r2((g.rnd() * 2 - 1) * 10.8), gold: g.rnd() < 0.12, at: r2(t + 0.5) };
      if (Math.abs(b.x) < 2.4 && Math.abs(b.z) < 2.4) b.y = r2(b.y + 1.6); else if (Math.abs(Math.abs(b.x) - 6) < 2.7 && Math.abs(Math.abs(b.z) - 5) < 2.7) b.y = r2(b.y + 1.2);
      g.balls.push(b); g.say({ k: 'balloon', b: [b.i, b.x, b.y, b.z, b.gold ? 1 : 0, b.at] });
    },
    tick(g, t) {
      for (const b of [...g.balls]) {
        if (t < b.at) continue;
        const p = g.racers.find((q) => Math.hypot(q.x - b.x, q.y + 0.85 - b.y, q.z - b.z) < g.N.POP_R);
        if (!p) continue;
        g.balls.splice(g.balls.indexOf(b), 1); const n = b.gold ? g.N.GOLD : 1; g.add(p, n); g.say({ k: 'pop', i: b.i, id: p.id, n }); this.blow(g, t);
      }
    },
  },
  spot: {
    begin(g) { g.leg = { x0: 0, z0: 0, x: 0, z: 0, t0: 0, t1: 2.5 }; g.say({ k: 'leg', leg: g.leg }); },
    tick(g, t, dt) {
      if (t >= g.leg.t1) {
        const o = g.leg; let x = 0, z = 0; for (let i = 0; i < 9; i++) { x = (g.rnd() * 2 - 1) * 8; z = (g.rnd() * 2 - 1) * 8; const d = Math.hypot(x - o.x, z - o.z); if (d > 4 && d < 13) break; }
        g.leg = { x0: o.x, z0: o.z, x: r2(x), z: r2(z), t0: r2(t), t1: r2(t + Math.hypot(x - o.x, z - o.z) / g.N.SPOT_V) }; g.say({ k: 'leg', leg: g.leg });
      }
      const c = g.S.legAt(g.leg, t), r = g.S.spotR(g.racers.length);
      for (const p of g.racers) if (Math.hypot(p.x - c.x, p.z - c.z) < r) g.add(p, dt);
    },
  },
  buz: {
    begin(g) { for (const p of g.racers) g.set(p, 1e3); },
    tick(g, t) {
      const { room } = g, now = room.now();
      // Bağlantısı susan ya da havada asılı duran düşmüş sayılır
      for (const p of [...g.racers]) {
        g.S.tilesUnder(room.map, p, t, room.world, g.under ||= []);
        if (g.under.length) p.airAt = 0; else if (!p.airAt) p.airAt = now;
        if ((!p.bot && now - p.lastAt > g.S.SILENT_MS) || (p.airAt && now - p.airAt > 2500)) this.fell(g, p, t);
      }
      if (g.racers.length <= 1) g.over = true;
    },
    fell(g, p, t) { g.set(p, t); g.out(p); },
  },
  zaman: {
    begin(g) { g.try = 0; this.next(g, 1); },
    next(g, t) { g.goal = g.try ? 5 + Math.floor(g.rnd() * 4) : 10; g.from = r2(t); g.try++; for (const p of g.racers) p.tapped = false; g.say({ k: 'clock', from: g.from, goal: g.goal, n: g.try }); },
    tick(g, t) {
      const end = g.from + g.goal, all = g.racers.every((p) => p.tapped);
      if (t < end + 2 && !(all && t > end)) return;
      if (!g.shown) { g.shown = t; for (const p of g.racers) if (!p.tapped) { p.off = 3; g.add(p, -3); } g.say({ k: 'times', list: g.racers.map((p) => [p.id, p.tapped ? r2(p.off) : null]) }); return; }
      if (t < g.shown + 2.6) return;
      g.shown = 0; if (g.try >= g.N.TRIES) g.over = true; else this.next(g, t + 0.3);
    },
    /** Zıplama anını oyuncunun kendi eşitlenmiş saati söyler; gecikme sonucu değiştirmez, büyük sapma kabul edilmez. */
    tap(g, p, at, t) {
      if (p.tapped || g.shown || !Number.isFinite(at) || t < g.from + 1) return;
      const when = Math.max(t - 0.6, Math.min(t + 0.05, at));
      p.tapped = true; p.off = Math.min(3, Math.abs(when - g.from - g.goal)); g.add(p, -p.off); g.room.act(p); g.say({ k: 'tap', id: p.id });
    },
  },
};

class Night {
  constructor(room) { this.room = room; this.S = room.S; this.N = room.S.NIGHT; this.total = new Map(); for (const p of room.alive) this.total.set(p.id, 0); }
  get racers() { return this.room.racers; }
  rnd() { return this.room.random(); }
  p(id) { return this.room.players.get(id); }
  say(d) { this.room.out.room('gm', d); if (d.k !== 'pop' && d.k !== 'balloon') this.lastSay = d; }
  add(p, v) { if (p) this.got.set(p.id, (this.got.get(p.id) || 0) + v); }
  set(p, v) { this.got.set(p.id, v); }
  near(x, z, r, ok) { let best = null; for (const q of this.racers) { const d = Math.hypot(q.x - x, q.z - z); if (d < r && ok(q)) { best = q; r = d; } } return best; }
  /** Oyuncuyu başlangıca götürür. */
  home(p) { const s = this.S.spawnPoint(this.room.ground, 0, p.spot ?? p.slot, 0); Object.assign(p, { x: s.x, y: s.y, z: s.z }); p.graceUntil = this.room.now() + 700; this.room.out.player(p.id, 'correct', s); }
  /** Bu oyunda işi biter, geceden çıkmaz. */
  out(p) { p.out = { at: this.room.now() - this.room.startAt, why: 'fall' }; p.racer = false; this.room.contact.drop(p); this.room.sync(); }

  begin() {
    this.id = this.room.map.mini; this.rule = RULES[this.id]; this.got = new Map(this.room.alive.map((p) => [p.id, 0])); this.over = false; this.started = false; this.shown = 0; this.lastSay = null;
    for (const p of this.room.alive) { p.done = false; p.out = null; p.mx = null; }
    this.at0 = 0;
  }
  tick() {
    const { room } = this, t = room.t;
    if (room.state !== RACING) return;
    if (!this.started) { this.started = true; this.at0 = t; this.rule.begin(this); }
    const dt = Math.min(0.2, t - this.at0); this.at0 = t;
    if (!this.over) this.rule.tick(this, t, dt);
  }
  fell(p) { if (this.room.state === RACING && p.racer) (this.rule.fell || (() => {})).call(this.rule, this, p, this.room.t); }
  tap(id, at) { const p = this.p(id); if (this.started && p?.racer && this.rule.tap) this.rule.tap(this, p, at, this.room.t); }
  /** İtme olağan kuralıyla işler; başlangıçtaki sırayı bozmasın diye yalnızca oyun sürerken. */
  hit() { return false; }
  left(p) { this.got?.delete(p.id); this.total.delete(p.id); }
  /** Sonradan giren izleyiciye o anki sahne. */
  tell(p) {
    if (this.room.state !== RACING || !this.started) return;
    const send = (d) => this.room.out.player(p.id, 'gm', d);
    if (this.balls && this.id === 'balon') for (const b of this.balls) send({ k: 'balloon', b: [b.i, b.x, b.y, b.z, b.gold ? 1 : 0, b.at] });
    else if (this.id === 'sandalye' && this.pads) send({ k: 'seats', pads: this.pads });
    else if (this.lastSay) send(this.lastSay);
  }

  end(manual = false) {
    const { room, S } = this, now = room.now(), list = room.alive, end = room.stage === room.plan.length - 1, last = end || list.length < room.extra.MIN;
    const pts = S.scoreGame(list.map((p) => ({ id: p.id, v: p.active ? Math.round((this.got.get(p.id) || 0) * 1000) : -1e9 })), end && room.plan.length > 1);
    for (const p of list) { const s = pts.get(p.id); if (!p.active) s.pts = 0; this.total.set(p.id, (this.total.get(p.id) || 0) + s.pts); p.shows = (p.shows || 0) + (p.active ? 1 : 0); if (!manual) p.afk = p.active ? 0 : p.afk + 1; }
    const rows = [...list].sort((a, b) => this.total.get(b.id) - this.total.get(a.id) || pts.get(a.id).rank - pts.get(b.id).rank)
      .map((p) => ({ id: p.id, name: p.name, color: p.color, time: null, passed: true, done: false, team: null, squad: null, pts: this.total.get(p.id), got: pts.get(p.id).pts, rank: pts.get(p.id).rank }));
    this.started = false; room.contact.reset();
    if (last) {
      const win = this.p(rows[0]?.id) || null;
      // Ödül gecenin sonunda, toplam sıralamaya göre bir kez verilir
      if (!manual) { const order = rows.map((r) => this.p(r.id)); for (const p of order) p.active = p.shows >= Math.ceil((room.stage + 1) / 2); room.settle(order, new Set(order.slice(0, Math.max(1, order.length >> 1))), null, true, { mode: 'night', won: win?.id, share: 1 }); }
      for (const p of list) p.shows = 0;
      room.finishShow(rows, win);
    } else { room.state = 'ROUND_END'; room.results = rows; room.endsAt = now + this.N.END_MS; room.sync(); }
    if (!manual && room.out.kick) for (const p of list) if (!p.bot && p.afk >= room.S.AFK_ROUNDS + 1) room.out.kick(p.id, 'Üst üste üç oyunda hiç oynamadığın için odadan çıkarıldın.');
  }
  view() { const { room } = this; return { k: 'night', game: room.plan[room.stage]?.game, games: room.plan.map((x) => x.game), pts: [...this.total].filter(([id]) => room.players.has(id)) }; }
}
module.exports = { Night };
