'use strict';
// Tur sonucunu üyelere işler. Aynı tur ikinci kez gelirse hiçbir şey değişmez.
const growth = require('./growth');

class Rewards {
  /** growing: seri, başarım, haftalık görev ve sezon da işlensin mi. */
  constructor({ db, S, clubs = null, trials = null, now = Date.now, growing = true, delays = [2000, 10000, 30000, 120000] }) {
    Object.assign(this, { db, S, clubs, trials, now, growing, delays, pending: new Set(), closing: false });
  }

  /**
   * Her turun sonunda bir kez çağrılır (bkz. Room.settle).
   * race: { raceId, showId, round, mapId, kind, timed, final, practice, single, startedAt, endedAt, cfg, entrants, memberCount, rows }
   * rows: [{ userId|null, place, time|null, qualified, won, active, pushes, doors, grabs, escapes, tails, dives, falls, crown, close }]
   * Uygunluk şov başındaki kadroya göredir; taç yalnızca finali kazanana verilir.
   * onDone(row, özet) her satır için çağrılır; misafirde özet ne kaçırdığını söyler.
   */
  settle(race, onDone) {
    const job = this.run(race, onDone).finally(() => this.pending.delete(job));
    this.pending.add(job);
    return job;
  }
  /** Sunucu kapanırken: yazılmayı bekleyen ödüller bitene ya da süre dolana kadar bekler. */
  async flush(ms = 8000) {
    this.closing = true;
    for (const wake of [...(this.sleepers || [])]) wake();
    let t;
    await Promise.race([Promise.allSettled([...this.pending]), new Promise((r) => { t = setTimeout(r, ms); })]);
    clearTimeout(t);
    return this.pending.size;
  }
  /** Başka bir ödül yazımı (lig, turnuva): olmazsa yeniden dener, kapanışta beklenir. Sonuç yazılamazsa null döner. */
  work(label, fn) {
    const run = async () => {
      for (let i = 0; ; i++) {
        try { return await fn(); } catch (e) {
          if (i >= this.delays.length) { console.error('[ödül] yazılamadı', label, e.code || e.message); return null; }
          await this.sleep(this.delays[i]);
        }
      }
    };
    const job = run().finally(() => this.pending.delete(job));
    this.pending.add(job);
    return job;
  }
  /** Yeniden denemeden önceki bekleme; kapanışta kısa kesilir. */
  sleep(ms) {
    return new Promise((r) => {
      const list = this.sleepers ||= new Set(), done = () => { clearTimeout(t); list.delete(done); r(); };
      const t = setTimeout(done, this.closing ? Math.min(ms, 500) : ms);
      list.add(done);
    });
  }
  /** Alıştırma: yalnızca ilk bitirişte coin. */
  async lesson(race, onDone) {
    const { S } = this;
    for (const row of race.rows) {
      if (row.bot || row.time === null) continue;
      if (!row.userId) { onDone(row, { guest: true, lesson: true, crowns: 0, coins: S.LESSON_COINS }); continue; }
      try {
        const coins = await this.db.tx(async (q) => {
          const [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [row.userId]);
          if (!u) return 0;
          const r = await q('INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [row.userId, S.LESSON_COINS, 'lesson', 'done', new Date(race.endedAt)]);
          if (r.affectedRows) await q('UPDATE users SET coins = coins + ? WHERE id = ?', [S.LESSON_COINS, row.userId]);
          return r.affectedRows ? S.LESSON_COINS : 0;
        });
        onDone(row, { lesson: true, crowns: 0, coins });
      } catch (e) { console.error('[ödül] alıştırma yazılamadı', e.code || e.message); }
    }
  }
  /** Süre yarışı: süre, hayalet ve madalya. Taç, görev, sezon ve kulüp ilerlemez. */
  async trial(race, onDone) {
    const { S } = this;
    await Promise.all(race.rows.map(async (row) => {
      if (row.bot || row.time === null) return;
      const map = S.MAPS.find((m) => m.id === race.mapId);
      if (row.time < S.minRaceTime(map)) return;
      if (!row.userId) { onDone(row, { trial: true, guest: true, crowns: 0, coins: 0, ms: row.time, medal: S.trialMedal(map.id, row.time) }); return; }
      for (let i = 0; ; i++) {
        try {
          const out = await this.trials.save(row.userId, map.id, row.time, race.trial);
          if (out) onDone(row, { trial: true, crowns: 0, ...out });
          return;
        } catch (e) {
          if (i >= this.delays.length) { console.error('[ödül] süre yazılamadı', race.raceId, e.code || e.message); return; }
          console.error('[ödül] süre yeniden denenecek', e.code || e.message);
          await this.sleep(this.delays[i]);
        }
      }
    }));
  }
  async run(race, onDone) {
    if (race.lesson) return this.lesson(race, onDone);
    if (race.trial) return this.trial(race, onDone);
    const { S } = this, map = S.MAPS.find((m) => m.id === race.mapId) || S.EXTRA_MAPS.find((m) => m.id === race.mapId);
    const cfg = race.cfg || S.cfg || S.defaultConfig();
    const mult = cfg.event.until > (race.startedAt ?? race.endedAt) ? 2 : 1;
    race = { ...race, cfg, double: mult === 2, cap: cfg.race.cap * mult, coins: (row) => (race.extra ? S.extraCoins(race.extra, row) : S.roundCoins(row, race.final, cfg.race)) * mult };
    // Ayrı modlarda az kişiyle ya da tek başına oynayan da yarım coin alır
    if (race.extra) race.small = true;
    const entrants = race.entrants ?? race.rows.length;
    const members = new Set(race.rows.map((r) => r.userId).filter(Boolean)), memberCount = race.memberCount ?? members.size;
    await Promise.all(race.rows.map(async (row) => {
      if (row.bot) return;
      const legit = (row.time === null || row.time >= S.minRaceTime(map)) && row.active !== false && !race.practice && !race.single;
      if (!row.userId) {
        const full = S.isEligible(entrants, memberCount + 1);
        if (legit && (full || race.bots || race.small)) onDone(row, { guest: true, crowns: full && row.won ? 1 : 0, coins: full ? race.coins(row) : S.botCoins(race.coins(row)) });
        return;
      }
      const eligible = legit && S.isEligible(entrants, memberCount);
      for (let i = 0; ; i++) {
        try {
          const out = await this.settleOne(race, row, map, eligible, legit, [...members]);
          if (out) onDone(row, out);
          return;
        } catch (e) {
          if (i >= this.delays.length) { console.error('[ödül] yazılamadı', race.raceId, e.code || e.message); return; }
          await this.sleep(this.delays[i]);
        }
      }
    }));
  }

  settleOne(race, row, map, eligible, legit, members) {
    const { S } = this, id = row.userId, at = new Date(race.endedAt), day = S.dayKey(race.endedAt);
    const finished = row.time !== null;
    return this.db.tx(async (q) => {
      const [u] = await q('SELECT crowns, coins, wins, podiums, streak, streak_day FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) return null;
      const crowns = eligible && row.won ? 1 : 0;
      const [{ earned }] = await q("SELECT COALESCE(SUM(delta), 0) AS earned FROM wallet_tx WHERE user_id = ? AND source = 'race' AND created_at >= ?", [id, new Date(S.dayStart(race.endedAt))]);
      // Yeterli gerçek oyuncu yoksa botlu turda yalnızca yarım coin
      const due = eligible ? race.coins(row) : legit && (race.bots || race.small) ? S.botCoins(race.coins(row)) : 0;
      const coins = Math.max(0, Math.min(due, race.cap - earned));

      const ins = await q('INSERT IGNORE INTO race_results (race_id, user_id, map_id, place, racers, time_ms, crowns, coins, created_at, show_id, round, qualified, fixes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [race.raceId, id, race.mapId, row.place, race.rows.length, row.time, crowns, coins, at, race.showId || null, race.round || null, row.qualified ? 1 : 0, Math.min(65535, row.fixes || 0)]);
      if (!ins.affectedRows) return null;

      let total = 0;
      const pay = async (delta, source, ref) => {
        if (!delta) return false;
        // Seviye ya da görev daha önce ödendiyse tur ödülünün kalanı yine yazılmalı
        const r = await q('INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [id, delta, source, ref, at]);
        if (!r.affectedRows) return false;
        total += delta;
        return true;
      };
      await pay(coins, 'race', race.raceId);

      // Haftalık modun haftada bir verilen ödülü
      const weekly = race.weekly && legit && (eligible || race.bots) && await pay(S.WEEKLY_COINS, 'mode', S.weekKey(race.endedAt)) ? S.WEEKLY_COINS : 0;

      const from = S.levelOf(u.crowns), to = S.levelOf(u.crowns + crowns), levels = [];
      for (let n = from + 1; n <= to; n++) {
        const r = S.levelReward(n);
        if (r.coins) { if (!(await pay(r.coins, 'level', String(n)))) r.coins = 0; }
        else await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [id, r.item, 'level', at]);
        levels.push({ level: n, ...r });
      }

      const club = eligible && this.growing ? await this.withClub(q, id, members) : { in: false, mate: false };
      const withFriend = eligible && await this.withFriend(q, id, members), podium = eligible && race.final && !race.extra && row.place <= 3 ? 1 : 0;
      const metrics = S.questMetrics(row, race, withFriend, club.mate), quests = [];
      if (eligible) {
        quests.push(...await this.advanceQuests(q, id, day, S.questsFor(id, day, race.cfg), metrics, pay));
        const week = S.weekKey(race.endedAt);
        if (this.growing) quests.push(...(await this.advanceQuests(q, id, week, [...S.weeklyFor(id, week, race.cfg), ...S.seasonQuests(race.cfg, race.startedAt ?? race.endedAt, club.in)], metrics, pay)).map((x) => ({ ...x, week: true })));
      }

      let best = false;
      if (finished && race.timed !== false && !race.rule && S.twistList(race.twist).every((x) => x.plain) && row.time >= S.minRaceTime(map)) {
        const [b] = await q('SELECT time_ms FROM map_bests WHERE map_id = ? AND user_id = ?', [race.mapId, id]);
        if (!b || row.time < b.time_ms) {
          await q('REPLACE INTO map_bests VALUES (?, ?, ?, ?)', [race.mapId, id, row.time, at]);
          best = true;
        }
      }
      const more = {};
      if (race.extra && legit) await this.extra(q, race, row, { id, at, pay, more });
      if (this.growing && legit && (eligible || race.bots)) {
        more.streak = await growth.streak(q, S, { id, u, day, pay });
        if (eligible) {
          const counts = {
            ...metrics, quest: quests.length, day: more.streak ? 1 : 0, best: best ? 1 : 0, close: row.close ? 1 : 0,
            first: race.kind === 'race' && !race.final && finished && row.place === 1 ? 1 : 0, clean: finished && row.falls === 0 && race.rule !== 'tekcan' ? 1 : 0,
          };
          more.achievements = [...(more.achievements || []), ...await growth.achieve(q, S, { id, counts, abs: { win: u.wins + crowns, podium: u.podiums + podium }, pay })];
        }
        more.season = await growth.season(q, S, { id, row, race, day, bots: !eligible, quests, pay, at });
      }
      if (eligible && row.qualified && this.clubs) more.club = await this.clubs.count(q, id, race.endedAt);
      await q('UPDATE users SET coins = coins + ?, crowns = crowns + ?, wins = wins + ?, races = races + 1, finishes = finishes + ?, podiums = podiums + ? WHERE id = ?',
        [total, crowns, crowns, row.qualified ? 1 : 0, podium, id]);
      return { eligible, mode: race.extra?.mode, bots: race.bots || 0, active: row.active !== false, practice: !!race.practice, single: !!race.single, crowns, coins, weekly, double: race.double, capped: coins < due, levels, quests, best, ...more, balance: u.coins + total, level: to };
    });
  }

  /** Patron yenme ve gece kazanma sayıları, patronun ilk yeniş hediyesi. Az kişiyle ve botla da sayılır. */
  async extra(q, race, row, { id, at, pay, more }) {
    const { S } = this, x = race.extra, b = x.mode === 'boss' ? S.BOSSES[x.level] : null, key = b ? 'boss_' + b.id : 'night';
    if (b ? !x.won : x.won !== row.pid) return;
    more.achievements = await growth.achieve(q, S, { id, counts: { [key]: 1 }, abs: {}, pay, only: key });
    if (!b) return;
    const r = await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [id, b.prize, 'boss', at]);
    more.boss = { level: x.level, item: r.affectedRows ? b.prize : null };
  }

  async withFriend(q, id, members) {
    const others = members.filter((m) => m !== id);
    return others.length > 0 && (await q("SELECT 1 FROM friendships WHERE user_id = ? AND status = 'friend' AND other_id IN (?) LIMIT 1", [id, others])).length > 0;
  }
  /** in: kulübü var, mate: bu turda kulübünden başka biri de oynadı. */
  async withClub(q, id, members) {
    const rows = await q('SELECT m.user_id FROM club_members me JOIN club_members m ON m.club_id = me.club_id WHERE me.user_id = ? AND m.user_id IN (?)', [id, members]);
    return { in: rows.length > 0, mate: rows.length > 1 };
  }
  /** day: gün ya da hafta anahtarı. */
  async advanceQuests(q, id, day, list, metrics, pay) {
    const done = [];
    for (const quest of list) {
      const add = metrics[quest.metric] || 0;
      if (!add) continue;
      const [p] = await q('SELECT progress FROM quest_progress WHERE user_id = ? AND day = ? AND quest_id = ?', [id, day, quest.id]);
      const before = p ? p.progress : 0;
      if (before >= quest.goal) continue;
      const after = Math.min(quest.goal, before + add);
      await q('REPLACE INTO quest_progress VALUES (?, ?, ?, ?)', [id, day, quest.id, after]);
      if (after >= quest.goal) {
        const paid = await pay(quest.coins, 'quest', day + ':' + quest.id);
        done.push({ text: quest.text, coins: paid ? quest.coins : 0 });
      }
    }
    return done;
  }
}
module.exports = { Rewards };
