const test = require('node:test');
const assert = require('node:assert');
const { cfg, load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Rewards } = require('../server/rewards');
const { Presence, Friends } = require('../server/social');

const T0 = Date.parse('2026-12-23T10:00:00Z');

test('seviye, coin ve uygunluk kuralları', async () => {
  const S = await load();
  assert.deepEqual([0, 1, 2, 3, 5, 6, 209, 210, 999].map(S.levelOf), [0, 1, 1, 2, 2, 3, 19, 20, 20]);
  assert.deepEqual([1, 2, 3, 4].map((place) => S.roundCoins({ place }, true)), [60, 35, 25, 5]);
  assert.deepEqual([true, false].map((qualified) => S.roundCoins({ place: 1, qualified }, false)), [15, 5]);
  assert.ok(!S.isEligible(2, 2) && !S.isEligible(5, 1) && S.isEligible(3, 2));
  assert.equal(S.ITEMS.length, 259);
  assert.equal(new Set(S.ITEMS.map((i) => i.id)).size, 259);
  for (const i of S.ITEMS) assert.ok([i.price, i.level, i.rank, i.season, i.league, i.cup, i.trial, i.app, i.boss].filter(Boolean).length === 1 && (S.SLOTS[i.slot] || i.slot === 'emote') && i.id.length <= 24, i.id);
});

test('vitrin: tarihten hesaplanır, özel ve gizli parça girmez', async () => {
  const S = await load(), cfg = S.defaultConfig(), seen = new Set();
  for (let d = 0; d < 400; d++) {
    const day = S.dayKey(T0 + d * 86400e3), v = S.showcase(day, cfg);
    assert.deepEqual(v, S.showcase(day, cfg)); assert.equal(v.length, 6); assert.equal(new Set(v.map((x) => x.id)).size, 6);
    v.forEach((x, i) => { const it = S.ITEM[x.id]; assert.ok(it.price && !it.tintOf && !it.rank && !it.season); assert.equal(x.price, i < 2 ? Math.floor(it.price * 0.75) : it.price); seen.add(x.id); });
  }
  assert.equal(seen.size, S.ITEMS.filter((i) => i.price && !i.tintOf).length, 'her parça vitrine çıkabilmeli');
  const day = S.dayKey(T0), hidden = S.showcase(day, cfg).map((x) => x.id);
  assert.ok(S.showcase(day, { ...cfg, hidden }).every((x) => !hidden.includes(x.id)));
  const tints = S.ITEMS.filter((i) => i.tintOf), { TINTS } = await import('../public/js/shopcosmetics.js');
  assert.equal(tints.length, 24); for (const t of tints) assert.ok(S.ITEM[t.tintOf].price && TINTS[t.tintOf][t.tint], t.id);
});

test('gün ve hafta sınırı Türkiye saatine göre', async () => {
  const S = await load();
  assert.equal(S.dayKey(Date.parse('2026-12-23T20:59:59Z')), '2026-12-23');
  assert.equal(S.dayKey(Date.parse('2026-12-23T21:00:00Z')), '2026-12-24');
  assert.equal(new Date(S.dayStart(T0)).toISOString(), '2026-12-22T21:00:00.000Z');
  assert.equal(new Date(S.weekStart(T0)).toISOString(), '2026-12-20T21:00:00.000Z');       // pazartesi 00.00 TR
  assert.equal(new Date(S.weekStart(Date.parse('2026-12-20T20:59:00Z'))).toISOString(), '2026-12-13T21:00:00.000Z');
});

test('görevler: 3 farklı, kararlı, günden güne değişir', async () => {
  const S = await load(), seen = new Set();
  for (let u = 1; u < 200; u++) {
    const a = S.questsFor(u, '2026-12-23').map((q) => q.id);
    assert.equal(new Set(a).size, 3);
    assert.deepEqual(a, S.questsFor(u, '2026-12-23').map((q) => q.id));
    a.forEach((x) => seen.add(x));
  }
  assert.equal(seen.size, S.QUESTS.length, 'her görev çıkabilmeli');
});

test('sahte Google jetonu reddedilir', async () => {
  const auth = new Auth({ db: null, clientId: 'x.apps.googleusercontent.com' });
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const fake = `${part({ alg: 'none' })}.${part({ sub: '1', aud: 'x.apps.googleusercontent.com', iss: 'accounts.google.com', exp: 4e9, iat: 1 })}.`;
  for (const t of [null, 'abc', fake, 'x'.repeat(5000)]) await assert.rejects(auth.verifyGoogle(t), { status: 401 });
  // Başka uygulamaya verilmiş jeton: audience doğrulamaya aynen iletilmeli
  let asked;
  const g = { verifyIdToken: async (o) => { asked = o.audience; throw new Error('Wrong recipient'); } };
  await assert.rejects(new Auth({ clientId: 'bizim', google: g }).verifyGoogle('t'), { status: 401 });
  assert.equal(asked, 'bizim');
});

test('veritabanı', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: T0 }, now = () => clock.t;
  const auth = new Auth({ db, clientId: 'x', now }), members = new Members({ db, S, now });
  const rewards = new Rewards({ growing: false, db, S, now, delays: [] }), presence = new Presence(), friends = new Friends({ db, S, presence, now });
  const mk = async (n) => { const { userId } = await auth.login('t-' + n); await members.setNick(userId, 'Oyuncu ' + n); return userId; };
  const [a, b, c] = [await mk('A'), await mk('B'), await mk('C')];
  const race = (id, rows, mapId = 'seker') => ({ raceId: id, mapId, endedAt: clock.t, kind: 'final', final: true, timed: true, rows: rows.map(([userId, time], i) => ({ userId, time, place: i + 1, won: !i, qualified: !i, active: true, pushes: 0, doors: 0 })) });
  const run = async (r) => { const out = new Map(); await rewards.settle(r, (row, s) => out.set(row.userId, s)); return out; };
  const audit = async (id) => {
    const [r] = await db.q('SELECT u.coins, (SELECT COALESCE(SUM(delta),0) FROM wallet_tx WHERE user_id = u.id) AS s FROM users u WHERE id = ?', [id]);
    assert.equal(r.coins, r.s, 'bakiye defterle tutmalı');
    return r.coins;
  };

  await t.test('giriş, oturum, çıkış', async () => {
    const one = await auth.login('t-A'), two = await auth.login('t-A');
    assert.equal(one.userId, a); assert.equal(two.userId, a);
    const ck = 'x=1; parkur_s=' + one.token;
    assert.equal(await auth.userId(ck), a);
    assert.equal(await auth.userId('parkur_s=' + 'A'.repeat(43)), null);
    const [row] = await db.q('SELECT token_hash FROM sessions WHERE user_id = ? LIMIT 1', [a]);
    assert.ok(row.token_hash !== one.token);
    await auth.logout(ck);
    assert.equal(await auth.userId(ck), null);
    clock.t += 31 * 86400e3; assert.equal(await auth.userId('parkur_s=' + two.token), null, 'süresi dolar'); clock.t = T0;
  });

  await t.test('takma ad kuralları', async () => {
    await assert.rejects(members.setNick(a, 'ab'), /3-14/);
    await assert.rejects(members.setNick(a, 'Yeni Ad'), /günde bir/);
    clock.t += 8 * 86400e3; await members.setNick(a, 'Çağrı#1<b>'); clock.t = T0;
    const me = await members.me(a);
    assert.equal(me.nick, 'Çağrı1b'); assert.match(me.tag, /^\d{4}$/);
  });

  await t.test('ödül: aynı tur iki kez yazılsa da bir kez verilir', async () => {
    const r = race('r1', [[a, 40000], [b, 41000], [null, 42000]]);
    const [x] = await Promise.all([run(r), run(r)]);
    await run(r);
    const me = await members.me(a);
    assert.equal(me.crowns, 1); assert.equal(me.stats.races, 1);
    assert.equal(me.bests.seker, 40000);
    const [{ n }] = await db.q("SELECT COUNT(*) AS n FROM wallet_tx WHERE user_id = ? AND source = 'race'", [a]);
    assert.equal(n, 1);
    assert.ok(x);
    await audit(a); await audit(b);
  });

  await t.test('takım şovu: kazanan takımın her üyesine bir taç, elenmiş olana da; ikinci yazışta ödeme yok', async () => {
    const ids = []; for (const n of ['K1', 'K2', 'L1', 'L2']) ids.push(await mk(n));
    const r = race('sq1', ids.map((id) => [id, null]));
    r.rows.forEach((x, i) => { x.place = i < 2 ? 1 : 2; x.won = i < 2; x.qualified = i === 0; });
    await Promise.all([run(r), run(r)]); await run(r);
    for (const [i, id] of ids.entries()) {
      const me = await members.me(id), rows = await db.q("SELECT delta FROM wallet_tx WHERE user_id = ? AND source = 'race'", [id]);
      assert.equal(me.crowns, i < 2 ? 1 : 0); assert.deepEqual(rows.map((x) => x.delta), [i < 2 ? 60 : 35]); await audit(id);
    }
  });

  await t.test('uygun olmayan ve imkânsız hızlı turda ödül yok; misafire kaçırdığı söylenir', async () => {
    const before = await audit(c);
    let o = await run(race('r2', [[c, 40000]]));
    assert.deepEqual([o.get(c).crowns, o.get(c).coins, o.get(c).best], [0, 0, true]);
    o = await run(race('r3', [[c, 5000], [b, 41000], [a, 42000]]));
    assert.deepEqual([o.get(c).crowns, o.get(c).coins, o.get(c).best], [0, 0, false]);
    assert.equal(await audit(c), before);
    o = await run(race('r4', [[null, 40000], [b, 41000], [null, 42000]]));
    assert.equal(o.get(b).coins, 0);
    o = new Map(); await rewards.settle(race('r5', [[null, 40000], [b, 41000], [a, 42000]]), (row, s) => o.set(row.userId, s));
    assert.deepEqual(o.get(null), { guest: true, crowns: 1, coins: 60 });
  });

  await t.test('karakter paketi: eksik parçalar, tek ödeme, yetkili paketi satılmaz', async () => {
    const u = await mk('Paket'), cfg0 = S.defaultConfig(), items = async () => (await members.me(u)).items.sort(), wallet = async () => (await members.me(u)).coins;
    for (const s of S.SHOP_SETS) { const o = S.setOffer(s.id, [], cfg0); assert.ok(o.price >= 1500 && o.price <= 4000 && o.price < o.full, s.id); assert.equal(new Set(S.setItems(s)).size, 6); for (const [k, id] of Object.entries(s.look)) assert.equal(S.ITEM[id].slot, k); for (const id of S.setItems(s)) assert.ok(S.ITEM[id].price, id); }
    const full = S.setOffer('set_kor', [], cfg0).price;
    await db.q('UPDATE users SET coins = ? WHERE id = ?', [full - 1, u]);
    await assert.rejects(members.buySet(u, 'set_kor', full), /1 coin daha/); assert.deepEqual(await items(), []);
    for (const bad of ['set_ajan', 'set_boss', 'yok', null, {}, '__proto__']) await assert.rejects(members.buySet(u, bad, 0), /satılık değil/);
    await db.q("INSERT INTO inventory VALUES (?, 'hat_pirate', 'shop', NOW())", [u]); await db.q('UPDATE users SET coins = 9000 WHERE id = ?', [u]);
    const left = S.setOffer('set_kor', ['hat_pirate'], cfg0).price; assert.equal(left, full - 1050);
    await assert.rejects(members.buySet(u, 'set_kor', full), { status: 409 });
    const two = await Promise.allSettled([members.buySet(u, 'set_kor', left), members.buySet(u, 'set_kor', left)]);
    assert.deepEqual(two.map((x) => x.status).sort(), ['fulfilled', 'rejected']); assert.equal(await wallet(), 9000 - left);
    assert.deepEqual(await items(), S.setItems(S.SETS.find((s) => s.id === 'set_kor')).sort());
    await assert.rejects(members.buySet(u, 'set_kor', 0), /zaten sende/);
    const was = S.cfg; S.cfg = { ...S.defaultConfig(), hidden: ['back_rob'] }; await assert.rejects(members.buySet(u, 'set_rob', 1), /satılık değil/); S.cfg = was;
    // Yol arkadaşı: alınır, giyilir, kostüme kaydedilir; ejderha seviyeyle açılır
    await assert.rejects(members.setLook(u, { color: 1, look: { pet: 'pet_cat' } }), /sende yok/);
    await members.buy(u, 'pet_cat'); await members.setLook(u, { color: 1, look: { pet: 'pet_cat' } });
    assert.equal((await members.me(u)).look.pet, 'pet_cat'); assert.equal((await members.brief(u)).look.pet, 'pet_cat');
    await members.saveOutfit(u, { n: 2, color: 1, look: { pet: 'pet_cat' } }); assert.equal((await members.me(u)).outfits[2].look.pet, 'pet_cat');
    await assert.rejects(members.buy(u, 'pet_dragon'), /satılık değil/); await assert.rejects(members.setLook(u, { color: 1, look: { pet: 'pet_dragon' } }), { status: 403 });
    for (const pet of ['pet_yok', 'hat_party', {}]) await assert.rejects(members.setLook(u, { color: 1, look: { pet } }), /Geçersiz/);
    // Yöneticinin geri aldığı parça yeniden alınabilir
    await members.buy(u, 'pat_dots'); await db.q("DELETE FROM inventory WHERE user_id = ? AND item_id = 'pat_dots'", [u]); await members.buy(u, 'pat_dots');
  });

  await t.test('mağaza: vitrin indirimi, renk seçeneği ve kayıtlı kostüm', async () => {
    const u = await mk('Vitrin'), day = S.dayKey(clock.t), [sale] = S.showcase(day, S.cfg);
    await db.q('UPDATE users SET coins = 9000 WHERE id = ?', [u]);
    await assert.rejects(members.buy(u, sale.id, sale.full), { status: 409 }); await assert.rejects(members.buy(u, sale.id, 1), { status: 409 });
    await members.buy(u, sale.id, sale.price); assert.equal((await members.me(u)).coins, 9000 - sale.price);
    await assert.rejects(members.buy(u, 'hat_wizard_1'), /Önce Büyücü/);
    await members.buy(u, 'hat_wizard'); await members.buy(u, 'hat_wizard_1', 100); await assert.rejects(members.buy(u, 'hat_wizard_1'), /zaten/);
    await members.saveOutfit(u, { n: 1, color: 3, look: { hat: 'hat_wizard_1' } });
    for (const bad of [{ n: 3 }, { n: -1 }, { n: '0' }, { n: 0, color: 99 }, { n: 0, look: { hat: 'pat_dots' } }]) await assert.rejects(members.saveOutfit(u, { color: 0, look: {}, ...bad }), /Geçersiz/);
    assert.deepEqual((await members.me(u)).outfits, [null, { color: 3, look: { hat: 'hat_wizard_1' } }, null]);
    await members.saveOutfit(u, { n: 0, color: 1, look: { hat: 'hat_samurai' } });      // kaydetmek sahiplik vermez
    await assert.rejects(members.setLook(u, { color: 1, look: { hat: 'hat_samurai' } }), /sende yok/);
  });

  await t.test('süre rekoru: sürprizli turda yazılmaz, Gece sayılır', async () => {
    const r = await mk('Rekor'), one = async (id, ms, twist) => (await run({ ...race(id, [[r, ms]], 'tepe'), twist })).get(r).best;
    assert.equal(await one('w1', 41000, null), true); assert.equal(await one('w2', 40000, 'ay'), false); assert.equal(await one('w3', 40000, 'hizli'), false);
    assert.equal(await one('w4', 40000, 'gece'), true); assert.equal((await members.me(r)).bests.tepe, 40000);
  });

  await t.test('haftalık mod: haftada bir 100 coin, rekora yazılmaz, tek can kusursuz sayılmaz', async () => {
    const r = await mk('Hafta'), z = await mk('Hafta2'), one = async (id, o = {}) => { const x = race(id, [[r, 41000], [z, 42000], [null, 43000]], 'tepe'); x.rows.forEach((w) => { w.won = false; }); return (await run({ ...x, rule: 'minik', weekly: true, final: false, kind: 'race', ...o })).get(r); };
    const a1 = await one('h1'); assert.equal(a1.weekly, 100); assert.ok(!a1.best);
    assert.equal((await one('h2')).weekly, 0); await audit(r);
    clock.t += 7 * 86400e3; assert.equal((await one('h3')).weekly, 100); clock.t = T0;
    assert.equal((await one('h4', { weekly: false })).weekly, 0, 'odada seçilen kural ödül vermez');
    assert.ok(!(await members.me(r)).bests.tepe); await audit(r);
  });

  await t.test('saklambaç: dereceye göre coin, taç ve rekor yok', async () => {
    const r = await mk('Sakla'), z = await mk('Sakla2'), x = race('sk1', [[r, null], [z, null], [null, null]], 'liman');
    x.rows.forEach((w, i) => { w.won = false; w.qualified = i === 0; w.catches = i === 0 ? 3 : 0; });
    const o = await run({ ...x, final: false, timed: false, kind: 'hide', showId: 'sakla-1', round: 1 });
    assert.deepEqual([o.get(r).crowns, o.get(r).coins, o.get(z).coins, o.get(r).best], [0, 15, 5, false]); await audit(r);
  });

  await t.test('şov: ara turda taç yok, uygunluk başlangıç kadrosuna göre, oynamayana ödül yok', async () => {
    const d = await mk('D'), e = await mk('E');
    const mid = { ...race('s1', [[d, 40000], [e, null]]), final: false, kind: 'race', showId: 'sov-1', round: 1, entrants: 6, memberCount: 2 };
    mid.rows[0].won = false;
    let o = await run(mid);
    assert.deepEqual([o.get(d).crowns, o.get(d).coins, o.get(e).coins], [0, 15, 5]);
    const fin = { ...race('s2', [[d, null], [e, null]], 'petek'), timed: false, showId: 'sov-1', round: 2, entrants: 6, memberCount: 2 };
    o = await run(fin);
    assert.deepEqual([o.get(d).crowns, o.get(d).coins, o.get(e).coins, o.get(d).best], [1, 60, 35, false]);
    const [row] = await db.q("SELECT show_id, round, qualified, crowns FROM race_results WHERE race_id = 's2' AND user_id = ?", [d]);
    assert.deepEqual({ ...row }, { show_id: 'sov-1', round: 2, qualified: 1, crowns: 1 });
    const me = await members.me(d);
    assert.deepEqual(me.stats, { races: 2, finishes: 2, wins: 1, podiums: 1 });
    o = await run({ ...fin, raceId: 's3', entrants: 2 }); assert.equal(o.get(d).crowns, 0, 'iki kişilik şovda taç yok');
    const afk = { ...fin, raceId: 's4', rows: fin.rows.map((r) => ({ ...r, active: false })) };
    o = await run(afk); assert.deepEqual([o.get(d).crowns, o.get(d).coins, o.get(d).active, o.get(d).quests.length], [0, 0, false, 0]);
    o = await run({ ...race('s5', [[d, 40000]]), practice: true, final: false }); assert.equal(o.get(d).coins, 0);
    await audit(d); await audit(e); await members.remove(d); await members.remove(e);
  });

  await t.test('günlük coin sınırı ve ertesi gün', async () => {
    for (let i = 0; i < 12; i++) await run(race('cap' + i, [[c, 40000], [b, 41000], [a, 42000]]));
    const q = await members.quests(c);
    assert.equal(q.earned, S.DAILY_RACE_COINS);
    assert.ok(q.list.every((x) => x.progress <= x.goal));
    clock.t += 86400e3;
    const o = await run(race('next', [[c, 40000], [b, 41000], [a, 42000]]));
    assert.equal(o.get(c).coins, 60); clock.t = T0;
    const me = await members.me(c);
    assert.equal(me.crowns, 13); assert.equal(me.level, 4);
    assert.ok(me.items.includes('plate_champion'), '3. seviye ödülü');
    await audit(c); await audit(a); await audit(b);
  });

  await t.test('satın alma: eşzamanlı istek, yetersiz bakiye, sahiplik', async () => {
    const start = await audit(c);
    const r = await Promise.allSettled([1, 2, 3, 4].map(() => members.buy(c, 'hat_party')));
    assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(await audit(c), start - 150);
    await db.q('UPDATE users SET coins = 260 WHERE id = ?', [b]);
    const two = await Promise.allSettled([members.buy(b, 'hat_cap'), members.buy(b, 'pat_dots')]);
    assert.equal(two.filter((x) => x.status === 'fulfilled').length, 1, 'para yalnızca birine yeter');
    await assert.rejects(members.buy(b, 'hat_top'), /coin daha/);
    await assert.rejects(members.buy(b, 'hat_crown'), /satılık değil/);
    await assert.rejects(members.buy(b, '__proto__'), /satılık değil/);
    await members.setLook(c, { color: 3, look: { hat: 'hat_party', plate: 'plate_champion' } });
    assert.equal((await members.brief(c)).look.hat, 'hat_party');
    await assert.rejects(members.setLook(c, { color: 3, look: { hat: 'hat_top' } }), { status: 403 });
    await assert.rejects(members.setLook(c, { color: 3, look: { face: 'hat_party' } }), /Geçersiz/);
    await assert.rejects(members.setLook(c, { color: 99, look: {} }), /renk/);
  });

  await t.test('liderlik', async () => {
    const all = await members.leaderboard('all', c);
    assert.equal(all.rows[0].value, 13); assert.equal(all.rows[0].me, true); assert.equal(all.mine, 13);
    assert.ok(!JSON.stringify(all).includes('"id"'));
    assert.equal((await members.leaderboard('week', a)).rows.find((r) => r.me).value, 1);
    const m = await members.leaderboard('map:seker', null);
    assert.ok(m.rows.length === 3 && m.rows.every((r, i, l) => !i || l[i - 1].value <= r.value));
    await assert.rejects(members.leaderboard('map:x', null)); await assert.rejects(members.leaderboard('map:petek', null), /Bilinmeyen/);
    clock.t += 7 * 86400e3; assert.equal((await members.leaderboard('week', c)).rows.length, 0); clock.t = T0;
  });

  await t.test('arkadaşlık: istek, karşılıklı istek, engel, sınır', async () => {
    const ta = await members.me(a);
    assert.equal(await friends.byTag(`${ta.nick}#${ta.tag}`), a);
    await assert.rejects(friends.byTag('yok'), /biçiminde/);
    assert.equal(await friends.request(a, b), 'pending');
    await assert.rejects(friends.request(a, b), /zaten/);
    assert.equal((await friends.list(b)).incoming.length, 1);
    await assert.rejects(friends.accept(a, b), /artık yok/, 'kendi isteğini kabul edemez');
    await friends.accept(b, a);
    assert.ok(await friends.areFriends(a, b) && await friends.areFriends(b, a));
    await friends.remove(a, b);
    assert.ok(!(await friends.areFriends(b, a)));
    const r = await Promise.all([friends.request(a, c), friends.request(c, a)]);
    assert.ok(r.includes('friend'), 'aynı anda karşılıklı istek arkadaşlık olur');
    await friends.block(c, a);
    assert.equal((await friends.list(a)).friends.length, 0);
    assert.equal(await friends.request(a, c), 'pending', 'engel belli edilmez');
    assert.equal((await friends.list(c)).incoming.length, 0);
    await friends.remove(a, c);
    assert.equal((await friends.list(c)).blocked.length, 1, 'karşı taraf engeli kaldıramaz');
    await assert.rejects(friends.request(a, a), /Kendini/);
  });

  await t.test('arkadaş görevi yalnızca arkadaşla ilerler', async () => {
    const metrics = (f) => S.questMetrics({ time: 1, place: 4 }, { kind: 'race' }, f);
    assert.equal(metrics(true).friend, 1); assert.equal(metrics(false).friend, undefined);
  });

  await t.test('hesap silme tüm kayıtları götürür', async () => {
    await members.remove(c);
    for (const tb of ['sessions', 'race_results', 'map_bests', 'wallet_tx', 'inventory', 'quest_progress', 'friendships']) {
      const [{ n }] = await db.q(`SELECT COUNT(*) AS n FROM ${tb} WHERE user_id = ?`, [c]);
      assert.equal(n, 0, tb);
    }
    assert.equal((await db.q('SELECT 1 FROM friendships WHERE other_id = ?', [c])).length, 0);
  });
});
