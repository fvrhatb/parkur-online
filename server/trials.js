'use strict';
// Süre yarışı kayıtları: en iyi süreler, hayaletler ve madalya coini.
const { deflateRawSync, inflateRawSync } = require('node:zlib');
const { UserError } = require('./db');
const { pickLook } = require('./members');

const TOP = 20;

class Trials {
  constructor({ db, S, now = Date.now }) { Object.assign(this, { db, S, now, cache: new Map() }); }

  map(id) {
    const m = this.S.TRIAL_MAPS.find((x) => x.id === id);
    if (!m) throw new UserError('Bilinmeyen harita.');
    return m;
  }
  get ok() { return `u.nick IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < ${this.db.pool.escape(new Date(this.now()))})`; }

  /**
   * Biten koşuyu işler. Yalnızca daha iyi süre yazılır; her madalya bir kez ödenir.
   * Süreyi ve konumları oda ölçer, oyuncudan gelen kayıt kullanılmaz.
   */
  async save(userId, mapId, ms, list) {
    const { S } = this, map = this.map(mapId), at = new Date(this.now());
    if (!(ms >= S.minRaceTime(map)) || !list?.length) return null;
    const ghost = deflateRawSync(S.packGhost(list)), medal = S.trialMedal(mapId, ms);
    const out = await this.db.tx(async (q) => {
      const [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
      if (!u) return null;
      const [old] = await q('SELECT time_ms FROM trial_bests WHERE map_id = ? AND user_id = ?', [mapId, userId]), best = !old || ms < old.time_ms;
      if (best) await q('REPLACE INTO trial_bests (map_id, user_id, time_ms, ghost, created_at) VALUES (?, ?, ?, ?, ?)', [mapId, userId, ms, ghost, at]);
      const won = [];
      let coins = 0;
      for (let k = 1; k <= medal; k++) {
        const r = await q("INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, 'trial', ?, ?)", [userId, S.TRIAL_COINS[k - 1], `${mapId}:${k}`, at]);
        if (r.affectedRows) { won.push(k); coins += S.TRIAL_COINS[k - 1]; }
      }
      if (coins) await q('UPDATE users SET coins = coins + ? WHERE id = ?', [coins, userId]);
      let item = null;
      if (won.includes(3)) {
        const [{ n }] = await q("SELECT COUNT(*) AS n FROM wallet_tx WHERE user_id = ? AND source = 'trial' AND ref IN (?)", [userId, S.TRIAL_MAPS.map((m) => m.id + ':3')]);
        if (n === S.TRIAL_MAPS.length && (await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [userId, S.TRIAL_ITEM, 'trial', at])).affectedRows) item = S.TRIAL_ITEM;
      }
      return { ms, medal, best, prev: old ? old.time_ms : null, won, coins, item };
    });
    if (out?.best) { this.cache.delete(mapId); this.cache.delete('*'); }
    return out;
  }

  async cached(key, ms, make) {
    const hit = this.cache.get(key), now = this.now();
    if (hit && now - hit.at < ms) return hit.v;
    const v = await make();
    this.cache.set(key, { at: now, v });
    return v;
  }
  /** Bütün haritaların birincileri ve kendi süreleri. */
  async list(userId) {
    const first = await this.cached('*', 30000, async () => {
      const rows = await Promise.all(this.S.TRIAL_MAPS.map((m) => this.db.q(`SELECT b.map_id, b.time_ms, u.nick FROM trial_bests b JOIN users u ON u.id = b.user_id WHERE b.map_id = ? AND ${this.ok} ORDER BY b.time_ms, b.created_at LIMIT 1`, [m.id])));
      return Object.fromEntries(rows.flat().map((r) => [r.map_id, { nick: r.nick, ms: r.time_ms }]));
    });
    const mine = userId ? await this.db.q('SELECT map_id, time_ms FROM trial_bests WHERE user_id = ?', [userId]) : [];
    return { first, mine: Object.fromEntries(mine.map((r) => [r.map_id, r.time_ms])) };
  }
  /** Bir haritanın sıralaması ve hayaleti seçilebilecek arkadaşlar. */
  async board(mapId, userId) {
    this.map(mapId);
    const rows = await this.cached(mapId, 30000, () => this.db.q(`SELECT u.id, u.nick, u.tag, b.time_ms AS ms FROM trial_bests b JOIN users u ON u.id = b.user_id WHERE b.map_id = ? AND ${this.ok} ORDER BY b.time_ms, b.created_at LIMIT ${TOP}`, [mapId]));
    let mine = null, rank = null, friends = [];
    if (userId) {
      const [me] = await this.db.q('SELECT time_ms FROM trial_bests WHERE map_id = ? AND user_id = ?', [mapId, userId]);
      if (me) {
        mine = me.time_ms;
        const [{ n }] = await this.db.q(`SELECT COUNT(*) AS n FROM trial_bests b JOIN users u ON u.id = b.user_id WHERE b.map_id = ? AND b.time_ms < ? AND ${this.ok}`, [mapId, mine]);
        rank = n + 1;
      }
      friends = await this.db.q(`SELECT u.id, u.nick, b.time_ms AS ms FROM friendships f JOIN users u ON u.id = f.other_id JOIN trial_bests b ON b.user_id = u.id AND b.map_id = ? WHERE f.user_id = ? AND f.status = 'friend' AND ${this.ok} ORDER BY b.time_ms LIMIT 12`, [mapId, userId]);
    }
    return { mine, rank, friends, rows: rows.map(({ id, ...r }) => ({ ...r, me: id === userId })) };
  }
  /** of: 'me', 'first' ya da arkadaşın kimliği. Kayıt yoksa null. */
  async ghost(mapId, of, userId) {
    this.map(mapId);
    const cols = 'u.*, b.time_ms, b.ghost', from = 'FROM trial_bests b JOIN users u ON u.id = b.user_id WHERE b.map_id = ?';
    let row;
    if (of === 'first') [row] = await this.db.q(`SELECT ${cols} ${from} AND ${this.ok} ORDER BY b.time_ms, b.created_at LIMIT 1`, [mapId]);
    else if (userId && of === 'me') [row] = await this.db.q(`SELECT ${cols} ${from} AND u.id = ?`, [mapId, userId]);
    else if (userId && /^\d{1,9}$/.test(of)) [row] = await this.db.q(`SELECT ${cols} ${from} AND u.id = ? AND ${this.ok} AND EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = ? AND f.other_id = u.id AND f.status = 'friend')`, [mapId, Number(of), userId]);
    else throw new UserError('Bu hayalet açılamıyor.');
    if (!row) return null;
    return { ms: row.time_ms, nick: row.nick, color: row.color, look: this.S.cleanLook(pickLook(row), row.incognito ? null : row.role), data: inflateRawSync(row.ghost).toString('base64') };
  }
}
module.exports = { Trials };
