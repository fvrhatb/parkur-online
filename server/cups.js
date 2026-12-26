'use strict';
// Turnuvalar: panelden kurulur, süre boyunca oynanan şovlar puan verir, bitince ödüller bir kez dağıtılır.
const { UserError } = require('./db');

const LATE_MS = 20 * 60000;   // süre dolunca devam eden şovların en çok beklendiği süre
const whole = (v, min, max, what) => { if (!Number.isInteger(v) || v < min || v > max) throw new UserError(`${what} ${min} ile ${max} arasında tam sayı olmalı.`); return v; };

class Cups {
  constructor({ db, S, rewards, now = Date.now }) { Object.assign(this, { db, S, rewards, now, open: [], last: null, cache: new Map() }); }

  row(r) { return { id: r.id, name: r.name, startsAt: r.starts_at.getTime(), endsAt: r.ends_at.getTime(), best: r.best, prizes: JSON.parse(r.prizes), state: r.state }; }
  async load() {
    this.open = (await this.db.q("SELECT * FROM tournaments WHERE state = 'open' ORDER BY starts_at")).map((r) => this.row(r));
    const [l] = await this.db.q("SELECT * FROM tournaments WHERE state = 'done' ORDER BY ends_at DESC LIMIT 1");
    this.last = l ? this.row(l) : null;
    this.cache.clear();
  }
  /** Şu an katılınabilen turnuva. */
  get live() { const now = this.now(); return this.open.find((c) => c.startsAt <= now && c.endsAt > now) || null; }
  /** Menüde görünen: süren, yoksa son bir saatte biten, yoksa sıradaki, yoksa son iki günde biten. */
  view() {
    const now = this.now(), over = (ms) => (this.last && this.last.endsAt > now - ms ? this.last : null);
    const c = this.live || this.open.find((x) => x.endsAt <= now) || over(3600e3) || this.open.find((x) => x.startsAt > now) || over(2 * 86400e3);
    return c && { ...c, now };
  }
  list() { return this.db.q('SELECT t.*, (SELECT COUNT(DISTINCT user_id) FROM tournament_scores s WHERE s.tour_id = t.id) AS n FROM tournaments t ORDER BY t.id DESC LIMIT 30').then((a) => a.map((r) => ({ ...this.row(r), n: r.n }))); }

  // ---- Panel ----
  check(p, now = this.now()) {
    const { S } = this, name = String(p.name ?? '').normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim();
    if ([...name].length < 3 || [...name].length > 40) throw new UserError('Turnuva adı 3-40 karakter olmalı.');
    const startsAt = Math.floor(Number(p.startsAt) / 1000) * 1000, minutes = whole(p.minutes, 30, 120, 'Süre (dakika)');
    if (!(startsAt >= now - 60000 && startsAt <= now + 60 * 86400e3)) throw new UserError('Başlangıç şimdi ile 60 gün sonrası arasında olmalı.');
    const z = p.prizes && typeof p.prizes === 'object' ? p.prizes : {}, item = z.item || null;
    if (item !== null && !(typeof item === 'string' && Object.hasOwn(S.ITEM, item) && S.ITEM[item].price)) throw new UserError('Ödül parçası mağazada satılan bir parça olmalı.');
    return {
      name, startsAt, endsAt: startsAt + minutes * 60000, best: whole(p.best, 1, 10, 'Sayılacak şov'),
      prizes: { first: whole(z.first, 0, 20000, 'Birincilik ödülü'), second: whole(z.second, 0, 20000, 'İkincilik ödülü'), third: whole(z.third, 0, 20000, 'Üçüncülük ödülü'), join: whole(z.join, 0, 2000, 'Katılım ödülü'), item },
    };
  }
  async create(q, p) {
    const c = this.check(p);
    const [hit] = await q("SELECT name FROM tournaments WHERE state = 'open' AND starts_at < ? AND ends_at > ? LIMIT 1 FOR UPDATE", [new Date(c.endsAt), new Date(c.startsAt)]);
    if (hit) throw new UserError(`Bu saatlerde "${hit.name}" turnuvası var.`);
    await q('INSERT INTO tournaments (name, starts_at, ends_at, best, prizes, created_at) VALUES (?, ?, ?, ?, ?, ?)', [c.name, new Date(c.startsAt), new Date(c.endsAt), c.best, JSON.stringify(c.prizes), new Date(this.now())]);
    return c;
  }
  async cancel(q, id) {
    const [c] = await q('SELECT name, state FROM tournaments WHERE id = ? FOR UPDATE', [id]);
    if (!c || c.state !== 'open') throw new UserError('Bu turnuva açık değil.', 404);
    await q("UPDATE tournaments SET state = 'cancelled' WHERE id = ?", [id]);
    return c.name;
  }

  // ---- Puan ----
  /** Şovun turnuva puanları; iptal edilmiş ya da bitmiş turnuvada null. */
  settle(id, show) { return this.rewards.work('turnuva ' + show.showId, () => this.write(id, show)); }
  async write(id, { showId, endedAt, players }) {
    const out = await this.db.tx(async (q) => {
      const [c] = await q('SELECT state FROM tournaments WHERE id = ? LOCK IN SHARE MODE', [id]);
      if (!c || c.state !== 'open') return null;
      const have = new Set((await q('SELECT id FROM users WHERE id IN (?)', [players.map((p) => p.userId)])).map((u) => u.id)), rows = [];
      for (const p of players) {
        if (!have.has(p.userId)) continue;
        const score = this.S.cupScore(p.place, players.length, p.quit);
        await q('INSERT IGNORE INTO tournament_scores VALUES (?, ?, ?, ?, ?, ?, ?)', [id, p.userId, showId, score, p.place, players.length, new Date(endedAt)]);
        rows.push({ ...p, players: players.length, score });
      }
      return rows;
    });
    this.cache.delete(id);
    return out;
  }
  /** Sıralama: en iyi şovların toplamı. Yasaklılar görünmez. */
  async standings(id, best, q = (s, p) => this.db.q(s, p)) {
    const by = new Map();
    for (const r of await q(`SELECT s.user_id, s.score, s.place, s.created_at, u.nick, u.tag, u.crowns FROM tournament_scores s JOIN users u ON u.id = s.user_id
      WHERE s.tour_id = ? AND u.nick IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < ?) ORDER BY s.score DESC, s.created_at`, [id, new Date(this.now())])) {
      let u = by.get(r.user_id);
      if (!u) by.set(r.user_id, u = { id: r.user_id, nick: r.nick, tag: r.tag, level: this.S.levelOf(r.crowns), total: 0, shows: 0, wins: 0, at: 0 });
      if (u.shows++ < best) { u.total += r.score; u.at = Math.max(u.at, r.created_at.getTime()); }
      if (r.place === 1 && r.score) u.wins++;
    }
    return [...by.values()].sort((a, b) => b.total - a.total || b.wins - a.wins || a.at - b.at || a.id - b.id);
  }
  async table(userId) {
    const c = this.view();
    if (!c) return { cup: null, rows: [], mine: null };
    let hit = this.cache.get(c.id);
    if (!hit || this.now() - hit.at > 5000) this.cache.set(c.id, hit = { at: this.now(), rows: await this.standings(c.id, c.best) });
    const show = (r, i) => ({ place: i + 1, nick: r.nick, tag: r.tag, level: r.level, value: r.total, shows: r.shows, me: r.id === userId }), i = hit.rows.findIndex((r) => r.id === userId);
    return { cup: c, players: hit.rows.length, rows: hit.rows.slice(0, 50).map(show), mine: i < 0 ? null : show(hit.rows[i], i) };
  }

  // ---- Bitiş ----
  /** Süresi dolan turnuvaları kapatır. busy(id): bu turnuvanın şovu sürüyor mu. */
  async finish(busy = () => false) {
    const now = this.now(), done = [];
    for (const c of [...this.open]) {
      if (now < c.endsAt || (busy(c.id) && now < c.endsAt + LATE_MS)) continue;
      const res = await this.db.tx((q) => this.pay(q, c, now));
      if (res) done.push({ ...c, ...res });
    }
    if (done.length) await this.load();
    // Süresi dolan şampiyon plakaları geri alınır
    const old = await this.db.q("DELETE FROM inventory WHERE item_id = ? AND source = 'cup' AND created_at < ?", [this.S.CUP_PLATE, new Date(now - this.S.CUP_PLATE_DAYS * 86400e3)]);
    if (old.affectedRows) await this.db.q('UPDATE users SET plate = NULL WHERE plate = ? AND id NOT IN (SELECT user_id FROM inventory WHERE item_id = ?)', [this.S.CUP_PLATE, this.S.CUP_PLATE]);
    return done;
  }
  async pay(q, c, now) {
    const [t] = await q('SELECT state FROM tournaments WHERE id = ? FOR UPDATE', [c.id]);
    if (t?.state !== 'open') return null;
    await q("UPDATE tournaments SET state = 'done' WHERE id = ?", [c.id]);
    const rows = (await this.standings(c.id, c.best, q)).filter((r) => r.total > 0), at = new Date(now), paid = [], P = c.prizes;
    const prize = new Map(rows.map((r, i) => [r.id, { userId: r.id, nick: r.nick, place: i + 1, coins: P.join + ([P.first, P.second, P.third][i] || 0) }]));
    for (const id of [...prize.keys()].sort((a, b) => a - b)) {
      const z = prize.get(id), [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) continue;
      if (z.coins) {
        const w = await q('INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [id, z.coins, 'cup', String(c.id), at]);
        if (w.affectedRows) await q('UPDATE users SET coins = coins + ? WHERE id = ?', [z.coins, id]);
      }
      if (z.place === 1) {
        await q('REPLACE INTO inventory VALUES (?, ?, ?, ?)', [id, this.S.CUP_PLATE, 'cup', at]);
        if (P.item) await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [id, P.item, 'cup', at]);
      }
      paid.push(z);
    }
    return { paid: paid.sort((a, b) => a.place - b.place) };
  }
}
module.exports = { Cups };
