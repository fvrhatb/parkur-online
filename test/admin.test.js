const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const http = require('node:http');
const express = require('express');
const { cfg, load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Rewards } = require('../server/rewards');
const { Presence, Friends } = require('../server/social');
const { Settings } = require('../server/settings');
const { Admin, ACTIONS } = require('../server/admin');
const { checkName } = require('../server/names');
const { createApi } = require('../server/api');
const { RoomManager } = require('../server/RoomManager');
const { Reports } = require('../server/reports');
const { Cups } = require('../server/cups');
const { Mail } = require('../server/mail');
const T0 = Date.parse('2026-12-23T10:00:00Z');

test('ana yönetici yalnızca doğrulanmış ve eşleşen e-posta ile tanınır', async () => {
  const owner = async (payload, ownerEmail = 'ana.kisi@gmail.com') => {
    const google = { verifyIdToken: async () => ({ getPayload: () => ({ sub: '1', ...payload }) }) };
    return (await new Auth({ clientId: 'x', ownerEmail, google }).verifyGoogle('t')).owner;
  };
  assert.equal(await owner({ email: 'ana.kisi@gmail.com', email_verified: true }), true);
  assert.equal(await owner({ email: 'AnaKisi@gmail.com', email_verified: true }), true);
  assert.equal(await owner({ email: 'ana.kisi@gmail.com', email_verified: false }), false);
  assert.equal(await owner({ email: 'ana.kisi@gmail.com' }), false);
  assert.equal(await owner({ email: 'baska@gmail.com', email_verified: true }), false);
  assert.equal(await owner({ email: 'ana.kisi@gmail.com.kotu.com', email_verified: true }), false);
  assert.equal(await owner({ email: undefined, email_verified: true }, ''), false);
});

test('kapalı harita gelmez, görevi de çıkmaz', async () => {
  const S = await load();
  S.cfg = { ...S.defaultConfig(), mapsOff: ['seker', 'petek', 'ucantac', 'cubuk', 'duvar', 'esles', 'kuyruk', 'lav', 'tacikoru', 'yildiz', 'meteor', 'bant', 'varil', 'bomba'] };
  const m = new RoomManager({ S, makeOut: () => ({ room() {}, player() {} }) }), r = m.create();
  assert.notEqual(r.map.id, 'seker');
  for (let i = 0; i < 60; i++) { r.enterLobby(); assert.ok(r.map.kind === 'race' && r.map.id !== 'seker'); r.setMap('final', 1); assert.equal(r.map.id, 'zirve'); r.setMap('survival', 1); assert.equal(r.map.kind, 'race'); }
  for (let u = 1; u < 200; u++) {
    const q = S.questsFor(u, '2026-12-23', S.cfg);
    assert.equal(q.length, 3); assert.ok(!q.some((x) => x.id === 'surv1'));
  }
});

test('yönetim', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: T0 }, now = () => clock.t;
  const auth = new Auth({ db, clientId: 'x', now }), members = new Members({ db, S, now }), rewards = new Rewards({ growing: false, db, S, now, delays: [] });
  const settings = new Settings({ db, S, now }), presence = new Presence(), friends = new Friends({ db, S, presence, now });
  await settings.load();
  const calls = [], room = { players: new Map() };
  const live = new Proxy({ room: (c) => (c === 'ABCDE' ? room : undefined), rooms: () => [], stats: () => ({}), status: () => 'offline' },
    { get: (o, k) => o[k] || ((...a) => { calls.push([k, ...a]); }) });
  const admin = new Admin({ db, S, members, settings, cups: new Cups({ db, S, rewards, now }), mail: new Mail({ db, S, now }), live, now });
  const tok = {}, id = {};
  for (const n of ['owner', 'admin', 'admin2', 'mod', 'mod2', 'uye', 'uye2']) {
    const r = await auth.login('t-' + n, n === 'owner'); tok[n] = r.token; id[n] = r.userId;
    await members.setNick(r.userId, n === 'owner' ? 'Ana' : { admin: 'K bir', admin2: 'K iki', mod: 'K uc', mod2: 'K dort' }[n] || 'K ' + n);
  }
  const act = (who, action, target, params, o = {}) => admin.act(id[who], { action, target: id[target], params, reason: 'deneme', key: crypto.randomUUID(), ...o });
  const row = async (n) => (await db.q('SELECT * FROM users WHERE id = ?', [id[n]]))[0];
  const audit = async (n) => { const u = await row(n), [{ s }] = await db.q('SELECT COALESCE(SUM(delta),0) AS s FROM wallet_tx WHERE user_id = ?', [id[n]]); assert.equal(u.coins, s, 'bakiye defterle tutmalı'); return u.coins; };
  for (const [n, role] of [['admin', 'admin'], ['admin2', 'admin'], ['mod', 'mod'], ['mod2', 'mod']]) await act('owner', 'role', n, { role });

  await t.test('sahip değişince eskisinin yetkisi kalkar', async () => {
    const x = await auth.login('t-yeni', true);
    assert.equal((await row('owner')).role, null);
    await auth.login('t-owner', true);
    assert.equal((await row('owner')).role, 'owner');
    await db.q('DELETE FROM users WHERE id = ?', [x.userId]);
  });

  await t.test('yetki tablosu: her işlem her rolle', async () => {
    const params = { feedbackDone: { id: 1 }, voice: { hours: 1 },
      coins: { mode: 'add', amount: 10 }, level: { level: 1 }, item: { item: 'hat_cap', give: true }, quests: {}, best: { map: 'seker' }, rename: { nick: 'Yepyeni', tag: '0007' }, nick: {}, ban: { hours: 1 }, unban: {},
      kick: {}, delete: {}, role: { role: 'mod' }, setting: { name: 'event', value: { until: 0 } }, announce: { text: 'merhaba' }, cupCancel: { id: 1 }, clubRename: { id: 1, name: 'Yeni Ad', tag: 'YA' }, clubClose: { id: 1 }, cupCreate: { name: 'Kupa', startsAt: T0 + 3600e3, minutes: 60, best: 3, prizes: { first: 1, second: 0, third: 0, join: 0 } }, closeRoom: { code: 'ABCDE' }, kickPlayer: { code: 'ABCDE', pid: 1 }, report: { id: 1, result: 'right' }, warn: {}, note: { text: 'deneme notu' }, noteDelete: { id: 1 }, mail: { to: 'all', title: 'Selam', body: 'Merhaba' }, mailRevoke: { id: 1 }, codeCreate: { coins: 5, max: 1, days: 1 }, codeClose: { id: 1 }, room: { code: 'ABCDE', op: 'start' }, planSave: { kind: 'announce', startsAt: 1, payload: {} }, planCancel: { id: 1 }, errorDone: {}, perms: { list: [], limit: 1 },
    };
    assert.deepEqual(Object.keys(params).sort(), Object.keys(ACTIONS).sort());
    const min = { feedbackDone: 1, voice: 1, coins: 2, level: 2, item: 2, quests: 2, best: 2, rename: 2, nick: 1, ban: 1, unban: 1, kick: 1, delete: 3, role: 3, setting: 2, announce: 1, cupCreate: 2, cupCancel: 2, clubRename: 1, clubClose: 2, closeRoom: 1, kickPlayer: 1, report: 1, warn: 1, note: 1, noteDelete: 1, mail: 3, mailRevoke: 2, codeCreate: 3, codeClose: 3, room: 1, planSave: 2, planCancel: 2, errorDone: 2, perms: 3 };
    room.players.set(1, { id: 1, name: 'Misafir', member: null });
    for (const [who, rank] of [['uye', 0], ['mod', 1], ['admin', 2], ['owner', 3]]) {
      for (const [a, p] of Object.entries(params)) {
        // Her deneme geri alınır; yalnızca yetki yanıtına bakılır
        const real = db.tx;
        db.tx = (fn) => real.call(db, async (q) => { await fn(q); throw new Error('geri al'); });
        const e = await act(who, a, 'uye2', { ...p }).then(() => null, (x) => x);
        db.tx = real;
        assert.equal(e.status === 403, rank < min[a], `${who} ${a}: ${e.message}`);
      }
    }
  });

  await t.test('eş ya da üst rütbeye ve kendine dokunulmaz', async () => {
    for (const [w, x] of [['admin', 'admin2'], ['admin', 'owner'], ['mod', 'mod2'], ['mod', 'admin'], ['admin', 'admin']]) await assert.rejects(act(w, 'nick', x), { status: 403 }, w + x);
    await assert.rejects(act('admin', 'coins', 'admin', { mode: 'add', amount: 5 }), { status: 403 });
    for (const a of ['ban', 'delete', 'role']) await assert.rejects(act('owner', a, 'owner', { hours: 1, role: null }), { status: 403 });
    await act('owner', 'coins', 'owner', { mode: 'add', amount: 5 });
    room.players.set(2, { id: 2, name: 'x', member: { id: id.admin } });
    await assert.rejects(act('mod', 'kickPlayer', null, { code: 'ABCDE', pid: 2 }), { status: 403 });
    await assert.rejects(act('mod', 'closeRoom', null, { code: 'YOKYO' }), { status: 404 });
  });

  await t.test('coin: aynı istek, eşzamanlılık, eksi bakiye, günlük sınır', async () => {
    const key = crypto.randomUUID();
    const r = await Promise.all([1, 2, 3].map(() => act('owner', 'coins', 'uye', { mode: 'add', amount: 1000 }, { key })));
    assert.equal(r.filter((x) => !x.repeat).length, 1); assert.equal(await audit('uye'), 1000);
    await Promise.all([1, 2, 3, 4].map((i) => act(i % 2 ? 'owner' : 'admin', 'coins', 'uye', { mode: 'add', amount: 100 })));
    assert.equal(await audit('uye'), 1400);
    await assert.rejects(act('owner', 'coins', 'uye', { mode: 'sub', amount: 1401 }), /yalnızca/);
    for (const amount of [-5, 1.5, '10', NaN, 1e9]) await assert.rejects(act('owner', 'coins', 'uye', { mode: 'add', amount }), /tam sayı/);
    await assert.rejects(act('owner', 'coins', 'uye', { mode: 'x', amount: 1 }), /Geçersiz/);
    await act('owner', 'coins', 'uye', { mode: 'set', amount: 250 }); assert.equal(await audit('uye'), 250);
    await assert.rejects(act('owner', 'coins', 'uye', { mode: 'add', amount: 1 }, { reason: ' ' }), /sebep/);
    await assert.rejects(act('admin', 'coins', 'uye', { mode: 'add', amount: S.DAILY_GRANT }), /sınırın/);
    assert.equal(await audit('uye'), 250, 'reddedilen işlem geri alınır');
    const two = await Promise.allSettled([1, 2].map(() => act('admin2', 'coins', 'uye', { mode: 'add', amount: 15000 })));
    assert.equal(two.filter((x) => x.status === 'fulfilled').length, 1, 'sınır eşzamanlı aşılmaz');
  });

  await t.test('seviye: yükselt, düşür, yeniden çıkınca tur ödülü yazılır', async () => {
    await act('admin', 'level', 'uye2', { level: 5 });
    let u = await members.me(id.uye2);
    assert.equal(u.level, 5); assert.equal(u.crowns, 15); assert.ok(u.items.includes('face_robot') && u.items.includes('plate_champion')); assert.equal(u.stats.wins, 0);
    const coins = await audit('uye2');
    await members.setLook(id.uye2, { color: 1, look: { face: 'face_robot' } });
    await act('admin', 'level', 'uye2', { crowns: 0 });
    u = await members.me(id.uye2);
    assert.equal(u.level, 0); assert.ok(!u.items.includes('face_robot')); assert.equal(u.look.face, null); assert.equal(await audit('uye2'), coins);
    const out = new Map();
    await rewards.settle({ kind: 'final', final: true, timed: true, raceId: 'r1', mapId: 'seker', endedAt: clock.t, rows: ['uye2', 'uye', 'mod'].map((n, i) => ({ userId: id[n], place: i + 1, won: !i, qualified: !i, time: 40000 + i, pushes: 0, doors: 0 })) }, (r, s) => out.set(r.userId, s));
    assert.equal(out.get(id.uye2).crowns, 1); assert.equal(out.get(id.uye2).coins, 60);
    u = await members.me(id.uye2); assert.equal(u.level, 1); assert.equal(u.stats.wins, 1);
    assert.equal(await audit('uye2'), out.get(id.uye2).balance);
    await act('admin', 'level', 'uye2', { level: 4, rewards: false });
    assert.ok(!(await members.me(id.uye2)).items.includes('plate_champion'));
    await assert.rejects(act('admin', 'level', 'uye2', { level: 21 }), /arasında/);
  });

  await t.test('parça, görev, süre, takma ad', async () => {
    await act('admin', 'item', 'uye', { item: 'hat_crown', give: true });
    await assert.rejects(act('admin', 'item', 'uye', { item: 'hat_crown', give: true }), /zaten/);
    await members.setLook(id.uye, { color: 1, look: { hat: 'hat_crown' } });
    await act('admin', 'item', 'uye', { item: 'hat_crown', give: false });
    assert.equal((await members.me(id.uye)).look.hat, null);
    await assert.rejects(act('admin', 'item', 'uye', { item: '__proto__', give: true }), /Bilinmeyen/);
    // Görev tamamla, sıfırla, yeniden tamamla: ikisi de ödenir
    // Görevler üye numarasına göre değişir; hepsi final olan bu turlar tur geçme, hayatta kalma ve arkadaş görevini ilerletmez
    const doable = S.questsFor(id.uye, S.dayKey(clock.t)).filter((q) => !['pass3', 'surv1', 'friend2', 'grab5', 'escape3', 'tail2', 'dive15', 'goal1', 'egg3'].includes(q.id)).length, pay = () => db.q("SELECT COUNT(*) AS n FROM wallet_tx WHERE user_id = ? AND source = 'quest'", [id.uye]);
    const play = async (tag) => { for (let i = 0; i < 6; i++) await rewards.settle({ kind: 'final', final: true, timed: true, raceId: tag + i, mapId: i % 2 ? 'gece' : 'seker', endedAt: clock.t, rows: ['uye', 'uye2', 'mod'].map((n, k) => ({ userId: id[n], place: k + 1, won: !k, qualified: true, time: 60000, pushes: 5, doors: 4 })) }, () => {}); };
    await play('q'); const [{ n: n1 }] = await pay(); assert.equal(n1, doable);
    await act('admin', 'quests', 'uye'); await play('w'); const [{ n: n2 }] = await pay(); assert.equal(n2, n1 * 2);
    await audit('uye');
    await act('admin', 'best', 'uye', { map: 'seker' }); assert.equal((await members.me(id.uye)).bests.seker, undefined);
    await db.q("INSERT INTO trial_bests VALUES ('seker', ?, 30000, 'x', NOW())", [id.uye]); assert.equal((await admin.user(id.uye)).trials.seker, 30000);
    await act('admin', 'best', 'uye', { map: 'seker', trial: true }); assert.deepEqual((await admin.user(id.uye)).trials, {});
    await act('mod', 'nick', 'uye'); const u = await members.me(id.uye); assert.equal(u.nick, 'Oyuncu'); assert.equal(u.renameAt, 0);
    await members.setNick(id.uye, 'Yeni Ad');
  });

  await t.test('ad ve etiket düzenleme', async () => {
    const ren = (n, nick, tag, who = 'admin') => act(who, 'rename', n, { nick, tag });
    await ren('uye', 'Yeni Ad', '0001');
    let u = await members.me(id.uye); assert.equal(u.nick + '#' + u.tag, 'Yeni Ad#0001');
    assert.equal(await friends.byTag('Yeni Ad#0001'), id.uye);
    await assert.rejects(ren('uye2', 'Yeni Ad', '0001'), /başka bir oyuncuda/);
    await assert.rejects(ren('uye', 'Yeni Ad', '0001'), /zaten/);
    await assert.rejects(ren('uye', 'Yeni Ad', '0000', 'owner'), /özel/);
    await ren('owner', 'Ana', '0000', 'owner'); assert.equal((await members.me(id.owner)).tag, '0000');
    for (const x of ['12', '12345', 'abcd', 1234, null]) await assert.rejects(ren('uye', 'Yeni Ad', x), /4 rakam/);
    for (const x of ['ab', '', null, '#####']) await assert.rejects(ren('uye', x, '0002'), /karakter/);
    const t1 = (await row('uye')).nick_changed_at; clock.t += 1000; await ren('uye', 'Yeni Ad', '7777');
    assert.deepEqual((await row('uye')).nick_changed_at, t1, 'yalnızca etiket değişince ad bekleme süresi değişmez');
    clock.t = T0 + 9 * 86400e3; await members.setNick(id.uye, 'Bambaska'); u = await members.me(id.uye); assert.equal(u.tag, '7777', 'oyuncu ad değiştirince etiket korunur');
    clock.t += 8 * 86400e3; await members.setNick(id.uye, 'Yeni Ad'); clock.t = T0;
  });

  await t.test('kişiye özel izin: açma, kapama, sınır, rol değişince sıfırlama', async () => {
    const session = (n) => auth.session('parkur_s=' + tok[n]), full = (r) => S.permsOf(r);
    // Her izin tek başına: yalnızca ona bağlı işlemler açılır
    const params = { eco: ['coins', { mode: 'add', amount: 1 }], item: ['item', { item: 'hat_party', give: true }], maps: ['setting', { name: 'mapsOff', value: ['x'] }], shop: ['setting', { name: 'hidden', value: ['x'] }], rewards: ['setting', { name: 'event', value: { until: 0 } }], system: ['setting', { name: 'maintenance', value: {} }], say: ['announce', { text: 'selam' }], comp: ['setting', { name: 'ranked', value: {} }], season: ['setting', { name: 'season', value: {} }], words: ['setting', { name: 'words', value: {} }], reset: ['quests', {}], warn: ['note', { text: 'nottt' }] };
    const real = db.tx, dry = async (a, p) => { db.tx = (fn) => real.call(db, async (q) => { await fn(q); throw new Error('geri al'); }); const e = await act('mod2', a, 'uye2', p).then(() => null, (x) => x); db.tx = real; return e.status !== 403; };
    for (const perm of Object.keys(params)) {
      await act('owner', 'perms', 'mod2', { list: [perm], limit: S.DAILY_GRANT });
      assert.deepEqual(admin.perms(await session('mod2')), [perm]);
      for (const [k, [a, p]] of Object.entries(params)) assert.equal(await dry(a, p), k === perm, `${perm} izniyle ${k}`);
    }
    await act('owner', 'perms', 'mod2', { list: ['eco'], limit: 50 });
    await assert.rejects(act('mod2', 'coins', 'uye2', { mode: 'add', amount: 51 }), /sınırın 50/); await act('mod2', 'coins', 'uye2', { mode: 'add', amount: 50 });
    await assert.rejects(act('mod2', 'coins', 'uye2', { mode: 'add', amount: 1 }), /sınırın 50/);
    await assert.rejects(act('mod2', 'coins', 'admin', { mode: 'add', amount: 0 }), { status: 403 }, 'izin rütbeyi aşmaz');
    for (const w of ['mod2', 'admin']) for (const x of ['mod2', 'admin', 'mod']) await assert.rejects(act(w, 'perms', x, { list: full('admin'), limit: 1 }), { status: 403 }, `${w} ${x}`);
    await assert.rejects(act('owner', 'perms', 'owner', { list: [], limit: 1 }), { status: 403 }); await assert.rejects(act('owner', 'perms', 'uye', { list: [], limit: 1 }), /yetkili değil/);
    await assert.rejects(act('owner', 'perms', 'mod2', { list: ['__proto__'], limit: 1 }), /Geçersiz/); await assert.rejects(act('owner', 'perms', 'mod2', { list: ['eco'], limit: 50 }), /değiştirmedin/);
    await act('owner', 'perms', 'admin', { list: full('admin').filter((x) => x !== 'eco'), limit: S.DAILY_GRANT }); await assert.rejects(act('admin', 'coins', 'uye', { mode: 'add', amount: 1 }), { status: 403 });
    await act('owner', 'role', 'admin', { role: 'mod' }); assert.deepEqual(admin.perms(await session('admin')), full('mod')); await act('owner', 'role', 'admin', { role: 'admin' });
    await act('owner', 'role', 'mod2', { role: null }); assert.deepEqual(admin.perms(await session('mod2')), []); await act('owner', 'role', 'mod2', { role: 'mod' });
    const st = (await admin.staff()).find((x) => x.id === id.mod2); assert.equal(st.given, 50); assert.equal(st.limit, S.DAILY_GRANT); assert.deepEqual(st.perms, full('mod'));
  });

  await t.test('uyarı, not ve geçmiş', async () => {
    await act('mod', 'warn', 'uye', {}, { reason: 'Adını düzelt' }); let u = await members.me(id.uye);
    assert.equal(u.warnings.length, 1); assert.equal(u.warnings[0].text, 'Adını düzelt');
    await members.readWarning(id.uye2, u.warnings[0].id); assert.equal((await members.me(id.uye)).warnings.length, 1, 'başkası okuyamaz');
    await members.readWarning(id.uye, u.warnings[0].id); assert.equal((await members.me(id.uye)).warnings.length, 0);
    await act('mod', 'note', 'uye', { text: 'gizli not' }); const s = { role: 'mod', userId: id.mod }, d = await admin.user(id.uye, s);
    assert.equal(d.notes[0].text, 'gizli not'); assert.ok(d.record.some((x) => x.action === 'warn')); assert.ok(d.warnings[0].read_at);
    assert.equal((await admin.user(id.uye, { role: 'mod', extra: { on: [], off: ['warn'] } })).notes, null); assert.ok(!JSON.stringify(await members.me(id.uye)).includes('gizli not'));
    await assert.rejects(act('mod2', 'noteDelete', 'uye', { id: d.notes[0].id }), /kendi/); await act('mod', 'noteDelete', 'uye', { id: d.notes[0].id });
    // Ses yasağı: süreli konur, oyuncunun kaydında görünür, geri alınır
    await assert.rejects(act('mod', 'voice', 'uye', { hours: 24 }, { reason: '' }), /sebep/); await assert.rejects(act('mod', 'voice', 'uye', { hours: 5 }, { reason: 'Küfür etti' }), /süre/i);
    await act('mod', 'voice', 'uye', { hours: 24 }, { reason: 'Küfür etti' }); assert.equal((await members.brief(id.uye)).voiceUntil, clock.t + 24 * 3600e3);
    const v = await admin.user(id.uye, { role: 'mod', extra: { on: [], off: [] } }); assert.ok(v.record.some((x) => x.action === 'voice')); assert.equal((v.user || v).voice, clock.t + 24 * 3600e3);
    await act('mod', 'voice', 'uye', { hours: 0 }); assert.equal((await members.brief(id.uye)).voiceUntil, 0); await assert.rejects(act('mod', 'voice', 'uye', { hours: 0 }), /zaten açık/);
    for (let i = 0; i < 5; i++) await act('mod', 'warn', 'uye2'); await assert.rejects(act('mod', 'warn', 'uye2'), /5 uyarı/);
    await db.q('DELETE FROM warnings');
  });

  await t.test('kelime süzgeci ve şüpheliler', async () => {
    const w = (bad, ok) => act('admin', 'setting', null, { name: 'words', value: { bad, ok } });
    assert.equal(checkName('Lahmacun'), null); await w(['lahmacun', 'pat'], ['sikke', 'kaltaklı']);
    assert.equal(checkName('L4hmacun'), 'bad'); assert.equal(checkName('Pat'), 'bad'); assert.equal(checkName('Patron'), null, 'kısa kelime tek başına sayılır'); assert.equal(checkName('Kaltaklı'), null);
    await assert.rejects(members.setNick(id.uye2, 'Lahmacun'), /uygun değil/);
    for (const [b, o] of [[['ab'], []], [['aynı'], ['aynı']], ['x', []], [[], Array(201).fill('kelime')]]) await assert.rejects(w(b, o), { status: 400 });
    await settings.load(); assert.equal(checkName('Lahmacun'), 'bad', 'yeniden başlayınca sürer'); await w([], []); assert.equal(checkName('Lahmacun'), null);
    await w([], ['admin']); assert.equal(checkName('Admin'), 'reserved', 'izinli kelime yetkili taklidine yol açmaz'); await w([], []);
    assert.deepEqual(await admin.suspects(), []);
    const extra = []; for (let i = 0; i < 9; i++) extra.push((await auth.login('t-hiz' + i)).userId);
    await db.q('DELETE FROM map_bests'); for (const [i, x] of extra.entries()) await db.q("INSERT INTO map_bests VALUES ('gece', ?, ?, ?)", [x, i ? 60000 : 20000, new Date(clock.t)]);
    await db.q("INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, 9000, 'race', 'x', ?), (?, 9000, 'admin', 'y', ?)", [extra[1], new Date(clock.t), extra[2], new Date(clock.t)]);
    for (let i = 0; i < 5; i++) await db.q("INSERT INTO race_results (race_id, user_id, map_id, place, racers, crowns, coins, created_at, fixes) VALUES (?, ?, 'gece', 1, 3, 0, 0, ?, 4)", ['f' + i, extra[3], new Date(clock.t)]);
    const sus = await admin.suspects(); assert.deepEqual(sus.map((x) => [x.id, x.why[0].kind]).sort((a, b) => a[0] - b[0]), [[extra[0], 'time'], [extra[1], 'coins'], [extra[3], 'fixes']]);
    await db.q('DELETE FROM users WHERE id IN (?)', [extra]);
  });

  await t.test('yasak', async () => {
    await assert.rejects(act('mod', 'ban', 'uye', { hours: 720 }), /7 gün/); await assert.rejects(act('mod', 'ban', 'uye', { hours: 0 }), /7 gün/);
    await act('mod', 'ban', 'uye', { hours: 24 });
    assert.deepEqual(calls.at(-1).slice(0, 2), ['drop', id.uye]);
    const s = await auth.session('parkur_s=' + tok.uye); assert.equal(s.ban.reason, 'deneme');
    assert.ok(!(await members.leaderboard('all', null)).rows.some((r) => r.nick === 'Yeni Ad'));
    await assert.rejects(act('mod2', 'unban', 'uye'), { status: 403 }); await assert.rejects(act('mod2', 'ban', 'uye', { hours: 1 }), { status: 403 });
    clock.t += 25 * 3600e3; assert.equal((await auth.session('parkur_s=' + tok.uye)).ban, null, 'süresi dolar'); clock.t = T0;
    await act('mod', 'unban', 'uye');
    await act('admin', 'ban', 'mod', { hours: 0 });
    await assert.rejects(act('mod', 'announce', null, { text: 'selam' }), { status: 403 }, 'yasaklı moderatör işlem yapamaz');
    assert.equal((await auth.session('parkur_s=' + tok.mod)).ban.until, null);
    await act('owner', 'unban', 'mod');
  });

  await t.test('ayarlar: denetim, anında etki, yeniden başlatma, 2x', async () => {
    const set = (name, value, who = 'admin') => act(who, 'setting', null, { name, value });
    for (const [n, v] of [['race', { dnf: -1 }], ['prices', { ...S.cfg.prices, hat_cap: 0 }], ['hidden', ['yok']], ['mapsOff', ['petek', 'zirve', 'ucantac', 'lav', 'tacikoru', 'yildiz']], ['mapsOff', S.MAPS.filter((m) => m.kind === 'race').map((m) => m.id)], ['event', { until: T0 - 1 }], ['maintenance', { on: 'evet' }], ['constructor', {}], ['yok', 1]]) await assert.rejects(set(n, v), { status: 400 }, n);
    await set('prices', { ...S.cfg.prices, hat_cap: 77 });
    await assert.rejects(members.buy(id.uye, 'hat_cap', 250), { status: 409 });
    const before = await audit('uye'); await members.buy(id.uye, 'hat_cap', 77); assert.equal(await audit('uye'), before - 77);
    await set('hidden', ['hat_party']); await assert.rejects(members.buy(id.uye, 'hat_party'), /satılık/);
    const old = S.cfg;
    await set('event', { until: T0 + 3600e3 });
    const go = async (raceId, extra) => { let r; clock.t = T0 + 2 * 86400e3; await rewards.settle({ kind: 'final', final: true, timed: true, raceId, mapId: 'gece', endedAt: clock.t, rows: ['uye2', 'uye', 'mod'].map((n, i) => ({ userId: id[n], place: i + 1, won: !i, qualified: !i, time: 60000, pushes: 0, doors: 0 })), ...extra }, (x, s) => { if (x.userId === id.uye2) r = s; }); clock.t = T0; return r; };
    assert.equal((await go('e1', { startedAt: T0 })).coins, 120); assert.equal((await go('e2', { startedAt: T0, cfg: old })).coins, 60, 'tur kendi ayarını kullanır');
    // Eski sürümden kalan ayar: bilinen alan korunur, yeni alan varsayılanla gelir
    const S0 = await load(), s0 = new Settings({ db, S: S0, now }), cur = await db.q("SELECT value FROM settings WHERE name = 'race'");
    await db.q("REPLACE INTO settings VALUES ('race', ?, NULL, ?)", [JSON.stringify({ first: 44, second: 30, third: 20, finish: 20, dnf: 5, cap: 500 }), new Date(T0)]); await s0.load();
    assert.deepEqual(S0.cfg.race, { advance: 15, first: 44, second: 30, third: 20, dnf: 5, cap: 500 });
    await db.q("DELETE FROM settings WHERE name = 'race'"); assert.equal(cur.length, 0);
    const S2 = await load(), s2 = new Settings({ db, S: S2, now }); await s2.load();
    assert.deepEqual(S2.cfg, S.cfg, 'yeniden başlatınca kalır');
    clock.t = T0 + 7200e3; await s2.load(); assert.equal(S2.cfg.event.until, T0 + 3600e3, 'süresi geçmiş etkinlik yüklenir'); clock.t = T0;
  });

  await t.test('HTTP: üyeye kapalı, yetki alınınca anında düşer, arama güvenli', async (t2) => {
    const app = express(); app.use('/api', createApi({ m: { db, auth, members, friends, settings, admin }, dev: false, publicOrigin: 'http://oyun', onChange() {}, onDelete() {} }));
    db.ready = true;
    const srv = http.createServer(app).listen(0); await new Promise((r) => srv.once('listening', r)); t2.after(() => srv.close());
    const call = async (who, method, path, body, origin = 'http://oyun') => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api${path}`, { method, headers: { Origin: origin, 'Content-Type': 'application/json', ...(who ? { Cookie: 'parkur_s=' + tok[who] } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
    for (const p of ['/overview', '/users', '/users/' + id.uye, '/rooms', '/staff', '/log', '/find?tag=a']) { assert.equal((await call('uye', 'GET', '/admin' + p)).s, 404, p); assert.equal((await call(null, 'GET', '/admin' + p)).s, 401, p); }
    assert.equal((await call('mod', 'GET', '/admin/staff')).s, 403);
    assert.equal((await call('owner', 'GET', '/admin/staff')).d.length, 5);
    const body = { action: 'announce', params: { text: 'selam' }, key: crypto.randomUUID() };
    assert.equal((await call('owner', 'POST', '/admin/act', body, 'http://kotu')).s, 403);
    assert.equal((await call('admin2', 'POST', '/admin/act', body)).s, 200);
    await act('owner', 'role', 'admin2', { role: null });
    assert.equal((await call('admin2', 'GET', '/admin/overview')).s, 404);
    for (const q of ['%', '_', "' OR 1=1 --", '\\']) assert.equal((await call('mod', 'GET', '/admin/users?q=' + encodeURIComponent(q))).d.rows.length, 0, q);
    assert.equal((await call('mod', 'GET', '/admin/users?q=yeni&sort=coins')).d.rows.length, 1);
    const own = (await call('mod', 'GET', '/admin/log')).d; assert.ok(own.length && own.every((r) => r.actor_name.startsWith('K uc#')));
    assert.ok(!('role' in (await call('uye', 'GET', '/me')).d));
    assert.equal((await call('uye', 'GET', '/config')).d.shop.prices.hat_cap, 77);
    await act('admin', 'ban', 'uye', { hours: 1 });
    assert.equal((await call('uye', 'GET', '/me')).d.banned.reason, 'deneme'); assert.equal((await call('uye', 'POST', '/shop/buy', { item: 'hat_top' })).s, 403);
  });

  await t.test('şikâyet: tekrar yok, rütbe gözetilir, hepsi birden kapanır', async () => {
    const rep = new Reports({ db, now }), who = async (n) => { const u = await row(n); return { id: u.id, name: `${u.nick}#${u.tag}` }; };
    const add = async (a, b, o = {}) => rep.add({ from: a ? await who(a) : { id: null, name: 'Ali (misafir)' }, to: b ? await who(b) : { id: null, name: 'Veli (misafir)' }, reason: 'cheat', code: 'ABCDE', map: 'seker', info: '3 konum düzeltmesi', ...o });
    await add('uye2', 'uye'); await assert.rejects(add('uye2', 'uye'), /zaten/); await add(null, 'uye', { reason: 'name' }); await add('uye', 'mod'); await add('uye', null); await add('uye', 'admin');
    await assert.rejects(add('uye', 'uye2', { reason: 'x' }), /sebep/);
    const seen = async (n, role) => (await admin.reports({ role })).map((r) => r.target_name.split('#')[0]);
    assert.deepEqual((await seen('mod', 'mod')).sort(), ['Veli (misafir)', 'Yeni Ad', 'Yeni Ad']);
    assert.deepEqual((await seen('admin', 'admin')).filter((n) => n.startsWith('K ')), ['K uc']);
    const all = await admin.reports({ role: 'owner' }); assert.equal(all.length, 5); assert.equal(all[0].total, 2); assert.equal(all[0].info, '3 konum düzeltmesi');
    const by = (name) => all.find((r) => r.target_name.startsWith(name)).id;
    await assert.rejects(act('mod', 'report', null, { id: by('K uc'), result: 'right' }), /daha yetkili/); await assert.rejects(act('uye2', 'report', null, { id: by('Yeni Ad') }), /yetkin/);
    await assert.rejects(act('mod', 'report', null, { id: by('Yeni Ad') }), /sonuç/); await act('mod', 'report', null, { id: by('Yeni Ad'), result: 'right' }); assert.equal((await admin.reports({ role: 'owner' })).length, 3);
    { const [c] = await admin.closedReports({ role: 'mod' }); assert.equal(c.result, 'right'); assert.equal(c.by_nick, 'K uc'); }
    await assert.rejects(act('mod', 'report', null, { id: by('Yeni Ad'), result: 'weak' }), /kapanmış/); assert.equal((await admin.overview()).reports, 3);
    await add('uye2', 'uye');
  });

  await t.test('ad süzgeci üyede ve panelde', async () => {
    clock.t = T0 + 60 * 86400e3;
    await assert.rejects(members.setNick(id.uye2, 'Orospu'), /uygun değil/); await assert.rejects(members.setNick(id.uye2, 'Kurucu'), /yetkililere/);
    await members.setNick(id.owner, 'Kurucu'); await assert.rejects(act('owner', 'rename', 'uye2', { nick: 's1kt1r', tag: '1234' }), /uygun değil/);
    clock.t = T0;
  });

  await t.test('hesap silme kayıttaki adı temizler', async () => {
    await act('owner', 'delete', 'uye');
    assert.equal(await row('uye'), undefined);
    const rows = await db.q('SELECT * FROM admin_log WHERE target_id = ?', [id.uye]);
    assert.ok(rows.length > 5 && rows.every((r) => r.target_name === null)); assert.ok(!JSON.stringify(rows).includes('Yeni Ad'));
    const rep = await db.q('SELECT * FROM reports'); assert.ok(rep.length >= 2 && !JSON.stringify(rep).includes('Yeni Ad'), 'şikâyetlerden de silinir');
  });
});
