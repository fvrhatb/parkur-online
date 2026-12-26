// Dereceli mod ve turnuva: puan, yarışmalı oda, lig ve turnuva kayıtları.
const test = require('node:test');
const assert = require('node:assert');
const { randomUUID } = require('node:crypto');
const { cfg, load, openDb } = require('./helper');
const { RoomManager } = require('../server/RoomManager');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Rewards } = require('../server/rewards');
const { Settings } = require('../server/settings');
const { Ranked } = require('../server/ranked');
const { Cups } = require('../server/cups');

const COMP = { key: 'ranked', kind: 'ranked', id: 0, name: '' };

test('lig puanı: güçlüyü geçmek çok kazandırır, tekrar azaltır, bırakan kaybeder', async () => {
  const S = await load(), list = (...a) => a.map((points, i) => ({ points, place: i + 1 }));
  assert.deepEqual(S.ratePoints(list(500, 500, 500, 500)), [40, 13, -13, -40]);
  assert.deepEqual(S.ratePoints(list(0, 0, 0, 0)), [40, 13, 0, 0], 'sıfırın altına inilmez');
  assert.ok(S.ratePoints(list(300, 1200))[0] > 75 && S.ratePoints(list(1200, 300))[0] <= 1);
  assert.equal(S.ratePoints(list(100, 200))[1] * -2 >= 40, true);
  const q = list(500, 500, 500, 500); q[3].quit = true;
  assert.deepEqual(S.ratePoints(q, () => 9), [0, 0, 0, -40], 'aynı kişilerle çok oynanınca kazanç biter, bırakmanın cezası sürer');
  assert.ok(S.ratePoints(list(500, 500, 500), () => 3)[0] === 20);
  assert.deepEqual([0, 99, 100, 299, 300, 1499, 9999].map((p) => S.rankName(S.rankOf(p))), ['Bronz 1', 'Bronz 1', 'Bronz 2', 'Bronz 3', 'Gümüş 1', 'Elmas 3', 'Elmas 3']);
  assert.equal(S.monthKey(Date.parse('2026-12-31T21:00:00Z')), '2027-01');
  assert.equal(S.monthEnd(Date.parse('2026-12-31T20:59:00Z')), Date.parse('2026-12-31T21:00:00Z'));
  assert.deepEqual([S.cupScore(1, 4), S.cupScore(2, 4), S.cupScore(4, 4), S.cupScore(4, 4, true), S.cupScore(1, 20)], [125, 82, 0, 0, 125]);
});

async function comp(n = 0) {
  const S = await load(), clock = { t: 1e6 }, shows = [], sent = [];
  S.cfg = S.defaultConfig();
  let hired = 0;
  const crew = { wrap: (c, o) => o, hire: () => { hired++; return null; }, join() {}, leave() {}, close() {} };
  const m = new RoomManager({ S, crew, now: () => clock.t, onShow: (r, s) => shows.push(s), makeOut: (code) => ({ room() {}, player: (id, ev, d) => sent.push({ code, id, ev, d }), kick: (id) => m.leave(m.find(code), id) }) });
  let uid = 0;
  const join = () => { const id = ++uid, key = 'u' + id, r = m.findComp(COMP, key); const p = r.add({ ...m.profile({ color: 1 }, { id, nick: 'U' + id, tag: '0001', level: 0, look: {} }), key }); return { r, p, id }; };
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); for (const r of m.rooms.values()) for (const p of r.racers) { p.lastAt = p.idleAt = clock.t; } } };
  const all = Array.from({ length: n }, join);
  return { S, m, clock, shows, sent, join, wait, all, room: all[0]?.r, hired: () => hired };
}

test('yarışmalı oda: 4 üyeden önce başlamaz, bot ve davet yok', async () => {
  const c = await comp(3), { room } = c;
  assert.equal(room.players.size, 3);
  for (const p of room.humans) room.setReady(p.id, true);
  c.wait(89000);
  assert.equal(room.state, 'LOBBY'); assert.equal(room.late, false);
  c.wait(2000);
  assert.equal(room.late, true, 'süre dolunca hızlı oyun önerilir'); assert.equal(room.view().comp.late, true);
  const four = c.join();
  assert.equal(four.r, room); assert.equal(room.late, false);
  c.wait(19000); assert.equal(room.state, 'LOBBY');
  c.wait(1500); assert.equal(room.state, 'COUNTDOWN');
  assert.equal(c.hired(), 0, 'bot gelmez'); assert.ok(!room.view().canBots || !room.wantBots);
  const other = c.join();
  assert.notEqual(other.r, room, 'süren şova girilmez');
  assert.notEqual(c.m.findQuick({ key: 'x' }), other.r, 'hızlı oyun yarışmalı odaya sokmaz');
  assert.equal(c.m.listOpen().length, 0);
});
test('yeterli üye varken biri çıkarsa bekleme baştan başlar', async () => {
  const c = await comp(4); c.wait(5000);
  c.m.leave(c.room, c.all[3].p.id); c.wait(30000);
  assert.equal(c.room.state, 'LOBBY'); assert.equal(c.room.view().comp.late, false);
});
test('dağılan bekleyenler tek odada toplanır', async () => {
  const c = await comp(3), b = c.m.create({ quick: true, comp: COMP });
  b.add({ name: 'Z', color: 0, member: { id: 90, look: {} }, key: 'u90' });
  c.wait(2500);
  const go = c.sent.filter((x) => x.ev === 'go');
  assert.equal(go.length, 1); assert.equal(go[0].code, b.code); assert.equal(go[0].d.code, c.room.code);
  assert.deepEqual(c.room.held(), ['u90']);
});
test('takım turu gelmez', async () => {
  const c = await comp(12);
  for (let i = 0; i < 200; i++) { c.room.plan = c.S.planShow(12); c.room.used = []; for (const p of c.room.players.values()) p.alive = true; c.room.setMap('survival', 1); assert.equal(c.room.map.kind, 'survival'); }
});

test('şov sıralaması: kazanan, elenenler, en altta bırakanlar', async () => {
  const c = await comp(8), { room } = c;
  for (const p of room.humans) room.setReady(p.id, true);
  c.wait(100); assert.equal(room.state, 'COUNTDOWN');
  c.wait(c.S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING');
  const ps = c.all.map((x) => x.p), done = (p) => { p.cp = room.map.checkpoints.length; p.active = true; p.finish = c.clock.t - room.startAt; c.clock.t += 7; };
  c.m.leave(room, ps[7].id); c.m.leave(room, ps[6].id);   // iki kişi bıraktı
  for (const p of ps.slice(0, 5)) done(p);
  c.wait(100);
  assert.equal(room.state, 'ROUND_END');
  assert.equal(c.shows.length, 0, 'şov bitmeden puan yok');
  while (room.state !== 'FINISHED') {
    c.wait(500);
    if (room.state === 'RACING') { if (room.map.timed) for (const p of room.racers) { if (p.finish === null) done(p); } else room.endsAt = c.clock.t; }
  }
  assert.equal(c.shows.length, 1);
  const s = c.shows[0].players;
  assert.deepEqual(s.map((p) => p.place), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(s.map((p) => p.userId)).size, 8);
  assert.deepEqual(s.filter((p) => p.quit).map((p) => p.userId), [7, 8], 'ilk bırakan en altta');
  assert.equal(s[0].pid, room.winner);
  assert.equal(s[5].userId, 6, 'ilk turda elenen, bırakanların üstünde');
});
test('herkes bırakırsa da sıralama çıkar; kapatılan odada çıkmaz', async () => {
  for (const closed of [false, true]) {
    const c = await comp(4), { room } = c;
    for (const p of room.humans) room.setReady(p.id, true);
    c.wait(100); room.void = closed;
    for (const x of c.all) c.m.leave(room, x.p.id);
    assert.equal(c.shows.length, closed ? 0 : 1);
    if (!closed) assert.deepEqual(c.shows[0].players.map((p) => [p.userId, p.quit]), [[4, true], [3, true], [2, true], [1, true]]);
  }
});
test('geri sayımda herkes kaçarsa kalan birinci sayılır', async () => {
  const c = await comp(4), { room } = c;
  for (const p of room.humans) room.setReady(p.id, true);
  c.wait(100);
  for (const x of c.all.slice(1)) c.m.leave(room, x.p.id);
  c.wait(100);
  assert.equal(room.state, 'LOBBY'); assert.equal(c.shows.length, 1);
  assert.deepEqual(c.shows[0].players.map((p) => p.quit), [false, true, true, true]);
});

test('lig ve turnuva kayıtları', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: Date.parse('2026-12-23T10:00:00Z') }, now = () => clock.t;
  const auth = new Auth({ db, clientId: 'x', now }), members = new Members({ db, S, now }), rewards = new Rewards({ db, S, now, delays: [] });
  const settings = new Settings({ db, S, now }), ranked = new Ranked({ db, S, rewards, now }), cups = new Cups({ db, S, rewards, now });
  await settings.load();
  const id = [];
  for (let i = 0; i < 5; i++) { const { userId } = await auth.login('l-' + i); await members.setNick(userId, 'Lig ' + i); id.push(userId); }
  const show = (order, quit = []) => ({ showId: randomUUID(), endedAt: clock.t, players: order.map((i, n) => ({ pid: i + 1, userId: id[i], place: n + 1, quit: quit.includes(i) })) });
  const coins = async (i) => (await db.q('SELECT coins FROM users WHERE id = ?', [id[i]]))[0].coins;
  const audit = async () => { for (const u of await db.q('SELECT u.id, u.coins, COALESCE(SUM(w.delta), 0) AS s FROM users u LEFT JOIN wallet_tx w ON w.user_id = u.id GROUP BY u.id')) assert.equal(u.coins, u.s, 'bakiye defterle tutmalı'); };

  await t.test('ayar kapalı gelir', async () => {
    assert.equal(ranked.on, false); assert.equal(settings.view().ranked.on, false);
    await db.tx((q) => settings.write(q, 'ranked', { on: true }, null)); settings.apply('ranked', { on: true });
    assert.equal(ranked.on, true);
    await assert.rejects(db.tx((q) => settings.write(q, 'ranked', { on: 'evet' }, null)));
  });
  await t.test('şov bir kez işlenir, oyuncular görünür', async () => {
    const s = show([0, 1, 2, 3], [3]), out = await ranked.settle(s);
    assert.deepEqual(out.map((r) => r.delta), [40, 13, 0, 0]);
    assert.equal(await ranked.settle(s), null, 'ikinci kez sayılmaz');
    assert.deepEqual((await members.me(id[0])).league, { points: 40, rank: 0, games: 1, wins: 1 });
    assert.equal((await members.brief(id[0])).league, 0); assert.equal((await members.brief(id[4])).league, null);
    const b = await members.leaderboard('league', id[1]);
    assert.deepEqual(b.rows.slice(0, 2).map((r) => r.value), [40, 13]); assert.equal(b.mine, 13);
  });
  await t.test('aynı kişilerle tekrar kazancı azaltır', async () => {
    let last = 40;
    for (let i = 0; i < 9; i++) { clock.t += 60000; [last] = (await ranked.settle(show([0, 1, 2, 3]))).map((r) => r.delta); }
    assert.equal(last, 0);
    clock.t += 86400e3;
    assert.ok((await ranked.settle(show([1, 0, 2, 3])))[0].delta > 30, 'ertesi gün yine tam');
  });
  await t.test('ay sonu ödülü bir kez, sonra puan devreder', async () => {
    await db.q('UPDATE ranks SET points = 650 WHERE user_id = ?', [id[0]]);
    const before = await coins(0);
    assert.deepEqual(await ranked.months(), [], 'ay bitmeden ödül yok');
    clock.t = Date.parse('2026-12-31T21:00:01Z');
    const got = await ranked.months();
    assert.equal(got.length, 4); assert.equal(got.find((g) => g.userId === id[0]).league, 'Altın');
    assert.equal(await coins(0), before + 350);
    assert.ok((await members.me(id[0])).items.includes('plate_altin'));
    assert.deepEqual(await ranked.months(), []); assert.equal(await coins(0), before + 350);
    assert.deepEqual((await members.me(id[0])).league, { points: 455, rank: 4, games: 0, wins: 0 });
    const [w] = await ranked.settle(show([0, 1, 4]));
    assert.ok(w.points > 455 && w.points < 540);
    await audit();
  });

  const prizes = { first: 500, second: 200, third: 100, join: 20, item: 'hat_party' }, make = (o) => db.tx((q) => cups.create(q, { name: 'Deneme Kupası', startsAt: clock.t, minutes: 30, best: 2, prizes, ...o }));
  await t.test('turnuva kurma denetimi', async () => {
    for (const bad of [{ name: 'a' }, { minutes: 20 }, { best: 0 }, { startsAt: clock.t - 3600e3 }, { startsAt: NaN }, { prizes: { ...prizes, first: 1e6 } }, { prizes: { ...prizes, item: 'hat_founder' } }, { prizes: null }]) await assert.rejects(make(bad), { status: 400 });
    assert.equal(cups.view(), null);
    await make(); await cups.load();
    await assert.rejects(make({ startsAt: clock.t + 10 * 60000 }), /turnuvası var/);
    assert.equal(cups.live.name, 'Deneme Kupası');
  });
  await t.test('en iyi şovlar sayılır, yasaklı düşer, ödül bir kez verilir', async () => {
    const { id: cup } = cups.live, s = show([0, 1, 2, 3]);
    await cups.settle(cup, s); await cups.settle(cup, s);
    for (const o of [[1, 0, 2, 3], [0, 1, 2, 3], [2, 1, 0, 3]]) { clock.t += 60000; await cups.settle(cup, show(o, o === 3 ? [] : [])); }
    let tb = await cups.table(id[0]);
    assert.equal(tb.rows[0].value, 250); assert.equal(tb.rows[0].me, true); assert.equal(tb.rows[0].shows, 4); assert.equal(tb.mine.place, 1);
    assert.equal(tb.rows.find((r) => r.nick === 'Lig 3').value, 0);
    await db.q('UPDATE users SET banned_until = ? WHERE id = ?', [new Date('2030-01-01'), id[0]]);
    clock.t += 6000; tb = await cups.table(id[1]);
    assert.ok(!tb.rows.some((r) => r.nick === 'Lig 0')); assert.equal(tb.rows[0].nick, 'Lig 1');
    const c0 = [await coins(0), await coins(1), await coins(2), await coins(3)];
    assert.deepEqual(await cups.finish(), [], 'süre dolmadan bitmez');
    clock.t += 31 * 60000;
    assert.deepEqual(await cups.finish(() => true), [], 'süren şov beklenir');
    const stale = [...cups.open], [done] = await cups.finish();
    assert.deepEqual(done.paid.map((p) => p.userId), [id[1], id[2]]);
    assert.deepEqual([await coins(0), await coins(1), await coins(2), await coins(3)].map((v, i) => v - c0[i]), [0, 520, 220, 0]);
    cups.open = stale; assert.deepEqual(await cups.finish(), [], 'ikinci kez dağıtılmaz');
    assert.equal(await coins(1), c0[1] + 520);
    const me = await members.me(id[1]); assert.ok(me.items.includes('plate_cup') && me.items.includes('hat_party'));
    assert.equal(await cups.settle(cup, show([2, 1])), null, 'bitmiş turnuvaya puan yazılmaz');
    await cups.load(); assert.equal(cups.view().state, 'done');
    await audit();
  });
  await t.test('şampiyon plakası 30 gün sonra çıkar', async () => {
    await members.setLook(id[1], { color: 1, look: { plate: 'plate_cup' } });
    clock.t += 29 * 86400e3; await cups.finish(); assert.equal((await members.me(id[1])).look.plate, 'plate_cup');
    clock.t += 2 * 86400e3; await cups.finish(); assert.equal((await members.me(id[1])).look.plate, null);
    assert.ok(!(await members.me(id[1])).items.includes('plate_cup'));
  });
  await t.test('iptal edilen turnuva ödül vermez', async () => {
    await cups.load(); await make({ name: 'İptal Kupası' }); await cups.load();
    const { id: cup } = cups.live, c = await coins(2);
    await cups.settle(cup, show([2, 3]));
    await db.tx((q) => cups.cancel(q, cup)); await assert.rejects(db.tx((q) => cups.cancel(q, cup)), { status: 404 });
    await cups.load(); clock.t += 3600e3;
    assert.deepEqual(await cups.finish(), []); assert.equal(await coins(2), c);
  });
  await t.test('hesap silinince kayıtlar da silinir', async () => {
    await members.remove(id[1]);
    for (const tb of ['ranks', 'rank_games', 'tournament_scores']) assert.equal((await db.q(`SELECT COUNT(*) AS n FROM ${tb} WHERE user_id = ?`, [id[1]]))[0].n, 0, tb);
  });
});
