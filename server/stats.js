'use strict';
// Kimliksiz günlük sayaçlar. Kim olduğu değil, yalnızca o gün kaç kez olduğu yazılır.
// Sayaçlar bellekte birikir; dakikada bir ve kapanışta daily_stats tablosuna eklenir.

const DAY = /^\d{4}-\d\d-\d\d$/;
/** İstemcinin bildirebildiği olaylar; bağlantı başına birer kez sayılır. */
const TOLD = ['firstShow', 'share'];
/** Uygulamayı kaldıranın seçebildiği nedenler (masaustu/kurulum/Kaldir.cs). */
const BYE = ['yavas', 'sikildim', 'yer', 'tarayici'];

class Stats {
  constructor({ db = null, S, now = Date.now }) {
    Object.assign(this, { db, S, now, buf: new Map(), saveAt: now() + 60000, sampleAt: 0, saving: null });
  }
  get today() { return this.S.dayKey(this.now()); }
  add(k, n = 1, day = this.today) {
    if (!this.db || !n || this.buf.size > 5000) return;
    const key = day + ' ' + k;
    this.buf.set(key, (this.buf.get(key) || 0) + n);
  }

  /**
   * Bir tarayıcının günün ilk oyunu. first/last: tarayıcıda duran ilk ve son oyun günü.
   * Dönenler, ilk oynadıkları günün hanesine yazılır. Bugünün tarihini döndürür.
   */
  player({ first, last, phone, shared, app = null } = {}) {
    const day = this.today;
    if (last === day) return day;
    this.add('play');
    this.add(phone ? 'phone' : 'pc');
    if (app) { this.add('app'); this.add('av:' + app); }
    if (shared) this.add('shared');
    const ok = (d) => typeof d === 'string' && DAY.test(d) && d <= day;
    if (!ok(first)) { this.add('new'); return day; }
    const age = Math.round((Date.parse(day) - Date.parse(first)) / 86400e3);
    if (age === 1) this.add('d1', 1, first);
    if (age === 7) this.add('d7', 1, first);
    return day;
  }
  told(k) { if (TOLD.includes(k)) this.add(k); }
  /** Bir odada geçen süre (ms). */
  spent(ms) { this.add('sec', Math.round(Math.min(ms, 6 * 3600e3) / 1000)); }
  /** Bitmeden bırakılan tur. */
  quit(room) { if (!room.lesson && !room.trial) this.add(`m:${room.map.id}:quit`); }
  /** Room.settle içindeki tur kaydı. room: turun oynandığı oda; hangi modun oynandığını sayar. */
  race(race, room = null) {
    const real = race.rows.filter((r) => !r.bot);
    if (race.lesson) { if (real.some((r) => r.time !== null)) this.add('lessonEnd'); return; }
    if (race.trial) { if (real.some((r) => r.time !== null)) this.add('trialEnd'); return; }
    if (race.rows.length < 2 && !race.practice) return;   // herkes çıktı, tur oynanmadı
    this.add(`m:${race.mapId}:play`, real.length);
    if (room) this.add('o:' + (room.comp ? room.comp.kind : race.practice ? 'alone' : room.extra ? room.opts.mode : room.weekly ? 'weekly' : room.squads ? (room.squads.size === 2 ? 'duo' : 'quad') : room.quick ? 'quick' : room.open ? 'open' : 'private'), real.length);
    this.add(`m:${race.mapId}:pass`, real.filter((r) => (r.time !== null || (race.practice ? r.crown : r.qualified))).length);
  }

  /** Oyun döngüsünden çağrılır; players: odalardaki gerçek oyuncu sayısı. */
  tick(players) {
    const now = this.now();
    if (now >= this.sampleAt) {
      this.sampleAt = now + 60000;
      const h = new Date(now + this.S.TR_OFFSET).toISOString().slice(11, 13);
      this.add('h' + h, players()); this.add('s' + h);
    }
    if (now >= this.saveAt) { this.saveAt = now + 60000; this.save().catch((e) => console.error('[istatistik]', e.code || e.message)); }
  }
  /** Aynı anda tek yazma; yazılamayan sayılar sonraki denemeye kalır. */
  async save() {
    if (this.saving) await this.saving.catch(() => {});
    if (!this.buf.size || !this.db?.ready) return;
    const part = this.buf;
    this.buf = new Map();
    this.saving = this.db.q('INSERT INTO daily_stats (day, k, n) VALUES ? ON DUPLICATE KEY UPDATE n = n + VALUES(n)', [[...part].map(([key, n]) => [...key.split(' '), n])]);
    try { await this.saving; } catch (e) {
      for (const [k, n] of part) this.buf.set(k, (this.buf.get(k) || 0) + n);
      throw e;
    } finally { this.saving = null; }
  }

  /** Dönemin coin giriş ve çıkışı, kaynağa göre: { race: { in, out } } */
  async coins(from, to) {
    const rows = await this.db.q('SELECT source, SUM(IF(delta > 0, delta, 0)) AS a, SUM(IF(delta < 0, -delta, 0)) AS b FROM wallet_tx WHERE created_at >= ? AND created_at < ? GROUP BY source', [new Date(from), new Date(to)]);
    return Object.fromEntries(rows.map((r) => [r.source, { in: Number(r.a), out: Number(r.b) }]));
  }
  /** Panel: son `days` gün ve ondan önceki aynı uzunlukta dönem. Ağır olduğu için bir dakika saklanır. */
  async full(days) {
    const n = [7, 30, 90].includes(days) ? days : 30, hit = this.kept?.get(n), now = this.now();
    if (hit && now - hit.at < 60000) return hit.v;
    const end = this.S.dayStart(now) + 86400e3, from = end - n * 86400e3;
    const [v, old, coins, coinsOld, sales] = await Promise.all([this.view(n), this.view(n, n), this.coins(from, end), this.coins(from - n * 86400e3, from), this.sales(from)]);
    const out = { ...v, span: n, prev: { total: old.total, modes: old.modes }, coins, coinsOld, sales: sales.slice(0, 10) };
    (this.kept ||= new Map()).set(n, { at: now, v: out });
    return out;
  }
  async sales(from) {
    const rows = await this.db.q("SELECT SUBSTRING_INDEX(ref, ':', 1) AS part, COUNT(*) AS n, -SUM(delta) AS coins FROM wallet_tx WHERE source = 'shop' AND created_at >= ? GROUP BY part ORDER BY n DESC, coins DESC", [new Date(from)]);
    return rows.map((r) => ({ id: r.part, n: Number(r.n), coins: Number(r.coins) }));
  }

  /** Son `days` günün tablosu; back: kaç gün geriden bakılacağı. */
  async view(days = 30, back0 = 0) {
    await this.save();
    const at = this.now() - back0 * 86400e3, list = Array.from({ length: days }, (_, i) => this.S.dayKey(at - (days - 1 - i) * 86400e3));
    const rows = await this.db.q('SELECT day, k, n FROM daily_stats WHERE day >= ? AND day <= ?', [list[0], list.at(-1)]);
    const by = new Map(list.map((d) => [d, {}])), maps = {}, modes = {}, apps = {}, bye = {}, hours = Array.from({ length: 24 }, () => ({ n: 0, s: 0 }));
    for (const { day, k, n } of rows) {
      const m = /^m:(.+):(play|pass|quit)$/.exec(k), h = /^([hs])(\d\d)$/.exec(k), o = /^o:(\w+)$/.exec(k), v = /^av:([\d.]+)$/.exec(k), g = /^bye:(\w+)$/.exec(k);
      if (m) (maps[m[1]] ||= { play: 0, pass: 0, quit: 0 })[m[2]] += n;
      else if (o) modes[o[1]] = (modes[o[1]] || 0) + n;
      else if (g) bye[g[1]] = (bye[g[1]] || 0) + n;
      else if (v) apps[v[1]] = (apps[v[1]] || 0) + n;
      else if (h) hours[Number(h[2])][h[1] === 'h' ? 'n' : 's'] += n;
      else if (by.has(day)) by.get(day)[k] = n;
    }
    const sum = (k, ds = list) => ds.reduce((a, d) => a + (by.get(d)[k] || 0), 0);
    // Dönüş yüzdesine yalnızca dönmesi gereken günü geçmiş olanlar girer
    const back = (k, wait) => { const ds = list.slice(0, Math.max(0, days - wait)), of = sum('new', ds); return { n: sum(k, ds), of }; };
    const total = Object.fromEntries(['play', 'new', 'phone', 'pc', 'app', 'shared', 'share', 'lesson', 'lessonEnd', 'trial', 'trialEnd', 'firstShow', 'sec'].map((k) => [k, sum(k)]));
    return {
      days: list.map((d) => ({ day: d, play: by.get(d).play || 0, new: by.get(d).new || 0 })), total,
      d1: back('d1', 1 + 1), d7: back('d7', 7 + 1),
      hours: hours.map((x) => (x.s ? x.n / x.s : 0)), maps, modes, apps, bye,
    };
  }
}
module.exports = { Stats, TOLD, BYE };
