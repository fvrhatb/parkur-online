'use strict';
// Üye profili, takma ad, görünüm, mağaza ve liderlik.
const { UserError } = require('./db');
const { tidyName } = require('./RoomManager');
const { leaveClub } = require('./clubs');
const { checkName } = require('./names');
const { standing } = require('./ranked');

const OUTFITS = 3;   // kayıtlı kostüm sayısı
const SLOT_KEYS = ['hat', 'pattern', 'face', 'plate', 'back', 'trail', 'aura', 'party', 'pet'];

class Members {
  constructor({ db, S, mail = null, now = Date.now, random = Math.random }) {
    Object.assign(this, { db, S, mail, now, random });
    this.cache = new Map();
  }

  /** Oyun içinde gereken ve herkese giden kısa bilgi. Gizli gezen yetkilinin rolü ve özel parçaları burada yoktur. */
  async brief(id) {
    const [u] = await this.db.q(`SELECT u.id, u.nick, u.tag, u.crowns, u.role, u.incognito, u.voice_until, ${SLOT_KEYS.map((k) => 'u.' + k).join(', ')}, c.tag AS club FROM users u LEFT JOIN club_members m ON m.user_id = u.id LEFT JOIN clubs c ON c.id = m.club_id WHERE u.id = ?`, [id]);
    if (!u || !u.nick) return null;
    const role = u.incognito ? null : u.role, paid = [...this.S.EMOTES, ...this.S.DUOS].filter((e) => e.price || e.season).map((e) => e.id);
    const emotes = await this.db.q('SELECT item_id FROM inventory WHERE user_id = ? AND item_id IN (?)', [id, paid]);
    const league = this.cfg.ranked.on ? (await standing((s, p) => this.db.q(s, p), this.S, id, this.now()))?.rank ?? null : null;
    const beat = new Set((await this.db.q("SELECT ach_id FROM achievements WHERE user_id = ? AND progress > 0 AND ach_id LIKE 'boss%'", [id])).map((r) => r.ach_id));
    const boss = this.S.BOSSES.findLastIndex((b) => beat.has('boss_' + b.id)) + 1;   // açtığı en zor patron
    return { id: u.id, nick: u.nick, tag: u.tag, level: this.S.levelOf(u.crowns), boss, league, club: this.cfg.clubs.on ? u.club : null, role, look: this.S.cleanLook(pickLook(u), role), emotes: emotes.map((e) => e.item_id), voiceUntil: u.voice_until ? u.voice_until.getTime() : 0 };
  }

  async me(id) {
    const [u] = await this.db.q('SELECT * FROM users WHERE id = ?', [id]);
    if (!u) return null;
    const items = await this.db.q('SELECT item_id FROM inventory WHERE user_id = ?', [id]);
    const bests = await this.db.q('SELECT map_id, time_ms FROM map_bests WHERE user_id = ?', [id]);
    const saved = await this.db.q('SELECT slot, color, look FROM outfits WHERE user_id = ?', [id]);
    const [club] = await this.db.q('SELECT c.id, c.name, c.tag, c.icon, c.color, m.role FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ?', [id]);
    const [{ calls }] = await this.db.q("SELECT COUNT(*) AS calls FROM club_invites i LEFT JOIN club_members m ON m.user_id = ? AND m.club_id = i.club_id WHERE (i.user_id = ? AND i.kind = 'invite') OR (i.kind = 'ask' AND m.role IN ('lead', 'vice'))", [id, id]);
    const warnings = await this.db.q('SELECT id, text, created_at AS at FROM warnings WHERE user_id = ? AND read_at IS NULL ORDER BY id LIMIT 10', [id]);
    const { S } = this, level = S.levelOf(u.crowns);
    const renameAt = u.nick_changed_at ? u.nick_changed_at.getTime() + S.NICK_COOLDOWN_DAYS * 86400e3 : 0;
    return {
      ...(u.role ? { id: u.id, role: u.role, incognito: !!u.incognito } : {}), nick: u.nick, tag: u.tag, renameAt: renameAt > this.now() ? renameAt : 0,
      color: u.color, look: this.S.cleanLook(pickLook(u), u.role), coins: u.coins, crowns: u.crowns, level,
      levelFrom: level ? S.crownsFor(level) : 0, levelTo: level < S.MAX_LEVEL ? S.crownsFor(level + 1) : null,
      stats: { races: u.races, finishes: u.finishes, wins: u.wins, podiums: u.podiums },
      league: await standing((s, p) => this.db.q(s, p), S, id, this.now()),
      outfits: Array.from({ length: OUTFITS }, (_, n) => { const o = saved.find((x) => x.slot === n); return o ? { color: o.color, look: JSON.parse(o.look) } : null; }),
      club: club || null, clubCalls: calls, warnings, mail: this.mail ? await this.mail.waiting(id) : 0,
      prefs: await this.prefs(id), season: await this.season(id), items: items.map((i) => i.item_id), bests: Object.fromEntries(bests.map((b) => [b.map_id, b.time_ms])),
    };
  }

  /** Hesapla taşınan ayarlar; hiç kaydedilmediyse null. */
  async prefs(id) {
    const [p] = await this.db.q('SELECT data FROM user_prefs WHERE user_id = ?', [id]);
    try { return p ? this.S.cleanPrefs(JSON.parse(p.data)) : null; } catch { return null; }
  }
  async setPrefs(id, raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new UserError('Geçersiz istek.');
    await this.db.q('REPLACE INTO user_prefs VALUES (?, ?, ?)', [id, JSON.stringify(this.S.cleanPrefs(raw)), new Date(this.now())]);
  }

  /** Windows uygulamasıyla girene bir kez verilen parça. */
  async appGift(id) { await this.db.q("INSERT IGNORE INTO inventory VALUES (?, 'hat_dj', 'app', ?)", [id, new Date(this.now())]); }

  async readWarning(id, wid) {
    if (!Number.isInteger(wid)) throw new UserError('Geçersiz istek.');
    await this.db.q('UPDATE warnings SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL', [new Date(this.now()), wid, id]);
  }

  /** byStaff: yetkililer kendi adlarında 'Kurucu' gibi kelimeleri kullanabilir. */
  validNick(raw, byStaff = false) {
    const nick = tidyName(raw, this.S.NAME_MAX).replace(/#/g, '').trim();
    if ([...nick].length < this.S.NICK_MIN || nick === 'Oyuncu') throw new UserError(`Takma ad ${this.S.NICK_MIN}-${this.S.NAME_MAX} karakter olmalı.`);
    const bad = checkName(nick);
    if (bad === 'bad') throw new UserError('Bu takma ad uygun değil, başka bir tane dene.');
    if (bad === 'reserved' && !byStaff) throw new UserError('Bu takma ad yetkililere ayrılmış, başka bir tane dene.');
    return nick;
  }

  async setNick(id, raw) {
    const now = this.now();
    await this.db.tx(async (q) => {
      const [u] = await q('SELECT nick, tag, role, nick_changed_at FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      const nick = this.validNick(raw, !!u.role);
      if (u.nick === nick) return;
      if (u.nick && u.nick_changed_at && now - u.nick_changed_at.getTime() < this.S.NICK_COOLDOWN_DAYS * 86400e3) {
        throw new UserError(`Takma ad ${this.S.NICK_COOLDOWN_DAYS} günde bir değiştirilebilir.`);
      }
      await this.assignNick(q, id, nick, new Date(now), u.tag);
    });
  }
  /** Takma ad verir; keep numarası boşsa onu korur, değilse rastgele boş numara seçer. */
  async assignNick(q, id, nick, changedAt, keep = null) {
    for (let i = 0; i < 12; i++) {
      const tag = i === 0 && keep ? keep : String(1 + Math.floor(this.random() * 9999)).padStart(4, '0');
      try {
        await q('UPDATE users SET nick = ?, tag = ?, nick_changed_at = ? WHERE id = ?', [nick, tag, changedAt, id]);
        return;
      } catch (e) { if (e.code !== 'ER_DUP_ENTRY') throw e; }
    }
    throw new UserError('Bu takma ad çok kullanılıyor, başka bir tane dene.');
  }

  /** Gelen renk ve görünümü denetler; sahipliğe bakmaz. */
  parseLook(body) {
    const { ITEM, COLORS } = this.S, color = Number(body && body.color), look = {};
    if (!Number.isInteger(color) || color < 0 || color >= COLORS.length) throw new UserError('Geçersiz renk.');
    for (const s of SLOT_KEYS) {
      const v = (body.look && body.look[s]) || null;
      if (v !== null && (typeof v !== 'string' || !Object.hasOwn(ITEM, v) || ITEM[v].slot !== s)) throw new UserError('Geçersiz parça.');
      look[s] = v;
    }
    return { color, look };
  }
  /** Kostümü üç yerden birine kaydeder. Giyilirken setLook sahipliği yeniden denetler. */
  async saveOutfit(id, body) {
    const { color, look } = this.parseLook(body), n = body.n;
    if (!Number.isInteger(n) || n < 0 || n >= OUTFITS) throw new UserError('Geçersiz istek.');
    await this.db.q('REPLACE INTO outfits VALUES (?, ?, ?, ?)', [id, n, color, JSON.stringify(Object.fromEntries(Object.entries(look).filter(([, v]) => v)))]);
  }

  async setLook(id, body) {
    const { ITEM, canWear } = this.S, { color, look } = this.parseLook(body);
    const wanted = Object.values(look).filter(Boolean);
    const staff = wanted.filter((v) => ITEM[v].rank), normal = wanted.filter((v) => !ITEM[v].rank);
    await this.db.tx(async (q) => {
      // Satır kilidi: aynı anda yetkisi alınan kişi özel parçayı giyip bırakamasın
      const [u] = await q('SELECT role FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      if (staff.some((v) => !canWear(ITEM[v], u.role))) throw new UserError('Bu parça yetkililere özel.', 403);
      if (normal.length) {
        const owned = await q('SELECT item_id FROM inventory WHERE user_id = ? AND item_id IN (?)', [id, normal]);
        if (owned.length !== normal.length) throw new UserError('Bu parça sende yok.', 403);
      }
      await q(`UPDATE users SET color = ?, ${SLOT_KEYS.map((s) => s + ' = ?').join(', ')} WHERE id = ?`, [color, ...SLOT_KEYS.map((s) => look[s]), id]);
    });
  }

  /** Gizli gez: yetkilinin rozeti, özel parçaları ve efektleri başkalarına görünmez. */
  async setIncognito(id, on) {
    if (typeof on !== 'boolean') throw new UserError('Geçersiz istek.');
    const r = await this.db.q('UPDATE users SET incognito = ? WHERE id = ? AND role IS NOT NULL', [on ? 1 : 0, id]);
    if (!r.affectedRows) throw new UserError('Bu ayar yetkililere özel.', 403);
  }

  get cfg() { return this.S.cfg || this.S.defaultConfig(); }

  /** seen: oyuncunun ekranda gördüğü fiyat */
  async buy(id, itemId, seen) {
    const { ITEM } = this.S, { hidden } = this.cfg;
    const item = typeof itemId === 'string' && Object.hasOwn(ITEM, itemId) ? ITEM[itemId] : null;
    if (!item || item.rank || !item.price || hidden.includes(itemId)) throw new UserError('Bu parça satılık değil.');
    const price = this.S.priceOf(item.id, this.S.dayKey(this.now()), this.cfg, this.now()), at = new Date(this.now());
    if (seen !== undefined && seen !== price) throw new UserError(`Fiyat değişti: ${item.name} artık ${price} coin.`, 409);
    await this.db.tx(async (q) => {
      const [u] = await q('SELECT coins FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      const [own] = await q('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?', [id, item.id]);
      if (own) throw new UserError('Bu parça zaten sende.');
      if (item.tintOf) {
        const [base] = await q('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?', [id, item.tintOf]);
        if (!base) throw new UserError(`Önce ${ITEM[item.tintOf].name} almalısın.`);
      }
      if (u.coins < price) throw new UserError(`${price - u.coins} coin daha gerekiyor.`);
      // Yönetici parçayı geri aldıysa ikinci alış defterde ayrı satır olur
      const [old] = await q("SELECT 1 FROM wallet_tx WHERE user_id = ? AND source = 'shop' AND ref = ?", [id, item.id]);
      await q('INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [id, -price, 'shop', old ? `${item.id}:${at.getTime()}` : item.id, at]);
      await q('INSERT INTO inventory VALUES (?, ?, ?, ?)', [id, item.id, 'shop', at]);
      await q('UPDATE users SET coins = coins - ? WHERE id = ?', [price, id]);
    });
  }

  /** Karakter paketi: eksik parçaların hepsi tek seferde alınır. seen: ekrandaki fiyat */
  async buySet(id, setId, seen) {
    const { S } = this, at = new Date(this.now());
    await this.db.tx(async (q) => {
      const [u] = await q('SELECT coins FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      const owned = (await q('SELECT item_id FROM inventory WHERE user_id = ?', [id])).map((r) => r.item_id), o = S.setOffer(setId, owned, this.cfg, this.now());
      if (!o) throw new UserError('Bu paket satılık değil.');
      if (!o.items.length) throw new UserError('Bu paketin hepsi zaten sende.');
      if (seen !== o.price) throw new UserError(`Fiyat değişti: paket artık ${o.price} coin.`, 409);
      if (u.coins < o.price) throw new UserError(`${o.price - u.coins} coin daha gerekiyor.`);
      await q('INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [id, -o.price, 'shop', `${setId}:${at.getTime()}`, at]);
      for (const item of o.items) await q('INSERT INTO inventory VALUES (?, ?, ?, ?)', [id, item, 'shop', at]);
      await q('UPDATE users SET coins = coins - ? WHERE id = ?', [o.price, id]);
    });
  }

  async quests(id) {
    const now = this.now(), { S } = this, day = S.dayKey(now), week = S.weekKey(now);
    const rows = await this.db.q('SELECT quest_id, progress FROM quest_progress WHERE user_id = ? AND day IN (?, ?)', [id, day, week]);
    const ach = Object.fromEntries((await this.db.q('SELECT ach_id, progress FROM achievements WHERE user_id = ?', [id])).map((r) => [r.ach_id, r.progress]));
    const [u] = await this.db.q('SELECT streak, streak_day FROM users WHERE id = ?', [id]);
    const missed = u?.streak_day ? S.daysBetween(u.streak_day, day) - 1 : 0, today = u?.streak_day === day;
    const [club] = await this.db.q('SELECT 1 FROM club_members WHERE user_id = ?', [id]), live = S.liveSeason(this.cfg, now);
    const show = (list) => list.map((x) => ({ id: x.id, text: x.text, goal: x.goal, coins: x.coins, progress: Math.min(x.goal, got[x.id] || 0) }));
    const got = Object.fromEntries(rows.map((r) => [r.quest_id, r.progress]));
    const [{ earned }] = await this.db.q("SELECT COALESCE(SUM(delta), 0) AS earned FROM wallet_tx WHERE user_id = ? AND source = 'race' AND created_at >= ?", [id, new Date(this.S.dayStart(now))]);
    return {
      resetsAt: this.S.dayStart(now) + 86400e3, earned, cap: this.cfg.race.cap * (this.cfg.event.until > now ? 2 : 1),
      list: show(S.questsFor(id, day, this.cfg)), weekly: show(S.weeklyFor(id, week, this.cfg)), season: live?.quests ? { name: live.name, list: show(S.seasonQuests(this.cfg, now, !!club)) } : null, weekResetsAt: S.weekStart(now) + 7 * 86400e3,
      // step: bugünkü basamak; done: bugün alındı mı
      streak: { step: today ? u.streak : u?.streak_day ? S.nextStreak(u.streak, missed) : 1, done: today },
      achievements: S.ACHIEVEMENTS.map((a) => ({ id: a.id, progress: ach[a.id] || 0, tier: S.tierOf(a, ach[a.id] || 0) })),
    };
  }

  /** Süren sezondaki yeri; sezon yoksa null. */
  async season(id) {
    const now = this.now(), { S } = this, live = S.liveSeason(this.cfg, now);
    if (!live) return null;
    const [r] = await this.db.q('SELECT points, day, day_points, day_bot FROM season_progress WHERE user_id = ? AND season = ?', [id, live.id]), today = r && r.day === S.dayKey(now);
    return { id: live.id, until: this.cfg.season.until, points: r ? r.points : 0, day: today ? r.day_points : 0, dayBot: today ? r.day_bot : 0 };
  }

  async leaderboard(board, id) {
    const { S, db } = this;
    const mapId = board.startsWith('map:') ? board.slice(4) : null;
    if (mapId ? !S.MAPS.some((m) => m.id === mapId && m.timed) : board !== 'week' && board !== 'all' && board !== 'league') throw new UserError('Bilinmeyen tablo.');
    const now = this.now(), week = new Date(S.weekStart(now)), hit = this.cache.get(board);
    let rows = hit && now - hit.at < 60000 ? hit.rows : null;
    if (!rows) {
      const ok = `u.nick IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until < ${db.pool.escape(new Date(now))})`;
      const cols = 'u.id, u.nick, u.tag, u.crowns';
      if (mapId) rows = await db.q(`SELECT ${cols}, b.time_ms AS v FROM map_bests b JOIN users u ON u.id = b.user_id WHERE b.map_id = ? AND ${ok} ORDER BY b.time_ms, b.created_at LIMIT 50`, [mapId]);
      else if (board === 'league') rows = await db.q(`SELECT ${cols}, r.points AS v FROM ranks r JOIN users u ON u.id = r.user_id WHERE r.season = ? AND ${ok} ORDER BY r.points DESC, r.wins DESC, u.id LIMIT 50`, [S.monthKey(now)]);
      else if (board === 'all') rows = await db.q(`SELECT ${cols}, u.crowns AS v FROM users u WHERE u.crowns > 0 AND ${ok} ORDER BY u.crowns DESC, u.id LIMIT 50`);
      else rows = await db.q(`SELECT ${cols}, w.v FROM (SELECT user_id, SUM(crowns) AS v, MAX(id) AS last FROM race_results WHERE created_at >= ? AND crowns > 0 GROUP BY user_id) w JOIN users u ON u.id = w.user_id WHERE ${ok} ORDER BY w.v DESC, w.last LIMIT 50`, [week]);
      this.cache.set(board, { at: now, rows });
    }
    let mine = null;
    if (id) {
      const [m] = mapId ? await db.q('SELECT time_ms AS v FROM map_bests WHERE map_id = ? AND user_id = ?', [mapId, id])
        : board === 'league' ? await db.q('SELECT points AS v FROM ranks WHERE user_id = ? AND season = ?', [id, S.monthKey(now)])
        : board === 'all' ? await db.q('SELECT crowns AS v FROM users WHERE id = ?', [id])
          : await db.q('SELECT COALESCE(SUM(crowns), 0) AS v FROM race_results WHERE user_id = ? AND created_at >= ?', [id, week]);
      mine = m && m.v ? m.v : null;
    }
    return {
      board, mine, resetsAt: board === 'week' ? week.getTime() + 7 * 86400e3 : board === 'league' ? S.monthEnd(now) : null,
      rows: rows.map((r) => ({ nick: r.nick, tag: r.tag, level: S.levelOf(r.crowns), value: r.v, me: r.id === id })),
    };
  }

  /** Hesabı ve bağlı tüm kayıtları siler. */
  async remove(id) {
    await this.db.tx((q) => this.erase(q, id));
    this.cache.clear();
  }
  async erase(q, id) {
    const [u] = await q('SELECT nick, tag FROM users WHERE id = ?', [id]), who = u?.nick ? `${u.nick}#${u.tag}` : '';
    await leaveClub(q, id);
    await q("DELETE m FROM mails m JOIN mail_to t ON t.mail_id = m.id WHERE m.audience = 'one' AND t.user_id = ?", [id]);
    await q('DELETE FROM users WHERE id = ?', [id]);
    await q('UPDATE reports SET reporter_name = NULL WHERE reporter_id IS NULL AND reporter_name = ?', [who]);
    await q('UPDATE admin_log SET target_name = NULL, old_value = IF(action IN (\'nick\', \'rename\'), NULL, old_value), new_value = IF(action = \'rename\', NULL, new_value) WHERE target_id = ?', [id]);
    await q('UPDATE admin_log SET actor_name = NULL WHERE actor_id = ?', [id]);
  }
}
const pickLook = (u) => Object.fromEntries(SLOT_KEYS.map((k) => [k, u[k]]));

module.exports = { Members, SLOT_KEYS, pickLook };
