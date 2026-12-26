// Yetkililere özel parçalar: kimin giyebildiği, rütbe değişimi, gizli gez, gösteri ve giriş.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const http = require('node:http');
const express = require('express');
const { cfg, load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members, SLOT_KEYS } = require('../server/members');
const { Settings } = require('../server/settings');
const { Presence, Friends } = require('../server/social');
const { Admin, RANK } = require('../server/admin');
const { createApi } = require('../server/api');
const { RoomManager } = require('../server/RoomManager');

const ROLES = [null, 'mod', 'admin', 'owner'];

test('özel parça kuralları: fiyatı, seviyesi, ödülü yok; yetki sırası tek', async () => {
  const S = await load(), def = S.defaultConfig();
  assert.deepEqual(S.RANK, RANK); assert.deepEqual(Object.keys(S.SLOTS).sort(), [...SLOT_KEYS].sort());
  const STAFF_SLOTS = SLOT_KEYS.filter((k) => k !== 'pet');   // yol arkadaşı yetkililere özel değildir
  const staff = S.ITEMS.filter((i) => i.rank);
  assert.deepEqual(['owner', 'admin', 'mod'].map((r) => staff.filter((i) => i.rank === r).length), [32, 16, 16]);
  assert.deepEqual(['owner', 'admin', 'mod'].map((r) => S.STAFF_EMOTES.filter((i) => i.rank === r).length), [6, 3, 3]);
  for (const s of S.STAFF_SETS) {
    for (const [slot, id] of Object.entries(s.look)) assert.deepEqual([S.ITEM[id].slot, S.ITEM[id].rank], [slot, s.rank], id);
    assert.deepEqual(Object.keys(s.look), STAFF_SLOTS); for (const id of s.more) assert.equal(S.ITEM[id].rank, s.rank, id);
  }
  assert.equal(S.partyOf('owner'), 'party_royal');
  for (const r of Object.keys(RANK)) assert.deepEqual(new Set(staff.filter((i) => i.rank === r && i.slot !== 'emote').map((i) => i.slot)), new Set(STAFF_SLOTS), r + ' her yuvada parça');
  for (const i of staff) assert.ok(!(i.id in def.prices));
  for (let n = 1; n <= S.MAX_LEVEL; n++) assert.ok(!S.ITEM[S.levelReward(n).item]?.rank);
  for (const [k, role] of ROLES.entries()) for (const i of staff) assert.equal(S.canWear(i, role), k >= RANK[i.rank], `${role} ${i.id}`);
  assert.equal(S.canWear(S.ITEM.hat_founder, '__proto__'), false); assert.equal(S.canWear(S.ITEM.hat_founder, 'constructor'), false);
  assert.deepEqual(S.cleanLook({ hat: 'hat_founder', face: 'face_happy', back: 'back_shield', aura: 'yok', plate: null }, 'mod'), { hat: null, face: 'face_happy', back: 'back_shield', aura: null, plate: null });
  for (const r of Object.keys(RANK)) assert.equal(S.ITEM[S.partyOf(r)].rank, r);
});

async function lobby() {
  const S = await load(), clock = { t: 1e6 }, sent = [];
  S.cfg = S.defaultConfig();
  const m = new RoomManager({ S, now: () => clock.t, makeOut: () => ({ room: (ev, d) => ev !== 's' && sent.push([ev, d]), player() {}, kick() {} }) });
  const join = (room, id, role, look = {}) => room.add(m.profile({ color: 1 }, { id, nick: 'N' + id, level: 0, role, look }));
  const fx = (k) => sent.filter(([ev, d]) => ev === 'fx' && d.k === k).map(([, d]) => d);
  return { S, m, clock, sent, join, fx, wait: (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } } };
}

test('gösteri: yalnızca yetkili, yalnızca lobi ve podyumda, bekleme süresiyle', async () => {
  const g = await lobby(), r = g.m.create({ open: true });
  const a = g.join(r, 1, null), b = g.join(r, 2, 'mod'), c = g.join(r, 3, 'owner', { party: 'party_royal' }), guest = r.add(g.m.profile({ name: 'Kurucu', color: 1 }));
  assert.match(r.show(a.id), /yetkililere/); assert.match(r.show(guest.id), /yetkililere/); assert.match(r.show(999), /yetkililere/);
  assert.equal(r.view().players.find((p) => p.id === guest.id).role, null, 'ad ile rozet alınamaz');
  assert.equal(r.show(b.id), null); assert.match(r.show(c.id), /8 saniye/, 'bekleme odanın tümü için');
  g.wait(8000); assert.equal(r.show(c.id), null);
  assert.deepEqual(g.fx('show').map((f) => f.party), ['party_emerald', 'party_royal']);
  g.wait(9000); assert.equal(r.start(a.id), null); assert.match(r.show(c.id), /lobide/); g.wait(6500); assert.equal(r.state, 'RACING'); assert.match(r.show(c.id), /lobide/);
  r.state = 'FINISHED'; r.endsAt = g.clock.t + 5000; assert.equal(r.show(c.id), null);
});

test('gösterişli giriş: kutlama takan yetkili, 30 saniyede bir, yalnızca lobide', async () => {
  const g = await lobby(), r = g.m.create({ open: true });
  g.join(r, 1, null); g.join(r, 2, 'mod'); g.wait(50); assert.equal(g.fx('enter').length, 0);
  const o = g.join(r, 3, 'owner', { party: 'party_royal' });
  assert.equal(g.fx('enter').length, 0, 'yerleşme yanıtından sonra'); g.wait(50);
  assert.deepEqual(g.fx('enter'), [{ k: 'enter', id: o.id, party: 'party_royal' }]);
  g.m.leave(r, o.id); const r2 = g.m.create({ open: true }); g.join(r2, 9, null); g.join(r2, 3, 'owner', { party: 'party_royal' }); g.wait(50); assert.equal(g.fx('enter').length, 1, 'başka odada da bekler');
  g.wait(30000); const r3 = g.m.create(); g.join(r3, 3, 'owner', { party: 'party_royal' }); g.wait(50); assert.equal(g.fx('enter').length, 2);
});

test('yetkili parçaları veritabanında', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), auth = new Auth({ db, clientId: 'x' }), members = new Members({ db, S });
  const settings = new Settings({ db, S }), presence = new Presence(), friends = new Friends({ db, S, presence }); await settings.load();
  const m = new RoomManager({ S, makeOut: () => ({ room() {}, player() {}, kick() {} }) }), room = m.create({ open: true }), seat = new Map();
  // app.js'teki gibi: üye değişince odadaki oyuncu yenilenir
  const refresh = async (uid) => { const b = await members.brief(uid); if (seat.has(uid)) room.updateMember(seat.get(uid), m.profile({ color: 1 }, b)); };
  const live = new Proxy({ changed: refresh }, { get: (o, k) => o[k] || (() => {}) });
  const admin = new Admin({ db, S, members, settings, live }), id = {}, tok = {};
  for (const n of ['owner', 'admin', 'mod', 'uye']) { const r = await auth.login('s-' + n, n === 'owner'); id[n] = r.userId; tok[n] = r.token; await members.setNick(r.userId, 'S ' + { owner: 'bir', admin: 'iki', mod: 'uc', uye: 'dort' }[n]); seat.set(r.userId, room.add(m.profile({ color: 1 }, await members.brief(r.userId))).id); }
  const act = (who, action, target, params) => admin.act(id[who], { action, target: id[target], params, reason: 'deneme', key: crypto.randomUUID() });
  for (const n of ['admin', 'mod']) await act('owner', 'role', n, { role: n });
  const seen = (n) => room.view().players.find((p) => p.id === seat.get(id[n]));
  const items = S.ITEMS.filter((i) => i.rank), wear = (n, look) => members.setLook(id[n], { color: 2, look }).then(() => refresh(id[n]));
  const full = { hat: 'hat_founder', pattern: 'pat_lava', face: 'face_laser', plate: 'plate_founder', back: 'back_wings', trail: 'trail_fire', aura: 'aura_crowns', party: 'party_royal', pet: null };

  await t.test('yetki tablosu: her rol, her özel parça', async () => {
    for (const [who, rank] of [['uye', 0], ['mod', 1], ['admin', 2], ['owner', 3]]) {
      for (const i of items.filter((x) => x.slot !== 'emote')) {
        const e = await members.setLook(id[who], { color: 0, look: { [i.slot]: i.id } }).then(() => null, (x) => x);
        assert.equal(e?.status, rank >= RANK[i.rank] ? undefined : 403, `${who} ${i.id}`);
        assert.equal((await members.me(id[who])).look[i.slot], e ? null : i.id);
      }
      await members.setLook(id[who], { color: 0, look: {} });
    }
  });

  await t.test('coinle alınamaz, panelden verilemez, ayara yazılamaz; envanterde olsa da işe yaramaz', async () => {
    await db.q('UPDATE users SET coins = 9000000');
    for (const i of items) {
      for (const n of ['uye', 'owner']) await assert.rejects(members.buy(id[n], i.id), /satılık değil/);
      await assert.rejects(act('owner', 'item', 'uye', { item: i.id, give: true }), /yetkiye bağlı/);
    }
    await act('owner', 'setting', null, { name: 'prices', value: { ...S.cfg.prices, hat_founder: 5 } });
    assert.ok(!('hat_founder' in S.cfg.prices)); await assert.rejects(members.buy(id.uye, 'hat_founder', 5), /satılık değil/);
    await assert.rejects(act('owner', 'setting', null, { name: 'hidden', value: ['hat_founder'] }), /Geçersiz/);
    assert.equal((await db.q('SELECT * FROM inventory')).length, 0); assert.equal((await members.me(id.uye)).coins, 9000000);
    await db.q("INSERT INTO inventory VALUES (?, 'hat_founder', 'elle', NOW())", [id.uye]);
    await assert.rejects(wear('uye', { hat: 'hat_founder' }), { status: 403 });
    await db.q('DELETE FROM inventory');
    for (const look of [{ hat: 'party_royal' }, { back: 'hat_founder' }, { trail: ['trail_fire'] }, { aura: '__proto__' }]) await assert.rejects(wear('owner', look), /Geçersiz/);
  });

  await t.test('yetki verilip alınınca odadaki görünüm ve rozet anında değişir', async () => {
    await wear('owner', full); assert.deepEqual(seen('owner').look, full); assert.equal(seen('owner').role, 'owner'); assert.equal(seen('uye').role, null);
    await act('owner', 'role', 'uye', { role: 'admin' }); assert.equal(seen('uye').role, 'admin');
    await db.q("INSERT INTO inventory VALUES (?, 'hat_cap', 'shop', NOW())", [id.uye]);
    await wear('uye', { hat: 'hat_cap', back: 'back_jet', aura: 'aura_fireflies' });
    await act('owner', 'role', 'uye', { role: 'mod' });
    assert.equal(seen('uye').look.back, null, 'yönetici parçası düşer'); assert.equal(seen('uye').look.aura, 'aura_fireflies', 'moderatör parçası kalır');
    await act('owner', 'role', 'uye', { role: null });
    assert.equal(seen('uye').role, null); assert.equal(seen('uye').look.aura, null); assert.equal(seen('uye').look.hat, 'hat_cap', 'satın alınan kalır');
    const [u] = await db.q('SELECT * FROM users WHERE id = ?', [id.uye]); assert.equal(u.aura, null, 'kayıttan da silinir');
    assert.match(room.show(seat.get(id.uye)), /yetkililere/);
  });

  await t.test('giyme ile yetki alma aynı anda olsa da parça kalmaz', async () => {
    for (let i = 0; i < 8; i++) {
      await act('owner', 'role', 'uye', { role: 'admin' });
      await Promise.allSettled([wear('uye', { back: 'back_jet' }), act('owner', 'role', 'uye', { role: null }), wear('uye', { trail: 'trail_spark' })]);
      const [u] = await db.q('SELECT role, back, trail FROM users WHERE id = ?', [id.uye]); assert.deepEqual({ ...u }, { role: null, back: null, trail: null });
    }
  });

  await t.test('seviye değişince sahibin parçaları durur', async () => {
    await act('owner', 'level', 'owner', { level: 5 }); await act('owner', 'level', 'owner', { level: 0 });
    assert.deepEqual((await members.me(id.owner)).look, full);
  });

  await t.test('gizli gez: oda verisinde rol ve özel parça geçmez', async () => {
    await assert.rejects(members.setIncognito(id.uye, true), { status: 403 }); await assert.rejects(members.setIncognito(id.owner, 'evet'), /Geçersiz/);
    await members.setIncognito(id.owner, true); await members.setIncognito(id.owner, true); await refresh(id.owner);
    const txt = JSON.stringify({ ...seen('owner'), name: '' }); assert.equal(seen('owner').role, null);
    for (const i of items) assert.ok(!txt.includes(i.id)); assert.ok(!/owner|incognito/.test(txt));
    assert.match(room.show(seat.get(id.owner)), /yetkililere/);
    const me = await members.me(id.owner); assert.equal(me.incognito, true); assert.deepEqual(me.look, full, 'kendi kaydı durur');
    await members.setIncognito(id.owner, false); await refresh(id.owner); assert.deepEqual(seen('owner').look, full);
    await members.setIncognito(id.mod, true); await act('owner', 'role', 'mod', { role: null });
    assert.equal((await db.q('SELECT incognito FROM users WHERE id = ?', [id.mod]))[0].incognito, 0); await act('owner', 'role', 'mod', { role: 'mod' });
  });

  await t.test('HTTP: görünüm, gizli gez ve sahiplik devri', async (t2) => {
    const google = { verifyIdToken: async () => ({ getPayload: () => ({ sub: 's-yeni', email: 'sahip@ornek.com', email_verified: true }) }) };
    const auth2 = new Auth({ db, clientId: 'x', ownerEmail: 'sahip@ornek.com', google });
    const app = express(); app.use('/api', createApi({ m: { db, auth: auth2, members, friends, settings, admin }, dev: false, publicOrigin: 'http://oyun', onChange: refresh, onDelete() {} }));
    db.ready = true; const srv = http.createServer(app).listen(0); await new Promise((r) => srv.once('listening', r)); t2.after(() => srv.close());
    const post = async (who, path, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api${path}`, { method: 'POST', headers: { Origin: 'http://oyun', 'Content-Type': 'application/json', ...(who ? { Cookie: 'parkur_s=' + tok[who] } : {}) }, body: JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
    assert.equal((await post('uye', '/me/look', { color: 0, look: { hat: 'hat_founder' } })).s, 403); assert.equal((await post(null, '/me/incognito', { on: true })).s, 401);
    assert.equal((await post('uye', '/me/incognito', { on: true })).s, 403); assert.equal((await post('mod', '/me/incognito', { on: true })).d.incognito, true);
    assert.equal(seen('owner').role, 'owner');
    assert.equal((await post(null, '/auth/google', { credential: 'x' })).s, 200);
    assert.equal(seen('owner').role, null, 'eski sahibin rozeti odada da kalkar'); assert.ok(Object.values(seen('owner').look).every((v) => v === null));
    assert.equal((await post('owner', '/me/look', { color: 0, look: { hat: 'hat_founder' } })).s, 403);
  });
});
