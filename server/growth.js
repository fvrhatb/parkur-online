'use strict';
// Tur sonunda seri, başarım ve sezon ilerlemesi. Hepsi Rewards.settleOne içindeki
// aynı işlemde yazılır; ödeme wallet_tx anahtarıyla bir kez yapılır.

/** Günün ilk turu: seriyi ilerletir. Bugün zaten oynandıysa null. */
async function streak(q, S, { id, u, day, pay }) {
  if (u.streak_day === day) return null;
  const missed = u.streak_day ? S.daysBetween(u.streak_day, day) - 1 : 0;
  if (missed < 0) return null;
  const step = u.streak_day ? S.nextStreak(u.streak, missed) : 1, coins = S.STREAK_COINS[step - 1];
  await q('UPDATE users SET streak = ?, streak_day = ? WHERE id = ?', [step, day, id]);
  return { step, coins: (await pay(coins, 'streak', day)) ? coins : 0 };
}

/** counts: { başarım: bu turdaki artış }, abs: { başarım: hesaptaki toplam }. */
async function achieve(q, S, { id, counts, abs, pay, only = null }) {
  const rows = await q('SELECT ach_id, progress FROM achievements WHERE user_id = ?', [id]);
  const had = Object.fromEntries(rows.map((r) => [r.ach_id, r.progress])), done = [], write = [];
  for (const a of S.ACHIEVEMENTS) {
    if (only && a.id !== only) continue;
    const before = had[a.id] || 0, top = a.goals[2];
    if (before >= top) continue;
    const total = a.id === 'maps' ? (await q('SELECT COUNT(DISTINCT map_id) AS n FROM race_results WHERE user_id = ?', [id]))[0].n : abs[a.id];
    const now = Math.min(top, a.abs ? Math.max(before, total || 0) : before + (counts[a.id] || 0));
    if (now === before) continue;
    write.push([id, a.id, now]);
    for (let t = S.tierOf(a, before) + 1; t <= S.tierOf(a, now); t++) {
      const coins = S.TIER_COINS[t - 1];
      done.push({ id: a.id, name: a.name, tier: t, coins: (await pay(coins, 'ach', `${a.id}:${t}`)) ? coins : 0 });
    }
  }
  if (write.length) await q('INSERT INTO achievements (user_id, ach_id, progress) VALUES ? ON DUPLICATE KEY UPDATE progress = VALUES(progress)', [write]);
  return done;
}

/** Sezon puanı. bots: ödül şartı sağlanmayan botlu tur, puan yarımdır. */
async function season(q, S, { id, row, race, day, bots, quests, pay, at }) {
  const cfg = race.cfg, live = S.liveSeason(cfg, race.startedAt ?? race.endedAt);
  if (!live) return null;
  const P = cfg.points, [had] = await q('SELECT points, day, day_points, day_bot FROM season_progress WHERE user_id = ? AND season = ?', [id, live.id]);
  const before = had ? had.points : 0, today = had && had.day === day ? had : { day_points: 0, day_bot: 0 };
  let gain = S.roundPoints(row, P), bot = 0;
  if (bots) gain = bot = Math.max(0, Math.min(Math.floor(gain / 2), S.DAY_BOT_POINTS - today.day_bot));
  gain = Math.max(0, Math.min(gain, S.DAY_POINTS - today.day_points));
  bot = Math.min(bot, gain);
  const extra = quests.reduce((n, x) => n + (x.week ? P.weekly : P.daily), 0), max = live.steps.length * S.STEP_POINTS;
  const points = Math.min(max, before + gain + extra), from = S.stepOf(live, before), to = S.stepOf(live, points), got = [];
  await q('REPLACE INTO season_progress (user_id, season, points, day, day_points, day_bot) VALUES (?, ?, ?, ?, ?, ?)', [id, live.id, points, day, today.day_points + gain, today.day_bot + bot]);
  for (let n = from + 1; n <= to; n++) {
    const r = live.steps[n - 1];
    if (r.item) await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [id, r.item, 'season', at]);
    else if (!(await pay(r.coins, 'season', `${live.id}:${n}`))) continue;
    got.push({ step: n, ...r });
  }
  return { id: live.id, name: live.name, points, gain: points - before, step: to, steps: live.steps.length, got, capped: !gain && points < max };
}
module.exports = { streak, achieve, season };
