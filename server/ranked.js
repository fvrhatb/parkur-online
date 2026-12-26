'use strict';
// Dereceli mod: şov sonunda lig puanı, ay sonunda lig ödülü.

/** Üyenin bu ayki durumu; hiç dereceli oynamadıysa null. Yeni ayda ilk maça kadar eski puanın devri görünür. */
async function standing(q, S, id, now) {
  const [r] = await q('SELECT season, points, games, wins FROM ranks WHERE user_id = ? ORDER BY season DESC LIMIT 1', [id]);
  if (!r) return null;
  const cur = r.season === S.monthKey(now), points = cur ? r.points : S.carry(r.points);
  return { points, rank: S.rankOf(points), games: cur ? r.games : 0, wins: cur ? r.wins : 0 };
}

class Ranked {
  /** rewards: yeniden deneme ve kapanışta bekleme onun üzerinden yürür. */
  constructor({ db, S, rewards, now = Date.now }) { Object.assign(this, { db, S, rewards, now }); }
  get on() { return !!this.S.cfg?.ranked.on; }

  /** show: { showId, endedAt, players: [{ pid, userId, place, quit }] }. Her oyuncunun değişimini döndürür; tekrar gelirse null. */
  settle(show) { return this.rewards.work('lig ' + show.showId, () => this.write(show)); }
  write({ showId, endedAt, players }) {
    const { S } = this, at = new Date(endedAt), season = S.monthKey(endedAt);
    return this.db.tx(async (q) => {
      const ids = players.map((p) => p.userId).sort((a, b) => a - b);
      const here = new Set((await q('SELECT id FROM users WHERE id IN (?) ORDER BY id FOR UPDATE', [ids])).map((u) => u.id));
      if ((await q('SELECT 1 FROM rank_games WHERE show_id = ? LIMIT 1', [showId])).length) return null;
      const list = [];
      for (const p of players) if (here.has(p.userId)) list.push({ ...p, points: (await standing(q, S, p.userId, endedAt))?.points || 0 });
      if (list.length < 2) return null;
      // Aynı gün kim kiminle kaç kez oynadı
      const met = new Map();
      for (const r of await q(`SELECT a.user_id AS a, b.user_id AS b, COUNT(*) AS n FROM rank_games a JOIN rank_games b ON b.show_id = a.show_id AND b.user_id <> a.user_id
        WHERE a.user_id IN (?) AND b.user_id IN (?) AND a.created_at >= ? GROUP BY a.user_id, b.user_id`, [ids, ids, new Date(S.dayStart(endedAt))])) met.set(r.a + ':' + r.b, r.n);
      const deltas = S.ratePoints(list, (i, j) => met.get(list[i].userId + ':' + list[j].userId) || 0), out = [];
      for (const [i, p] of list.entries()) {
        const points = p.points + deltas[i], win = p.place === 1 && !p.quit ? 1 : 0;
        await q('INSERT INTO rank_games VALUES (?, ?, ?, ?, ?, ?)', [showId, p.userId, p.place, players.length, deltas[i], at]);
        await q('INSERT INTO ranks (user_id, season, points, games, wins) VALUES (?, ?, ?, 1, ?) ON DUPLICATE KEY UPDATE points = VALUES(points), games = games + 1, wins = wins + VALUES(wins)', [p.userId, season, points, win]);
        out.push({ ...p, players: players.length, delta: deltas[i], from: S.rankOf(p.points), to: S.rankOf(points), points });
      }
      return out;
    });
  }

  /** Biten ayların ödülleri. Her üye için bir kez; ödül alanları döndürür. */
  async months() {
    const { S } = this, now = this.now(), got = [];
    for (const r of await this.db.q('SELECT user_id, season FROM ranks WHERE paid = 0 AND season < ? ORDER BY user_id LIMIT 500', [S.monthKey(now)])) {
      const prize = await this.db.tx(async (q) => {
        const [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [r.user_id]);
        const [x] = await q('SELECT points, games, paid FROM ranks WHERE user_id = ? AND season = ? FOR UPDATE', [r.user_id, r.season]);
        if (!u || !x || x.paid) return null;
        await q('UPDATE ranks SET paid = 1 WHERE user_id = ? AND season = ?', [r.user_id, r.season]);
        if (x.games < S.RANK_MONTH_GAMES) return null;
        const league = S.leagueOf(S.rankOf(x.points)), at = new Date(now), item = 'plate_' + league.id;
        const w = await q('INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [u.id, league.coins, 'league', r.season, at]);
        if (!w.affectedRows) return null;
        await q('UPDATE users SET coins = coins + ? WHERE id = ?', [league.coins, u.id]);
        await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [u.id, item, 'league', at]);
        return { userId: u.id, league: league.name, coins: league.coins, item: S.ITEM[item].name };
      });
      if (prize) got.push(prize);
    }
    await this.db.q('DELETE FROM rank_games WHERE created_at < ? LIMIT 5000', [new Date(now - 40 * 86400e3)]);
    return got;
  }
}
module.exports = { Ranked, standing };
