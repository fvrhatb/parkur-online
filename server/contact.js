'use strict';
// Oyuncuların birbirine yaptıkları: tutma, kuyruk kapma, tacı tutma, ifade ve hazır mesaj.
// Kararların tamamı sunucudadır; istemci yalnızca düğmeyi bildirir.

const STUN = 3, TUMBLE = 6;   // istemci hareket kodları

class Contact {
  constructor(room) {
    this.room = room;
    this.tails = new Set();
  }
  /** Bu odada geçerli tutma ayarı; kapalıysa null. */
  get rule() { return this.room.S.GRABS[this.room.opts.grab]; }
  get playing() { const s = this.room.state; return !(this.room.game && s === 'RACING') && (s === 'LOBBY' || s === 'RACING' || s === 'FINISHED'); }

  /** Tur ya da harita değişince herkes serbesttir. */
  reset() {
    this.tails.clear(); this.crownFree = 0; this.booms = 0; this.dealt = false;
    for (const p of this.room.players.values()) this.fresh(p);
  }
  fresh(p) { Object.assign(p, { grabOn: false, grip: null, heldBy: 0, freeAt: 0, shield: 0, cutAt: 0, tailAt: 0, tailMs: 0, bombBy: 0 }); }

  // ---- Tutma ----
  grab(id, on) {
    const p = this.room.players.get(id);
    if (!p || !p.racer) return;
    if (on !== true) { p.grabOn = false; this.release(p); return; }
    if (p.grabOn) return;
    p.grabOn = true;
    this.reach(p);
  }
  /** Düğme basılıyken her adımda çağrılır; önüne biri gelince yakalar. */
  reach(p) {
    const { room } = this, { S } = room, now = room.now();
    if (room.game && room.state === 'RACING') { if (p.grabOn && p.racer) room.game.take?.(p); return; }
    if (!p.grabOn || p.grip || p.heldBy || !p.racer || p.finish !== null || !this.playing || p.a === STUN || p.a === TUMBLE) return;
    const racing = room.state === 'RACING';
    if (racing && room.map.flying && !room.racers.some((o) => o.finish !== null) && S.crownInReach(room.map, room.t, p, 0.35)) {
      room.act(p);
      p.crown = true;
      p.finish = now - room.startAt;
      p.grabOn = false;
      room.out.room('fx', { k: 'crown', id: p.id });
      room.sync();
      return;
    }
    if (racing && room.teams?.take(p)) return;
    const thief = racing && room.map.tails && !this.tails.has(p.id);
    const q = (thief && this.ahead(p, (o) => this.tails.has(o.id) && now >= o.tailAt + S.TAIL_SAFE_MS)) || (this.rule && this.ahead(p, (o) => !o.heldBy && !o.grip && now >= o.freeAt));
    if (!q) return;
    if (racing) room.act(p);
    if (thief && this.tails.has(q.id)) { if (now >= q.tailAt + S.TAIL_SAFE_MS) { p.grabOn = false; p.pushes++; if (!room.map.keep) p.tails++; this.giveTail(q, p); } return; }
    room.teams?.spill(q);
    p.grip = { to: q.id, until: now + this.rule.max };
    q.heldBy = p.id;
    if (racing) { p.pushes++; p.grabs++; }
    q.budget = Math.min(q.budget, 2.5);
    room.out.room('fx', { k: 'grab', id: p.id, to: q.id, ms: this.rule.max });
  }
  /** Baktığı yöndeki en yakın uygun oyuncu. */
  ahead(p, ok) {
    const { S, racers } = this.room, now = this.room.now(), fx = Math.sin(p.ry), fz = Math.cos(p.ry);
    let best = null, bestD = S.GRAB_RANGE;
    for (const q of racers) {
      if (q === p || q.finish !== null || now < q.shield || Math.abs(q.y - p.y) > 1.3 || this.room.mates(p, q) || !ok(q)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < bestD && (d < 0.3 || (dx * fx + dz * fz) / d > 0.3)) { best = q; bestD = d; }
    }
    return best;
  }
  release(p) {
    if (!p.grip) return;
    const { room } = this, q = room.players.get(p.grip.to), to = p.grip.to;
    p.grip = null; p.grabOn = false;   // yeniden tutmak için düğmeye yeniden basılmalı
    if (q) { q.heldBy = 0; q.freeAt = room.now() + (this.rule ? this.rule.again : 0); }
    room.out.room('fx', { k: 'free', id: p.id, to });
  }
  /** Tutulan zıplamaya bastı. */
  struggle(id) {
    const q = this.room.players.get(id), p = q && this.room.players.get(q.heldBy), now = this.room.now();
    if (!p || !p.grip || now - q.cutAt < 90) return;
    q.cutAt = now;
    p.grip.until -= this.rule ? this.rule.cut : Infinity;
    if (now >= p.grip.until) { if (this.room.state === 'RACING') q.escapes++; this.release(p); }
  }
  /** Oyuncu düştü, elendi, bitirdi ya da çıktı. */
  drop(p) {
    if (p.grip) this.release(p);
    const holder = p.heldBy && this.room.players.get(p.heldBy);
    if (holder) this.release(holder);
    p.heldBy = 0; p.grabOn = false;
  }
  /** Tutulanın saniyede gidebileceği en fazla yol; serbestse null. */
  limit(p) { return p.heldBy && this.rule ? this.room.S.RUN_SPEED * this.rule.held + this.rule.pull + 1 : null; }

  // ---- Kuyruk ----
  /** Kontenjan kadar kuyruğu rastgele dağıtır. */
  deal() {
    const { room } = this, list = [...room.racers], now = room.now();
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(room.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    this.tails.clear();
    // Takım şovunda kuyruklar ayrı takımlara dağılır
    if (room.squads) { const seen = new Set(), first = list.filter((p) => !seen.has(p.squad) && seen.add(p.squad)); list.splice(0, list.length, ...first, ...list.filter((p) => !first.includes(p))); }
    for (const p of list.slice(0, Math.max(1, room.quota))) { this.tails.add(p.id); p.tailAt = now; }
  }
  /** Kuyruğu taşıma süresi (ms); sıralamada eşitliği bozar. */
  held(p) { return p.tailMs + (this.tails.has(p.id) ? this.room.now() - p.tailAt : 0); }
  giveTail(from, to) {
    const { room } = this, now = room.now();
    if (from) { from.tailMs = this.held(from); this.tails.delete(from.id); }
    if (to) { this.tails.add(to.id); to.tailAt = now; }
    room.out.room('fx', { k: 'tail', id: from ? from.id : 0, to: to ? to.id : 0, tails: [...this.tails], ...(room.map.keep && { keep: this.times() }) });
    if (room.teams) { if (to && to.team !== from.team) { to.pts += 2; room.teams.last = to.team; } room.teams.tell(); }
  }
  /** Tacı Koru: herkesin o ana kadarki taşıma süresi. */
  times() { return { at: this.room.now(), ms: [...this.room.players.values()].filter((p) => p.inRound).map((p) => [p.id, this.held(p)]) }; }
  /** Tacı Koru: ortadaki tacı ilk değen alır; süreyi dolduran turu bitirir. */
  keep(now) {
    const { room } = this, { crownAt: C, keep } = room.map;
    if (!this.tails.size) {
      let best = null, d0 = 1.7;
      for (const p of room.racers) {
        if (p.a === STUN || p.a === TUMBLE || Math.abs(p.y - C.y) > 1.5 || now < (this.crownFree || 0)) continue;
        const d = Math.hypot(p.x - C.x, p.z - C.z);
        if (d < d0) { best = p; d0 = d; }
      }
      if (best) { room.act(best); this.giveTail(null, best); }
      return;
    }
    const p = room.players.get([...this.tails][0]);
    if (p && p.finish === null && this.held(p) >= keep * 1000) { p.finish = now - room.startAt; room.sync(); }
  }
  /** Bomba Kimde: kaç bomba verileceği; kontenjan son patlamada tam dolsun diye kalan patlamalara bölünür. */
  bombs() {
    const { room } = this, left = room.map.bomb.at.length - this.booms, over = room.racers.length - Math.max(1, room.quota);
    return left > 0 && over > 0 ? Math.ceil(over / left) : 0;
  }
  bomb(now) {
    const { room } = this, { S } = room, { at, wait } = room.map.bomb, t = room.t, from = this.booms ? at[this.booms - 1] + wait : 0;
    if (!this.dealt && t >= from && t < (at[this.booms] ?? 0)) {
      this.dealt = true;
      const list = [...room.racers];
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(room.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      this.tails.clear();
      for (const p of list.slice(0, this.bombs())) { this.tails.add(p.id); p.tailAt = now; }
      room.out.room('fx', { k: 'bombs', tails: [...this.tails] });
    }
    if (this.dealt && t >= at[this.booms]) {
      const out = [...this.tails].map((id) => room.players.get(id)).filter((p) => p?.racer);
      this.booms++; this.dealt = false; this.tails.clear();
      room.out.room('fx', { k: 'boom', ids: out.map((p) => p.id), tails: [] });
      for (const p of out) room.eliminate(p, 'bomb');
      return;
    }
    for (const id of [...this.tails]) {
      const p = room.players.get(id);
      if (!p?.racer || p.a === STUN || p.a === TUMBLE) continue;
      let best = null, d0 = S.BOMB_RANGE;
      for (const q of room.racers) {
        if (this.tails.has(q.id) || room.mates(p, q) || Math.abs(q.y - p.y) > 1.6 || (p.bombBy === q.id && now < p.tailAt + S.BOMB_BACK_MS)) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < d0) { best = q; d0 = d; }
      }
      // Yeni alan kısa süre veremez; üst üste binen iki kişi arasında gidip gelmesin
      if (best && now >= p.tailAt + 350) { best.bombBy = p.id; p.pushes++; room.act(p); this.giveTail(p, best); }
    }
  }
  /** Düşen ya da giden kişinin kuyruğu en yakındaki kuyruksuza geçer. */
  loseTail(p) {
    if (!this.tails.has(p.id)) return;
    if (this.room.map.keep) { this.crownFree = this.room.now() + 1200; this.giveTail(p, null); return; }
    // Takım oyununda düşenin kuyruğu rakibe, odadan çıkanınki takım arkadaşına kalır
    const gone = !this.room.players.has(p.id), { teams } = this.room;
    const free = this.room.racers.filter((q) => q !== p && !this.tails.has(q.id) && (!teams || (q.team === p.team) === gone));
    // Alacak kimse yoksa ve hâlâ sahadaysa kuyruk kendisinde kalır
    if (!free.length && p.racer && this.room.players.has(p.id)) return;
    const d = (q) => Math.hypot(q.x - p.x, q.z - p.z);
    this.giveTail(p, free.sort((a, b) => d(a) - d(b))[0]);
  }

  tick(now) {
    const { room } = this;
    this.duos(now);
    if (room.map.keep && room.state === 'RACING') this.keep(now);
    if (room.map.bomb && room.state === 'RACING') this.bomb(now);
    for (const p of room.players.values()) {
      if (p.grip) {
        const q = room.players.get(p.grip.to);
        if (!q || !this.playing || now >= p.grip.until || !this.rule || p.a === STUN || p.a === TUMBLE || !p.racer || !q.racer
          || p.finish !== null || q.finish !== null || Math.hypot(q.x - p.x, q.z - p.z) > room.S.GRAB_LOSE || Math.abs(q.y - p.y) > 2.2) this.release(p);
      } else if (p.grabOn) this.reach(p);
    }
  }

  // ---- İfade ve mesaj ----
  /** Ortak kutlama yalnızca yarış dışında yapılır. */
  get cheering() { const s = this.room.state; return s === 'LOBBY' || s === 'ROUND_END' || s === 'FINISHED'; }
  /** Ortak kutlamaya davet. blocked: aralarında engel olan üyelerin kimlikleri; davet onlara hiç gitmez. */
  ask(id, e, blocked = []) {
    const { room } = this, { S } = room, p = room.players.get(id), now = room.now();
    if (!p?.racer || !this.cheering || p.duo || !S.canDuo(e, p.member) || !this.may(p, now)) return;
    room.touch(id);
    // Yanında aynı kutlamayı bekleyen varsa davet yerine ona katılır
    for (const q of room.players.values()) if (q !== p && q.duo?.e === e && !blocked.includes(q.member?.id) && this.beside(p, q)) { this.join(id, q.id); return; }
    p.duo = { e, until: now + S.DUO_MS, x: p.x, z: p.z, no: new Set(blocked) };
    for (const q of room.players.values()) if (!p.duo.no.has(q.member?.id)) room.out.player(q.id, 'fx', { k: 'duo', id, e });
  }
  beside(p, q) { return Math.hypot(p.x - q.x, p.z - q.z) <= this.room.S.DUO_RANGE + 0.6 && Math.abs(p.y - q.y) < 1.8; }
  /** Yanındakinin davetine katılır. İki kişi aynı anda basarsa ilk gelen eşleşir. */
  join(id, to) {
    const { room } = this, p = room.players.get(id), q = room.players.get(to);
    if (!p?.racer || !q?.duo || p === q || !this.cheering || q.duo.no.has(p.member?.id) || !this.beside(p, q)) return;
    const { e } = q.duo, h = [0, 1].map(() => Math.floor(room.random() * 3)), d = (h[0] - h[1] + 3) % 3;   // 0 taş, 1 kağıt, 2 makas
    if (p.duo) room.out.room('fx', { k: 'duoEnd', id, quiet: true });
    q.duo = p.duo = null; room.touch(id);
    room.out.room('fx', { k: 'duoGo', id: to, by: id, e, ...(e === 'duo_rps' && { h, w: d === 0 ? 0 : d === 1 ? to : id }) });
    if (p.member && q.member) room.onDuo(room, p, q);
  }
  /** Süresi dolan ya da uzaklaşan davet kalkar. */
  duos(now) {
    for (const p of this.room.players.values()) {
      if (!p.duo) continue;
      const away = !this.cheering || !p.racer || Math.hypot(p.x - p.duo.x, p.z - p.duo.z) > 0.8;
      if (!away && now < p.duo.until) continue;
      p.duo = null; this.room.out.room('fx', { k: 'duoEnd', id: p.id, ...(away && { quiet: true }) });
    }
  }
  /** Art arda ifade sınırı. */
  may(p, now) {
    const { S } = this.room;
    p.said = (p.said || []).filter((t) => now - t < S.SAY_MS);
    if (p.said.length >= S.SAY_MAX) return false;
    p.said.push(now);
    return true;
  }
  /** what: ifade kimliği ya da mesaj sırası. */
  say(id, what) {
    const { room } = this, { S } = room, p = room.players.get(id), now = room.now();
    if (!p || !p.racer) return;
    const emote = typeof what === 'string' && S.canEmote(what, p.member);
    if (!emote && !(Number.isInteger(what) && what >= 0 && what < S.PHRASES.length)) return;
    if (!this.may(p, now)) return;
    room.touch(id);
    room.out.room('fx', emote ? { k: 'emote', id, e: what } : { k: 'say', id, m: what });
  }
}

module.exports = { Contact };
