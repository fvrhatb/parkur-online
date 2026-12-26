const test = require('node:test');
const assert = require('node:assert');
const { load, openDb } = require('./helper');
const { UserError } = require('../server/db');
const { Clubs } = require('../server/clubs');
const { Members } = require('../server/members');
const { Rewards } = require('../server/rewards');
const { Settings } = require('../server/settings');
const { Reports } = require('../server/reports');
const { Presence } = require('../server/social');
const { Admin } = require('../server/admin');

const DAY = 86400e3, T0 = Date.UTC(2026, 11, 22, 9);   // salı
const LOOK = { icon: 'star', color: 1, mode: 'open' };

async function setup(t, count) {
  const db = await openDb(t), S = await load(), clock = { t: T0 }, now = () => clock.t, told = [];
  S.cfg = S.defaultConfig();
  const clubs = new Clubs({ db, S, presence: new Presence(), now, onChange: (id, msg) => { told.push([id, msg]); } });
  const members = new Members({ db, S, now }), rewards = new Rewards({ db, S, clubs, now, growing: false, delays: [] });
  const ids = [];
  for (let i = 0; i < count; i++) ids.push((await db.q('INSERT INTO users (google_sub, nick, tag, crowns, coins, created_at, seen_at) VALUES (?, ?, ?, ?, 1000, NOW(), NOW())', ['g' + i, 'Uye' + i, String(1000 + i), S.crownsFor(5)])).insertId);
  let k = 0;
  /** who: turu geçen üyeler; diğerleri elenir. */
  const race = async (all, who, over = {}) => {
    const out = {}, raceId = 'r' + k++;
    await rewards.settle({ raceId, showId: 's', round: 1, mapId: 'seker', kind: 'race', timed: true, final: false, startedAt: clock.t - 1000, endedAt: clock.t, cfg: S.cfg, entrants: 3, memberCount: 3, ...over,
      rows: all.map((id, i) => ({ userId: id, pid: i, place: i + 1, time: who.includes(id) ? 90000 : null, qualified: who.includes(id), won: false, active: true, pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 0, crown: false })) },
    (row, r) => { out[row.userId] = r; });
    return out;
  };
  const coins = async (id) => (await db.q('SELECT coins FROM users WHERE id = ?', [id]))[0].coins;
  const roles = async (club) => Object.fromEntries((await db.q('SELECT user_id, role FROM club_members WHERE club_id = ?', [club])).map((r) => [r.user_id, r.role]));
  return { db, S, clock, clubs, members, rewards, ids, told, race, coins, roles };
}

test('kulüp kurma: seviye, coin, ad denetimi ve aynı ad', async (t) => {
  const { db, S, clubs, members, ids: [a, b, c], coins } = await setup(t, 3);
  const make = (id, over) => clubs.create(id, { name: 'Roketler', tag: 'rkt', ...LOOK, ...over });
  for (const bad of [{ name: 'ab' }, { name: 'x'.repeat(19) }, { name: 'orospu' }, { name: '1234' }, { tag: 'a' }, { tag: 'abcde' }, { tag: 'a-b' }, { tag: 'amk' }, { tag: 'MOD' }, { icon: 'yok' }, { color: 99 }, { mode: 'toString' }]) await assert.rejects(make(a, bad), UserError, JSON.stringify(bad));
  await db.q('UPDATE users SET crowns = 0 WHERE id = ?', [b]); await assert.rejects(make(b), /seviye/);
  await db.q('UPDATE users SET crowns = 999, coins = 499 WHERE id = ?', [b]); await assert.rejects(make(b), /1 coin daha/);
  await make(a);
  assert.equal(await coins(a), 500); assert.equal((await members.brief(a)).club, 'RKT');
  await assert.rejects(make(a, { name: 'Baska', tag: 'BSK' }), /Zaten/);
  await assert.rejects(make(c, { tag: 'ABC' }), /adda/); await assert.rejects(make(c, { name: 'Baska' }), /kısaltma/);
  assert.equal(await coins(c), 1000, 'başarısız kurma coin almaz');
  const v = await clubs.view(a);
  assert.equal(v.club.role, 'lead'); assert.equal(v.club.members.length, 1); assert.equal(v.week.goals[0].goal, 18, 'en az üç kişilik hedef');
  assert.equal((await members.me(a)).club.tag, 'RKT');
  S.cfg = { ...S.cfg, clubs: { on: false } };
  await assert.rejects(clubs.view(a), /kapalı/); assert.equal((await members.brief(a)).club, null);
});

test('aynı anda katılmada 20 sınırı aşılmaz; kişi tek kulüpte olur', async (t) => {
  const { db, S, clubs, ids } = await setup(t, 27);
  await clubs.create(ids[0], { name: 'Roketler', tag: 'RKT', ...LOOK }); await clubs.create(ids[1], { name: 'Aylar', tag: 'AY', ...LOOK });
  const [x, y] = (await db.q('SELECT id FROM clubs ORDER BY id')).map((r) => r.id);
  const r = await Promise.allSettled(ids.slice(2).map((id) => clubs.join(id, x)));
  assert.equal(r.filter((q) => q.status === 'fulfilled').length, 19);
  for (const q of r) if (q.status === 'rejected') assert.match(q.reason.message, /dolu/);
  assert.equal((await db.q('SELECT COUNT(*) AS n FROM club_members WHERE club_id = ?', [x]))[0].n, S.CLUB.MAX);
  const free = ids.slice(2)[r.findIndex((q) => q.status === 'rejected')];
  await clubs.create(ids.slice(2).filter((id, i) => r[i].status === 'rejected')[1], { name: 'Yeni', tag: 'YN', ...LOOK });
  const z = (await db.q("SELECT id FROM clubs WHERE tag = 'YN'"))[0].id;
  const two = await Promise.allSettled([clubs.join(free, y), clubs.join(free, z)]);
  assert.equal(two.filter((q) => q.status === 'fulfilled').length, 1);
});

test('istek, davet, roller, devir ve kapanış', async (t) => {
  const { db, S, clubs, members, clock, told, roles, ids: [a, b, c, d, e] } = await setup(t, 5);
  await clubs.create(a, { name: 'Roketler', tag: 'RKT', ...LOOK, mode: 'ask' });
  const [{ id: x }] = await db.q('SELECT id FROM clubs');
  assert.equal(await clubs.join(b, x), false); await assert.rejects(clubs.join(b, x), /zaten/);
  assert.ok(told.some(([id, m]) => id === a && /katılmak/.test(m))); assert.equal((await members.me(a)).clubCalls, 1);
  assert.equal((await clubs.view(a)).asks[0].id, b); assert.equal((await clubs.view(b)).asks[0].id, x);
  await assert.rejects(clubs.answer(c, { user: b, ok: true }), /kulüpte değilsin/);
  clock.t += 1000; await clubs.answer(a, { user: b, ok: true });
  await clubs.join(c, x); await clubs.answer(a, { user: c, ok: false }); assert.equal((await roles(x))[c], undefined);
  clock.t += 1000; await clubs.invite(a, c); assert.equal((await members.me(c)).clubCalls, 1); await assert.rejects(clubs.invite(a, c), /zaten/); await clubs.join(c, x);
  await assert.rejects(clubs.invite(b, d), /yetkin/);
  await db.q("INSERT INTO friendships VALUES (?, ?, 'blocked', NOW())", [d, a]);
  await clubs.invite(a, d); assert.equal((await clubs.view(d)).invites.length, 0, 'engelleyene davet gitmez');
  await clubs.edit(a, { ...LOOK, mode: 'invite' }); await assert.rejects(clubs.join(d, x), /davetle/);
  await clubs.role(a, { user: c, role: 'vice' });
  await assert.rejects(clubs.role(c, { user: b, role: 'vice' }), /yetkin/); await assert.rejects(clubs.kick(c, a), /yetkin/);
  await clubs.invite(c, d === 0 ? d : e); await clubs.uninvite(c, e); assert.equal((await clubs.view(e)).invites.length, 0);
  // Başkan ayrılınca önce yardımcı (sonra katılmış olsa da), o da gidince en eski üye
  await clubs.leave(a); assert.deepEqual(await roles(x), { [b]: 'member', [c]: 'lead' });
  await clubs.role(c, { user: b, role: 'lead' }); assert.deepEqual(await roles(x), { [b]: 'lead', [c]: 'vice' });
  await clubs.role(b, { user: c, role: 'member' }); await members.remove(b); assert.deepEqual(await roles(x), { [c]: 'lead' }, 'hesap silinince devredilir');
  await clubs.leave(c); assert.equal((await db.q('SELECT COUNT(*) AS n FROM clubs'))[0].n, 0);
  await assert.rejects(clubs.join(e, x), /artık yok/);
});

test('haftalık hedef: sayım, ödül bir kez, kulüp değiştirme, hafta dönümü', async (t) => {
  const { db, S, clubs, clock, race, coins, ids: [a, b, c, d] } = await setup(t, 4);
  await clubs.create(a, { name: 'Roketler', tag: 'RKT', ...LOOK }); await clubs.create(d, { name: 'Aylar', tag: 'AY', ...LOOK });
  const [x, y] = (await db.q('SELECT id FROM clubs ORDER BY id')).map((r) => r.id);
  await clubs.join(b, x); await clubs.join(c, x);
  let r = await race([a, b, c], [a, b]);
  assert.deepEqual(r[a].club, { total: r[a].club.total, goal: 18, coins: 100, mine: 1 }); assert.equal(r[c].club, undefined, 'elenen sayılmaz');
  r = await race([a, b, c], [a, b], { bots: 5, entrants: 1, memberCount: 1 }); assert.equal(r[a].club, undefined, 'botlu tur sayılmaz');
  for (let i = 0; i < 12; i++) await race([a, b, c], [a]);
  assert.deepEqual(await clubs.payDue(), [], '14 tur yetmez');
  for (let i = 0; i < 4; i++) await race([a, b, c], [b]);
  const before = [await coins(a), await coins(b), await coins(c)];
  assert.equal((await clubs.payDue()).length, 2); assert.deepEqual(await clubs.payDue(), [], 'ikinci kez ödenmez');
  assert.deepEqual([await coins(a) - before[0], await coins(b) - before[1], await coins(c) - before[2]], [100, 100, 0], '5 turu olmayan almaz');

  // Kulüp değiştiren: katkısı eski kulüpten düşer, yenide sıfırdan başlar, aynı basamak yeniden ödenmez
  await clubs.leave(b); await clubs.join(b, y);
  assert.equal((await clubs.view(a)).week.total, 13); assert.equal((await clubs.view(b)).week.total, 0);
  assert.equal((await clubs.view(a)).week.goals[0].goal, 18, 'üye çıkınca hedef düşmez');
  for (let i = 0; i < 18; i++) await race([d, b, c], [b]);
  const mid = await coins(b); await clubs.payDue(); assert.equal(await coins(b), mid);
  // Tek kişi en çok 40 tur katar
  await db.q('UPDATE club_weeks SET rounds = 90 WHERE user_id = ?', [b]);
  const top = await clubs.board(b); assert.equal(top.rows[0].tag, 'AY'); assert.equal(top.rows[0].total, 40); assert.equal(top.place, 1); assert.equal(top.mine, y);
  // Hafta bitince ödenmemiş ödül yine gelir, yeni hafta sıfırdan başlar
  await db.q('UPDATE club_weeks SET rounds = 30 WHERE user_id = ?', [a]); await db.q('INSERT INTO club_weeks VALUES (?, ?, ?, 12)', [S.weekKey(clock.t), x, c]);
  clock.t += 7 * DAY;
  const paid = await clubs.payDue(); assert.deepEqual(paid.filter((p) => p.userId === c).map((p) => p.coins), [100, 200].slice(0, paid.filter((p) => p.userId === c).length)); assert.ok(paid.some((p) => p.userId === c));
  assert.equal((await clubs.view(a)).week.total, 0);
  const [{ n }] = await db.q('SELECT COUNT(*) AS n FROM users u WHERE u.coins <> 1000 + (SELECT COALESCE(SUM(delta), 0) FROM wallet_tx w WHERE w.user_id = u.id)'); assert.equal(n, 0, 'cüzdan tutarlı');
});

test('arama, bildirme ve yönetim', async (t) => {
  const { db, S, clubs, members, clock, ids: [a, b, c] } = await setup(t, 3), now = () => clock.t;
  await clubs.create(a, { name: 'Şen Roketler', tag: 'ŞR', ...LOOK }); await clubs.create(b, { name: 'Gizli', tag: 'GZL', ...LOOK, mode: 'invite' });
  assert.deepEqual((await clubs.search('')).rows.map((r) => r.tag), ['ŞR'], 'davetli kulüp önerilmez'); assert.equal((await clubs.search('gizl')).rows.length, 1); assert.equal((await clubs.search('şr')).rows.length, 1); assert.equal((await clubs.search('%')).rows.length, 0);
  const [{ id: x }] = await db.q("SELECT id FROM clubs WHERE name = 'Şen Roketler'");
  assert.equal((await clubs.info(x)).members[0].id, undefined, 'başkasına üye numarası verilmez');
  const reports = new Reports({ db, now });
  await clubs.report(c, x, reports); await assert.rejects(clubs.report(c, x, reports), /zaten/); await assert.rejects(reports.add({ from: { id: c, name: 'x' }, to: { id: null, name: 'y' }, reason: 'club', code: 'AAAAA', map: 'seker' }), /sebep/);
  const changed = [], live = { changed: (id, m) => changed.push([id, m]), configChanged() {}, room: () => null, status: () => 'offline' };
  const admin = new Admin({ db, S, members, settings: new Settings({ db, S, now }), clubs, live, now });
  await db.q("UPDATE users SET role = 'mod' WHERE id = ?", [c]);
  const act = (action, params, reason) => admin.act(c, { action, params, reason, key: crypto.randomUUID() });
  assert.equal((await admin.reports({ role: 'mod', userId: c }))[0].club_id, x); assert.equal((await clubs.list('')).find((r) => r.id === x).reports, 1);
  await assert.rejects(act('clubRename', { id: x, name: 'orospu', tag: 'ŞR' }), /uygun/);
  await act('clubRename', { id: x, name: 'Kulüp 1', tag: 'K1' }); assert.equal(changed[0][0], a); assert.equal((await members.brief(a)).club, 'K1');
  await assert.rejects(act('clubClose', { id: x }, 'kötü ad'), /yetkin/);
  await db.q("UPDATE users SET role = 'admin' WHERE id = ?", [c]); await act('clubClose', { id: x }, 'kötü ad');
  assert.equal((await members.me(a)).club, null); await act('setting', { name: 'clubs', value: { on: false } }); assert.equal(clubs.on, false);
});
