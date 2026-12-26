'use strict';
// Takvim: zamanı gelen işi, onu kuran yetkilinin adına ve bugünkü izniyle panelin kendi işlemi olarak çalıştırır.
// Böylece bütün denetimler, sınırlar ve işlem kaydı aynı kalır; run_key aynı işin iki kez yapılmasını önler.
const crypto = require('crypto');
const { UserError } = require('./db');

const AHEAD = 180 * 86400e3, MAX_WAIT = 100;
const whole = (v, min, max, what) => { if (!Number.isInteger(v) || v < min || v > max) throw new UserError(`${what} ${min} ile ${max} arasında tam sayı olmalı.`); return v; };
const line = (v, max) => String(v ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

class Schedule {
  constructor({ db, S, settings, cups, mail, now = Date.now }) { Object.assign(this, { db, S, settings, cups, mail, now, admin: null, next: 0, busy: false, onChange: () => {} }); }

  row(r) { return { id: r.id, kind: r.kind, startsAt: r.starts_at.getTime(), weekly: !!r.weekly, payload: JSON.parse(r.payload), state: r.state, result: r.result, info: r.info, ranAt: r.ran_at?.getTime() || null, by: r.nick ? `${r.nick}#${r.tag}` : '', byId: r.by_id, key: r.run_key }; }
  async list() {
    const pick = (w, tail) => this.db.q(`SELECT s.*, u.nick, u.tag FROM schedule s JOIN users u ON u.id = s.by_id WHERE ${w} ${tail}`);
    const [wait, old] = await Promise.all([pick("s.state = 'wait'", 'ORDER BY s.starts_at, s.id'), pick("s.state <> 'wait'", 'ORDER BY COALESCE(s.ran_at, s.starts_at) DESC LIMIT 40')]);
    return { wait: wait.map((r) => this.row(r)), old: old.map((r) => this.row(r)).map(({ key, ...r }) => r) };
  }

  /** İşin alanları; kurarken de çalışırken de aynı denetimden geçer. */
  payload(kind, p) {
    const o = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    const say = (max) => { const t = line(o.text, max); if (t.length < 3) throw new UserError('Yazı en az 3 karakter olmalı.'); return t; };
    switch (kind) {
      case 'event': return { hours: whole(o.hours, 1, 720, 'Süre (saat)') };
      case 'sale': return { hours: whole(o.hours, 1, 720, 'Süre (saat)'), pct: whole(o.pct, 5, 80, 'İndirim'), items: Array.isArray(o.items) ? o.items : [] };
      case 'news': return { days: whole(o.days, 1, 90, 'Süre (gün)'), text: say(200) };
      case 'announce': return { text: say(160) };
      case 'maintenance': return { minutes: whole(o.minutes, 5, 1440, 'Süre (dakika)'), text: line(o.text, 160) };
      case 'season': return { id: String(o.id ?? ''), weeks: whole(o.weeks, 1, 16, 'Süre (hafta)') };
      case 'cup': return { name: line(o.name, 40), minutes: whole(o.minutes, 30, 120, 'Süre (dakika)'), best: o.best, prizes: o.prizes };
      case 'gift': { const { coins, item } = this.mail.gift(o); return { title: line(o.title, 60), body: String(o.body ?? '').slice(0, 600), coins, item, days: whole(o.days, 1, 90, 'Gün') }; }
      default: throw new UserError('Bilinmeyen iş türü.');
    }
  }
  /** Zamanı gelince yapılacak panel işlemi. */
  build({ kind, startsAt, payload: p }) {
    const until = startsAt + this.S.PLAN[kind].span(p), set = (name, value) => ({ action: 'setting', params: { name, value } });
    if (kind === 'event') return set('event', { until });
    if (kind === 'sale') return set('sale', { pct: p.pct, items: p.items, until });
    if (kind === 'news') return set('news', { text: p.text, until });
    if (kind === 'maintenance') return set('maintenance', { on: true, text: p.text, until });
    if (kind === 'season') return set('season', { id: p.id, until });
    if (kind === 'announce') return { action: 'announce', params: { text: p.text } };
    if (kind === 'cup') return { action: 'cupCreate', params: { ...p, startsAt } };
    return { action: 'mail', params: { ...p, to: 'all' } };
  }

  // ---- Panel ----
  /** p: { id?, kind, startsAt, weekly, payload } */
  async save(q, byId, can, p) {
    const { S } = this, now = this.now(), kind = typeof p.kind === 'string' && Object.hasOwn(S.PLAN, p.kind) ? p.kind : null;
    if (!kind) throw new UserError('Bilinmeyen iş türü.');
    if (!can(S.PLAN[kind].perm)) throw new UserError(`${S.PLAN[kind].name} için ayrıca "${S.PERM[S.PLAN[kind].perm].name}" izni gerekir.`, 403);
    const startsAt = Math.floor(Number(p.startsAt) / 1000) * 1000;
    if (!(startsAt > now && startsAt <= now + AHEAD)) throw new UserError('Başlangıç gelecekte ve en fazla 180 gün sonra olmalı.');
    const x = { kind, startsAt, weekly: p.weekly === true, payload: this.payload(kind, p.payload) };
    if (kind === 'season' && x.weekly) throw new UserError('Sezon haftalık tekrarlanamaz.');
    if (x.weekly && S.spanOf(x) > S.WEEK) throw new UserError('Haftalık iş bir haftadan uzun süremez.');
    const b = this.build(x);
    if (b.action === 'setting') this.settings.checks[b.params.name](b.params.value, startsAt);
    if (kind === 'cup') this.cups.check(b.params, startsAt);
    if (kind === 'gift' && (x.payload.title.length < 3 || x.payload.body.trim().length < 3)) throw new UserError('Başlık ve mektup en az 3 karakter olmalı.');
    const runAt = new Date(startsAt - (S.PLAN[kind].lead || 0)), values = [kind, new Date(startsAt), runAt, x.weekly ? 1 : 0, JSON.stringify(x.payload), crypto.randomUUID(), byId];
    if (p.id) {
      const old = await this.lock(q, p.id, can);
      await q('UPDATE schedule SET kind = ?, starts_at = ?, run_at = ?, weekly = ?, payload = ?, run_key = ?, by_id = ? WHERE id = ?', [...values, old.id]);
      return { before: this.name(old), after: this.name(x) };
    }
    const [{ n }] = await q("SELECT COUNT(*) AS n FROM schedule WHERE state = 'wait'");
    if (n >= MAX_WAIT) throw new UserError(`Takvimde en çok ${MAX_WAIT} bekleyen iş olabilir.`);
    await q('INSERT INTO schedule (kind, starts_at, run_at, weekly, payload, run_key, by_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [...values, new Date(now)]);
    return { after: this.name(x) };
  }
  async lock(q, id, can) {
    const [r] = await q('SELECT * FROM schedule WHERE id = ? FOR UPDATE', [Number.isInteger(id) ? id : 0]);
    if (!r || r.state !== 'wait') throw new UserError('Bu iş artık beklemiyor.', 404);
    if (!can(this.S.PLAN[r.kind].perm)) throw new UserError('Bu işi değiştirmek için iznin yok.', 403);
    return this.row(r);
  }
  async cancel(q, id, can) {
    const x = await this.lock(q, id, can);
    await q("UPDATE schedule SET state = 'cancel' WHERE id = ?", [x.id]);
    return this.name(x);
  }
  name(x) {
    const p = x.payload, t = new Date(x.startsAt + this.S.TR_OFFSET).toISOString();
    return `${this.S.PLAN[x.kind].name}${p.name || p.title || p.text ? ` "${(p.name || p.title || p.text).slice(0, 60)}"` : p.pct ? ` %${p.pct}` : ''}, ${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}${x.weekly ? ', her hafta' : ''}`;
  }

  // ---- Çalışma ----
  /** Birkaç saniyede bir çağrılır; zamanı gelen iş yoksa veritabanına gitmez. */
  async tick() {
    if (this.busy || !this.db.ready || !this.admin) return;
    this.busy = true;
    try {
      const mt = this.S.cfg.maintenance, now = this.now();
      if (mt.on && mt.until && now >= mt.until) {
        const r = await this.db.tx((q) => this.settings.write(q, 'maintenance', { on: false, text: '' }, null));
        this.settings.apply('maintenance', r.after); this.onChange();
      }
      if (now < this.next) return;
      for (const r of await this.db.q("SELECT * FROM schedule WHERE state = 'wait' AND run_at <= ? ORDER BY run_at, id LIMIT 20", [new Date(now)])) await this.run(this.row(r));
      const [{ t }] = await this.db.q("SELECT MIN(run_at) AS t FROM schedule WHERE state = 'wait'");
      this.next = Math.min(t ? Math.max(t.getTime(), now) : Infinity, now + 60000);
    } catch (e) { this.next = this.now() + 20000; console.error('[takvim]', e.code || e.message); } finally { this.busy = false; }
  }
  async run(x) {
    const { S } = this;
    let result = 'done', info = null;
    if (this.now() >= S.deadline(x)) { result = 'missed'; info = 'Sunucu o sırada kapalıydı.'; } else {
      // Veritabanı hatası dışarı çıkar ve iş yeniden denenir; kural hatası işi bitirir
      try { await this.admin.act(x.byId, { ...this.build(x), key: x.key, reason: 'Takvim' }); } catch (e) {
        if (!(e instanceof UserError)) throw e;
        result = 'fail'; info = (e.status === 403 ? 'Kuran kişinin bu iş için izni kalmadı.' : e.message).slice(0, 200);
      }
    }
    const at = new Date(this.now()), end = [result, info, at];
    if (!x.weekly) { await this.db.q('UPDATE schedule SET state = ?, result = ?, info = ?, ran_at = ? WHERE id = ? AND run_key = ?', [result, ...end, x.id, x.key]); return; }
    const n = { ...x, startsAt: x.startsAt + S.WEEK };
    while (this.now() >= S.deadline(n)) n.startsAt += S.WEEK;
    await this.db.q('UPDATE schedule SET starts_at = ?, run_at = ?, run_key = ?, result = ?, info = ?, ran_at = ? WHERE id = ? AND run_key = ?',
      [new Date(n.startsAt), new Date(n.startsAt - (S.PLAN[x.kind].lead || 0)), crypto.randomUUID(), ...end, x.id, x.key]);
  }
}
module.exports = { Schedule };
