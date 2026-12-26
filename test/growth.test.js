const test = require('node:test');
const assert = require('node:assert');
const { load, openDb } = require('./helper');
const { Members } = require('../server/members');
const { Rewards } = require('../server/rewards');
const { Settings } = require('../server/settings');
const { Parties } = require('../server/party');
const { RoomManager } = require('../server/RoomManager');

const DAY = 86400e3, T0 = Date.UTC(2026, 11, 21, 9);   // pazartesi 12.00

test('seri, hafta anahtarı ve başarım tanımları', async () => {
  const S = await load();
  assert.equal(S.nextStreak(3, 0), 4); assert.equal(S.nextStreak(7, 0), 7); assert.equal(S.nextStreak(5, 1), 4); assert.equal(S.nextStreak(2, 9), 1);
  assert.equal(S.weekKey(T0), S.weekKey(T0 + 6 * DAY)); assert.notEqual(S.weekKey(T0), S.weekKey(T0 + 7 * DAY)); assert.ok(S.weekKey(T0).length <= 10);
  assert.equal(S.ACHIEVEMENTS.length, 24); assert.equal(new Set(S.ACHIEVEMENTS.map((a) => a.id)).size, 24);
  for (const a of S.ACHIEVEMENTS) assert.ok(a.goals.length === 3 && a.goals[0] < a.goals[1] && a.goals[1] < a.goals[2] && a.id.length <= 16);
  const seen = new Set();
  for (let u = 1; u < 300; u++) { const w = S.weeklyFor(u, 'w20261221'); assert.equal(new Set(w.map((x) => x.id)).size, 3); for (const x of w) { seen.add(x.id); assert.ok(x.coins > 0); } }
  assert.equal(seen.size, S.WEEKLY.length);
  for (const s of S.SEASONS) {
    const items = s.steps.filter((x) => x.item).map((x) => x.item);
    assert.equal(s.steps.length, 30); assert.equal(items.length, 12); assert.equal(new Set(items).size, 12);
    for (const id of items) assert.equal(S.ITEM[id].season, s.id);
    assert.equal(S.ITEMS.filter((i) => i.season === s.id).length, 12); assert.ok(S.MAPS.some((m) => m.id === s.map));
  }
});

test('ödüller: seri, haftalık, başarım ve sezon; tekrar ödenmez, botta görev ilerlemez', async (t) => {
  const db = await openDb(t), S = await load(), clock = { t: T0 };
  const settings = new Settings({ db, S, now: () => clock.t }), rewards = new Rewards({ db, S, now: () => clock.t, delays: [] }), members = new Members({ db, S, now: () => clock.t });
  const ids = [];
  for (const n of ['a', 'b', 'c']) ids.push((await db.q('INSERT INTO users (google_sub, nick, tag, created_at, seen_at) VALUES (?, ?, ?, NOW(), NOW())', [n, 'Uye' + n, '0001'])).insertId);
  let k = 0;
  const play = async ({ me = {}, race = {}, id } = {}) => {
    let out; const raceId = id || 'r' + k++;
    const base = (i) => ({ userId: ids[i], place: i + 1, time: 90000 + i, qualified: i < 2, won: false, active: true, pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 1, crown: false, close: false });
    await rewards.settle({ raceId, showId: 's', round: 1, mapId: 'seker', kind: 'race', timed: true, final: false, startedAt: clock.t - 1000, endedAt: clock.t, cfg: S.cfg, entrants: 3, memberCount: 3, bots: 0, rows: [{ ...base(0), ...me }, base(1), base(2)], ...race },
      (row, r) => { if (row.userId === ids[0]) out = r; });
    return out;
  };
  const coins = async () => (await db.q('SELECT coins FROM users WHERE id = ?', [ids[0]]))[0].coins;
  const wallet = async () => Number((await db.q('SELECT SUM(delta) AS n FROM wallet_tx WHERE user_id = ?', [ids[0]]))[0].n);

  let r = await play({ me: { dives: 60, falls: 0, close: true } });
  assert.deepEqual(r.streak, { step: 1, coins: 20 }); assert.equal(r.season, null, 'sezon kapalı');
  assert.deepEqual(r.achievements.map((a) => a.id).sort(), ['close', 'dive', 'first']); assert.ok(r.achievements.every((a) => a.tier === 1 && a.coins === 50));
  assert.equal(await play({ id: 'r0' }), undefined, 'aynı tur ikinci kez işlenmez');
  assert.equal((await play()).streak, null, 'günde bir kez');
  clock.t += DAY; assert.equal((await play()).streak.step, 2);
  clock.t += 3 * DAY; assert.equal((await play()).streak.step, 1, 'iki gün kaçtı');
  assert.equal(await coins(), await wallet());

  // Sezon: tur başına puan, günlük sınır, botlu turda yarım
  assert.throws(() => settings.checks.season({ id: 'yok', until: clock.t + DAY }, clock.t));
  assert.throws(() => settings.checks.season({ id: 'uzay', until: clock.t + 500 * DAY }, clock.t));
  settings.apply('season', { id: 'uzay', until: clock.t + 20 * DAY });
  S.cfg = { ...S.cfg, quests: Object.fromEntries(Object.keys(S.cfg.quests).map((q) => [q, 0])) };
  clock.t += DAY;
  const bot = { race: { bots: 7, memberCount: 1, entrants: 1 } };
  const qBefore = await db.q('SELECT * FROM quest_progress WHERE user_id = ?', [ids[0]]), aBefore = await db.q('SELECT * FROM achievements WHERE user_id = ?', [ids[0]]);
  r = await play(bot); assert.equal(r.season.gain, 7); assert.ok(r.streak, 'seri botlu turda da sürer');
  for (let i = 0; i < 6; i++) r = await play(bot);
  assert.equal((await members.season(ids[0])).points, 30, 'botlu turlardan günde en çok 30'); assert.ok(r.season.capped);
  assert.deepEqual(await db.q('SELECT * FROM quest_progress WHERE user_id = ?', [ids[0]]), qBefore); assert.deepEqual(await db.q('SELECT * FROM achievements WHERE user_id = ?', [ids[0]]), aBefore);
  let extra = 0;
  for (let i = 0; i < 8; i++) { r = await play(); extra += r.quests.reduce((n, q) => n + (q.week ? 100 : 25), 0); }
  const s = await members.season(ids[0]);
  assert.equal(s.day, 100); assert.equal(s.points, 100 + extra);
  assert.ok((await db.q("SELECT 1 FROM inventory WHERE user_id = ? AND item_id = 'pat_space'", [ids[0]])).length, 'ilk basamak ödülü');
  await members.setLook(ids[0], { color: 0, look: { pattern: 'pat_space' } });
  await assert.rejects(members.setLook(ids[0], { color: 0, look: { back: 'back_rocket' } }), /sende yok/);
  await assert.rejects(members.buy(ids[0], 'hat_astro'), /satılık değil/);

  // Son basamağa kadar her ödül bir kez
  await db.q('UPDATE season_progress SET points = 2990 WHERE user_id = ?', [ids[0]]);
  await db.q("INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, 1, 'x', 'x', NOW())", [ids[0]]); await db.q('UPDATE users SET coins = coins + 1 WHERE id = ?', [ids[0]]);
  clock.t += DAY; r = await play();
  assert.equal(r.season.points, 3000); assert.deepEqual(r.season.got.map((g) => g.item), ['hat_astro']);
  clock.t += DAY; r = await play(); assert.equal(r.season.gain, 0); assert.ok(!r.season.capped); assert.equal(r.season.got.length, 0);
  assert.equal(await coins(), await wallet());
  // Süre bitince puan gelmez, parça kalır
  clock.t += 30 * DAY; r = await play(); assert.equal(r.season, null); assert.equal(await members.season(ids[0]), null);
  assert.ok((await members.me(ids[0])).items.includes('hat_astro'));

  const q = await members.quests(ids[0]);
  assert.equal(q.weekly.length, 3); assert.equal(q.achievements.length, 24); assert.equal(q.streak.done, true); assert.equal(q.achievements.find((a) => a.id === 'dive').tier, 1);
  // Bir görev dolarken haftalık da ilerliyor
  S.cfg = S.defaultConfig(); clock.t += 7 * DAY;
  const w = S.weeklyFor(ids[0], S.weekKey(clock.t), S.cfg), all = { pushes: 50, doors: 50, grabs: 50, escapes: 50, tails: 50, dives: 50, crown: true, won: true };
  for (let i = 0; i < 31; i++) await play({ me: all, race: { kind: i % 2 ? 'survival' : 'final', final: !(i % 2) } });
  const after = await members.quests(ids[0]);
  for (const x of w.filter((x) => !['w_friend', 'w_team'].includes(x.id))) assert.equal(after.weekly.find((y) => y.id === x.id).progress, x.goal, x.id);
  assert.equal(await coins(), await wallet());
  await members.remove(ids[0]);
  for (const tb of ['achievements', 'season_progress']) assert.equal((await db.q(`SELECT 1 FROM ${tb} WHERE user_id = ?`, [ids[0]])).length, 0);
});

test('grup: davet, lider, süre, ayrılma ve ortak oda', async () => {
  const S = { ...(await load()), ...(await import('../shared/show.js')) }, clock = { t: 1e6 }, on = new Set([1, 2, 3, 4, 5, 6, 7, 8]), sent = [];
  const p = new Parties({ presence: { status: (id) => (on.has(id) ? 'online' : 'offline'), emit: (id, ev, d) => sent.push([id, ev, d]) }, brief: (id) => ({ nick: 'U' + id }), now: () => clock.t });
  assert.throws(() => p.accept(2, 1), /süresi doldu/);
  p.invite(1, 2); clock.t += 61000; assert.throws(() => p.accept(2, 1), /süresi doldu/);
  for (const i of [2, 3, 4, 5, 6]) { p.invite(1, i); p.accept(i, 1); }
  assert.equal(p.get(3).members.size, 6); assert.throws(() => p.invite(1, 7), /en fazla 6/);
  assert.throws(() => p.kick(2, 3), /lideri/); p.kick(1, 3); assert.equal(p.get(3), null);
  p.leave(1); assert.equal(p.get(2).leader, 2, 'liderlik devredilir');
  on.delete(4); p.offline(4); p.tick(); assert.ok(p.get(4)); clock.t += 20000; on.add(4); p.hello(4); clock.t += 40000; p.tick(); assert.ok(p.get(4), 'yenileyen kalır');
  on.delete(4); p.offline(4); clock.t += 50000; p.tick(); assert.equal(p.get(4), null);
  p.leave(5); p.leave(6); assert.equal(p.get(2), null, 'tek kişilik grup dağılır');

  const m = new RoomManager({ S, now: () => clock.t, makeOut: () => ({ room: () => {}, player: () => {}, kick: () => {} }) });
  const add = (r, id) => r.add({ ...m.profile({ name: 'P' + id }), key: 'u' + id });
  const a = m.create({ quick: true }); for (let i = 0; i < 17; i++) add(a, 100 + i);
  assert.equal(m.findQuick({ need: 3, keys: ['u1', 'u2', 'u3'] }), a);
  assert.notEqual(m.findQuick({ need: 4, keys: ['u1', 'u2', 'u3', 'u4'] }), a, 'grup sığmayan odaya gitmez');
  a.hold(['u2', 'u3'], 15000); assert.ok(add(a, 1)); assert.ok(a.full); assert.equal(add(a, 99), null, 'ayrılan yere başkası giremez');
  assert.ok(add(a, 2)); clock.t += 16000; assert.ok(add(a, 99), 'süre dolunca yer açılır'); assert.equal(add(a, 3), null);
});

test('tur sayaçları: dalış, düşme ve son sıradan geçme', async () => {
  const S = { ...(await load()), ...(await import('../shared/show.js')) }, clock = { t: 1e6 }, races = [];
  const m = new RoomManager({ S, now: () => clock.t, onRace: (r, x) => races.push(x), makeOut: () => ({ room: () => {}, player: () => {}, kick: () => {} }) });
  const room = m.create({}), ps = [1, 2, 3].map((i) => room.add(m.profile({ name: 'P' + i })));
  room.start(room.hostId);
  for (let i = 0; room.state !== 'RACING' && i < 2000; i++) { clock.t += 50; m.tick(); }
  const p = ps[0];
  for (const a of [4, 4, 2, 4, 0]) { clock.t += 60; room.move(p.id, [p.x, p.y, p.z, 0, a]); }
  assert.equal(p.dives, 2);
  p.z += 20; clock.t += 60; const sp = S.spawnPoint(room.map, 0, p.slot); room.move(p.id, [sp.x, sp.y, sp.z, 0, 0]); assert.equal(p.falls, 1);
  ps.forEach((x, i) => { x.active = true; x.cp = room.map.checkpoints.length; if (i < 2) x.finish = 50000 + i; });
  for (let i = 0; !races.length && i < 100; i++) { clock.t += 50; m.tick(); }
  assert.deepEqual(races[0].rows.map((r) => r.close), [false, true, false]);
});

test('kış sezonu: ek haftalık görevler, kulüpsüze kulüp görevi yok, basamak bir kez', async (t) => {
  const db = await openDb(t), S = await load(), clock = { t: T0 }, now = () => clock.t;
  S.cfg = { ...S.defaultConfig(), season: { id: 'kis', until: T0 + 40 * DAY } };
  const { Clubs } = require('../server/clubs'), { Presence } = require('../server/social');
  const clubs = new Clubs({ db, S, presence: new Presence(), now }), rewards = new Rewards({ db, S, clubs, now, delays: [] }), members = new Members({ db, S, now }), ids = [];
  for (const n of ['a', 'b', 'c']) ids.push((await db.q('INSERT INTO users (google_sub, nick, tag, crowns, coins, created_at, seen_at) VALUES (?, ?, ?, 99, 900, NOW(), NOW())', [n, 'Uye' + n, '0001'])).insertId);
  const names = async (id) => (await members.quests(id)).season.list.map((x) => x.id);
  assert.deepEqual(await names(ids[0]), ['k_buz', 'k_pist']);
  await clubs.create(ids[0], { name: 'Kartal', tag: 'KRT', icon: 'star', color: 1, mode: 'open' }); await clubs.join(ids[1], (await db.q('SELECT id FROM clubs'))[0].id);
  assert.deepEqual(await names(ids[0]), ['k_buz', 'k_pist', 'k_kulup']); assert.deepEqual(await names(ids[2]), ['k_buz', 'k_pist']);
  let k = 0;
  const play = async (who, over = {}) => {
    const out = {};
    await rewards.settle({ raceId: 'k' + k++, showId: 's', round: 1, mapId: 'seker', kind: 'race', timed: true, final: false, startedAt: clock.t - 1000, endedAt: clock.t, cfg: S.cfg, entrants: 3, memberCount: 3, ...over,
      rows: who.map((id, i) => ({ userId: id, place: i + 1, time: 90000 + i, qualified: true, won: false, active: true, pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 1, crown: false })) }, (row, r) => { out[row.userId] = r; });
    return out;
  };
  const got = async (id) => Object.fromEntries((await members.quests(id)).season.list.map((x) => [x.id, x.progress]));
  await play([ids[0], ids[2]]); assert.equal((await got(ids[0])).k_kulup, 0, 'kulüp arkadaşı yokken sayılmaz');
  await play(ids, { twist: 'buz' }); assert.deepEqual(await got(ids[0]), { k_buz: 1, k_pist: 0, k_kulup: 1 });
  const r = await play(ids, { mapId: 'pist', twist: 'buz' }); assert.deepEqual(await got(ids[0]), { k_buz: 2, k_pist: 1, k_kulup: 2 });
  assert.ok(r[ids[0]].quests.some((x) => x.text.startsWith('Buzlu') && x.coins === 250 && x.week));
  await play(ids, { bots: 5, entrants: 1, memberCount: 1 }); assert.equal((await got(ids[0])).k_kulup, 2, 'botlu tur sayılmaz');
  // Bütün yol: her basamak bir kez, parçaların hepsi gelir
  await db.q("DELETE FROM inventory WHERE user_id = ?", [ids[1]]);
  for (const turn of [1, 2]) for (let n = 1; n <= 30; n++) { await db.q("UPDATE season_progress SET points = ?, day_points = 0 WHERE season = 'kis' AND user_id = ?", [n * 100 - 5, ids[1]]); await play(ids); }
  const inv = (await db.q("SELECT item_id FROM inventory WHERE user_id = ? AND source = 'season'", [ids[1]])).map((x) => x.item_id); assert.deepEqual(inv.sort(), S.ITEMS.filter((x) => x.season === 'kis').map((x) => x.id).sort());
  const [{ n, d }] = await db.q("SELECT COUNT(*) AS n, COUNT(DISTINCT ref) AS d FROM wallet_tx WHERE user_id = ? AND source = 'season'", [ids[1]]); assert.equal(n, d); assert.equal(n, 18);
  clock.t += 7 * DAY; assert.deepEqual(await got(ids[0]), { k_buz: 0, k_pist: 0, k_kulup: 0 }, 'yeni hafta');
  S.cfg = { ...S.cfg, mapsOff: ['pist'], twists: { on: false } }; assert.deepEqual(await names(ids[0]), ['k_kulup']);
  S.cfg = { ...S.cfg, season: { id: 'uzay', until: clock.t + DAY } }; assert.equal((await members.quests(ids[0])).season, null);
});

test('masal sezonu: 12 parça birer basamakta, görevler ve arkadaşla kutlama', async (t) => {
  const db = await openDb(t), S = await load(), clock = { t: T0 }, now = () => clock.t, s = S.seasonOf('masal');
  S.cfg = { ...S.defaultConfig(), season: { id: 'masal', until: T0 + 40 * DAY } };
  const items = s.steps.filter((x) => x.item).map((x) => x.item);
  assert.equal(s.steps.length, 30); assert.deepEqual([...items].sort(), S.ITEMS.filter((x) => x.season === 'masal').map((x) => x.id).sort()); assert.equal(new Set(items).size, 12);
  assert.deepEqual(s.steps.filter((x) => x.coins).map((x) => x.coins), S.seasonOf('kis').steps.filter((x) => x.coins).map((x) => x.coins), 'önceki sezonla aynı coin');
  const ids = (cfg) => S.seasonQuests(cfg, T0, false).map((q) => q.id);
  assert.deepEqual(ids(S.cfg), ['m_yakala', 'm_hafta', 'm_kutla']); assert.deepEqual(ids({ ...S.cfg, hide: { on: false }, weekly: { on: false, pick: '' } }), ['m_kutla']);
  const rewards = new Rewards({ db, S, now, delays: [] }), members = new Members({ db, S, now }), us = [];
  for (const n of ['a', 'b', 'c']) us.push((await db.q('INSERT INTO users (google_sub, nick, tag, crowns, coins, created_at, seen_at) VALUES (?, ?, ?, 9, 0, NOW(), NOW())', [n, 'Uye' + n, '0001'])).insertId);
  let k = 0;
  const play = (over = {}, row = {}) => rewards.settle({ raceId: 'm' + k++, showId: 's', round: 1, mapId: 'seker', kind: 'race', timed: true, final: false, startedAt: clock.t - 1000, endedAt: clock.t, cfg: S.cfg, entrants: 3, memberCount: 3, ...over,
    rows: us.map((id, i) => ({ userId: id, place: i + 1, time: 90000 + i, qualified: true, won: false, active: true, pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 1, crown: false, ...(i === 0 && row) })) }, () => {});
  const got = async () => Object.fromEntries((await members.quests(us[0])).season.list.map((x) => [x.id, x.progress]));
  await play({ weekly: 'minik' }, { duos: 1 }); assert.deepEqual(await got(), { m_yakala: 0, m_hafta: 1, m_kutla: 1 });
  await play({}, { catches: 3 }); assert.equal((await got()).m_yakala, 3);
  await play({}, { catches: 4 }); assert.equal((await got()).m_yakala, 5);
});

test('patron ve mini oyun ödülü: hediye bir kez, yenilgide pay, botla yarım, finale sayılmaz, patron kilidi kalıcı', async (t) => {
  const db = await openDb(t), S = await load(), settings = new Settings({ db, S, now: () => T0 }), rewards = new Rewards({ db, S, now: () => T0, delays: [] }), members = new Members({ db, S, now: () => T0 });
  assert.ok(settings); const ids = [];
  for (const n of ['a', 'b', 'c']) ids.push((await db.q('INSERT INTO users (google_sub, nick, tag, created_at, seen_at) VALUES (?, ?, ?, NOW(), NOW())', [n, 'Uye' + n, '0001'])).insertId);
  let k = 0;
  const play = async (extra, n = 3, bots = 0) => {
    const out = [], rows = ids.slice(0, n).map((userId, i) => ({ pid: 'p' + i, userId, place: i + 1, time: null, qualified: extra.won === true, won: false, active: true, pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 0, crown: false, close: false }));
    await rewards.settle({ extra, raceId: 'x' + k++, showId: 's', round: 1, mapId: extra.mode === 'boss' ? 'patron-' + S.BOSSES[extra.level].id : 'mini-buz', kind: extra.mode === 'boss' ? 'boss' : 'mini', timed: false, final: true, startedAt: T0 - 1000, endedAt: T0, cfg: S.cfg, entrants: n, memberCount: n, bots, rows }, (row, r) => { out[ids.indexOf(row.userId)] = r; });
    return out;
  };
  const has = async (item) => (await db.q('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?', [ids[0], item])).length;
  let r = await play({ mode: 'boss', level: 0, won: false, share: 0.5 });
  assert.equal(r[0].coins, 12); assert.equal(r[0].crowns, 0); assert.ok(!r[0].boss); assert.equal(await has('hat_dough'), 0); assert.equal((await members.brief(ids[0])).boss, 0);
  r = await play({ mode: 'boss', level: 0, won: true, share: 1 });
  assert.ok(r.every((x) => x.coins === 60 && x.crowns === 0 && x.boss.item === 'hat_dough'), JSON.stringify(r)); assert.equal(await has('hat_dough'), 1); assert.equal((await members.brief(ids[0])).boss, 1);
  assert.ok(r[0].achievements.some((a) => a.id === 'boss_hamur'));
  r = await play({ mode: 'boss', level: 0, won: true, share: 1 }); assert.equal(r[0].boss.item, null, 'hediye bir kez');
  r = await play({ mode: 'boss', level: 1, won: true, share: 1 }, 1, 3); assert.equal(r[0].coins, S.botCoins(85)); assert.equal(r[0].boss.item, 'back_gauntlet', 'botla yenince de verilir'); assert.equal((await members.brief(ids[0])).boss, 2);
  r = await play({ mode: 'night', won: 'p1' }); assert.ok(r[0].coins > r[1].coins); assert.ok(r[1].achievements.some((a) => a.id === 'night')); assert.ok(!(r[0].achievements || []).some((a) => a.id === 'night'));
  assert.equal((await db.q("SELECT podiums FROM users WHERE id = ?", [ids[0]]))[0].podiums, 0, 'podyum sayılmaz');
  assert.ok(!S.questMetrics({ qualified: true, time: null }, { final: true, extra: { mode: 'boss' } }).final); assert.equal(S.questMetrics({ qualified: true, time: null }, { final: true }).final, 1);
});
