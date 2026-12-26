'use strict';
// Yönetim panelinden canlı oda izleme. Yalnızca izlenen odalar için çalışır; kimse izlemezken yük getirmez.
const EVERY_MS = 200, CHECK_MS = 15000, MAX_VIEWS = 3;
const r1 = (v) => Math.round(v * 10) / 10;

class Watch {
  /** may(socket): yetkilinin oda izni hâlâ var mı (veritabanından); bağlantı sürerken de denetlenir. */
  constructor({ rooms, may, now = Date.now }) {
    Object.assign(this, { rooms, may, now, views: new Map(), timer: null });   // soket -> { code, userId, info, broken, checkAt }
  }

  /** Odayı izlemeye başlar; code boşsa bırakır. Hata yazısı ya da null döndürür. */
  async open(socket, code) {
    this.close(socket);
    if (typeof code !== 'string' || !code) return null;
    const ticket = socket.data.ticket = {}, userId = await this.may(socket);
    if (!userId) return 'Bu işlem için yetkin yok.';
    if (socket.data.ticket !== ticket) return null;   // bu arada başka oda seçildi ya da bağlantı koptu
    if (!this.rooms.has(code)) return 'Bu oda artık açık değil.';
    if ([...this.views.values()].filter((v) => v.userId === userId).length >= MAX_VIEWS) return `Aynı anda en çok ${MAX_VIEWS} oda izleyebilirsin.`;
    this.views.set(socket, { code, userId, info: '', broken: 0, checkAt: this.now() + CHECK_MS });
    this.timer ||= setInterval(() => this.tick(), EVERY_MS);
    this.timer.unref?.();
    this.tick(socket);
    return null;
  }
  close(socket) {
    socket.data.ticket = null;
    this.views.delete(socket);
    if (!this.views.size && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  end(socket, msg) { this.close(socket); socket.emit('end', { msg }); }
  /** İzni ya da hesabı değişen yetkili hemen, diğerleri aralıklarla denetlenir. */
  async check(userId = null) {
    const now = this.now();
    for (const [s, v] of [...this.views]) {
      if (userId ? v.userId !== userId : now < v.checkAt) continue;
      v.checkAt = now + CHECK_MS;
      let ok = false;
      try { ok = await this.may(s) === v.userId; } catch (e) { console.error('[izleme]', e.code || e.message); }
      if (!ok && this.views.get(s) === v) this.end(s, 'Bu bölüm için iznin kalmadı.');
    }
  }

  /** Seyrek değişen bilgiler. */
  static info(r) {
    return {
      code: r.code, comp: r.comp ? r.comp.name || 'Dereceli' : null, solo: !!(r.lesson || r.trial), quick: r.quick, open: r.open, single: r.single, state: r.state, host: r.hostId,
      map: r.mapIndex, ground: r.ground === r.map ? null : r.ground.index, seed: r.seed, twist: r.map.twist || null, rule: r.rule, stage: r.stage + 1, stages: r.practice ? 1 : r.plan.length, quota: r.running ? r.quota : 0, queued: r.queued, next: r.nextMaps(),
      canBots: !!r.crew, max: r.opts.max, epoch: r.epoch, startAt: r.startAt, endsAt: r.endsAt, winner: r.state === 'FINISHED' ? r.winner : 0,
      players: [...r.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, userId: p.member?.id ?? null, level: p.member?.level ?? null, team: p.team ?? null, in: p.racer, out: !!p.out, done: p.finish !== null, ready: p.ready })),
    };
  }
  /** Saniyede beş kez giden konumlar. */
  static frame(r) {
    const t = r.teams, ball = t?.ball || (r.ground.yard && r.yard.ball);
    return {
      p: r.racers.map((p) => [p.id, r1(p.x), r1(p.y), r1(p.z)]),
      ...(r.openDoors.size && { d: [...r.openDoors] }), ...(r.contact.tails.size && { k: [...r.contact.tails] }),
      ...(t && { s: t.score }), ...(ball && { o: [r1(ball.x), r1(ball.y), r1(ball.z)] }), ...(t?.eggs && { e: t.eggs.map((e) => [r1(e.x), r1(e.z)]) }),
      ...(t?.cells && { c: t.cells.map((c) => (c < 0 ? '.' : c)).join('') }),
    };
  }

  /** only: yeni bağlanan izleyici ilk görüntüyü beklemesin. */
  tick(only = null) {
    const now = this.now(), made = new Map();
    for (const [s, v] of [...this.views]) {
      if (only && s !== only) continue;
      const r = this.rooms.get(v.code);
      if (!r) { this.end(s, 'Oda kapandı.'); continue; }
      let m = made.get(r);
      if (!m) { const info = Watch.info(r); made.set(r, m = { info, key: JSON.stringify(info), frame: Watch.frame(r) }); }
      if (m.key !== v.info) { if (v.epoch !== r.epoch) { v.epoch = r.epoch; v.broken = 0; } v.info = m.key; s.emit('info', { t: now, ...m.info }); }
      const more = r.broken.size > v.broken ? { b: [...r.broken].slice(v.broken) } : null;
      v.broken = r.broken.size;
      (s.volatile && !more ? s.volatile : s).emit('f', { t: now, ...m.frame, ...more });
    }
    if (!only) this.check();
  }
}
module.exports = { Watch, EVERY_MS };
