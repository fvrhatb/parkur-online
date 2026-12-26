const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { cfg, load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Settings } = require('../server/settings');
const { Admin } = require('../server/admin');
const { Mail } = require('../server/mail');
const T0 = Date.parse('2026-12-25T10:00:00Z'), DAY = 86400e3;

test('posta ve kodlar', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: T0 }, now = () => clock.t;
  for (const x of ['mails', 'codes']) await db.q('DELETE FROM ' + x);
  const auth = new Auth({ db, clientId: 'x', now }), mail = new Mail({ db, S, now }), members = new Members({ db, S, mail, now }), settings = new Settings({ db, S, now });
  await settings.load();
  const sent = [], live = new Proxy({ mailed: (...a) => sent.push(a), status: () => 'offline' }, { get: (o, k) => o[k] || (() => {}) }), admin = new Admin({ db, S, members, settings, mail, live, now });
  const id = {};
  for (const n of ['owner', 'admin', 'admin2', 'a', 'b', 'c']) { id[n] = (await auth.login('t-' + n, n === 'owner')).userId; await members.setNick(id[n], 'Kişi ' + Object.keys(id).length); }
  const act = (who, action, params, o = {}) => admin.act(id[who], { action, params, key: crypto.randomUUID(), ...o });
  for (const n of ['admin', 'admin2']) await act('owner', 'role', { role: 'admin' }, { target: id[n] });
  const coins = async (n) => { const [u] = await db.q('SELECT coins FROM users WHERE id = ?', [id[n]]), [{ s }] = await db.q('SELECT COALESCE(SUM(delta), 0) AS s FROM wallet_tx WHERE user_id = ?', [id[n]]); assert.equal(u.coins, s, 'bakiye defterle tutmalı'); return u.coins; };
  const letter = (to, o = {}) => ({ to: to === 'all' ? 'all' : to.map((n) => id[n]), title: 'Başlık', body: 'Merhaba\nnasılsın', ...o });
  const last = async (n) => (await mail.inbox(id[n]))[0];

  await t.test('gelir, okunur, hediye bir kez alınır', async () => {
    await act('owner', 'mail', letter(['a'], { coins: 100, item: 'hat_party' }));
    assert.deepEqual(sent.at(-1), [[id.a]]); assert.equal((await members.me(id.a)).mail, 1); assert.equal((await members.me(id.b)).mail, 0);
    const m = await last('a'); assert.equal(m.body, 'Merhaba\nnasılsın'); assert.equal(m.read, false);
    await mail.read(id.a); assert.equal((await last('a')).read, true); assert.equal((await members.me(id.a)).mail, 1, 'hediye bekliyor');
    await assert.rejects(mail.hide(id.a, m.id), /Önce hediyeni/); await assert.rejects(mail.claim(id.b, m.id), { status: 404 }, 'başkasının mektubu');
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => mail.claim(id.a, m.id)));
    assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1); assert.equal(await coins('a'), 100); assert.ok((await members.me(id.a)).items.includes('hat_party'));
    assert.equal((await members.me(id.a)).mail, 0); await mail.hide(id.a, m.id); assert.equal((await mail.inbox(id.a)).length, 0); await assert.rejects(mail.claim(id.a, m.id), { status: 404 });
  });

  await t.test('herkese tek kayıt; sonradan gelen almaz; geri çekilen ve süresi dolan verilmez', async () => {
    await act('owner', 'mail', letter('all', { coins: 10, days: 2 })); const m = await last('b');
    assert.equal((await db.q('SELECT COUNT(*) AS n FROM mail_to WHERE mail_id = ?', [m.id]))[0].n, 0, 'okunana kadar satır açılmaz');
    clock.t += 1000; const late = (await auth.login('t-gec')).userId; await members.setNick(late, 'Geç'); assert.equal((await mail.inbox(late)).length, 0); await assert.rejects(mail.claim(late, m.id), { status: 404 });
    await Promise.all([mail.claim(id.a, m.id), mail.claim(id.b, m.id)]); assert.equal(await coins('b'), 10);
    const [row] = await mail.list({ all: true }); assert.equal(row.claimed, 2); assert.equal(row.people, 6);
    await act('owner', 'mailRevoke', { id: m.id }); await assert.rejects(mail.claim(id.c, m.id), { status: 404 }); assert.equal((await mail.inbox(id.c)).length, 0); assert.equal((await mail.inbox(id.b)).length, 1, 'alanda durur');
    await assert.rejects(act('owner', 'mailRevoke', { id: m.id }), /zaten/);
    await act('owner', 'mail', letter(['c'], { coins: 5, days: 1 })); const e = await last('c'); clock.t += DAY + 1; await assert.rejects(mail.claim(id.c, e.id), { status: 404 }); assert.equal((await members.me(id.c)).mail, 0); assert.equal(await coins('c'), 0);
    assert.equal((await mail.list({ all: true }))[0].state, 'expired'); clock.t = T0 + 2000;
  });

  await t.test('yetki: toplu gönderim, sınır, eş rütbe, kendi hediyesi, başkasının mektubu', async () => {
    await assert.rejects(act('admin', 'mail', letter('all')), { status: 403 }); await assert.rejects(act('admin', 'codeCreate', { coins: 1, max: 1, days: 1 }), { status: 403 });
    await assert.rejects(act('admin', 'mail', letter(['a', 'b', 'c'], { coins: 7000 })), /sınırın/); await act('admin', 'mail', letter(['a', 'b'], { coins: 10000 }));
    await assert.rejects(act('admin', 'mail', letter(['a'], { coins: 1 })), /sınırın/, 'hediye günlük sınıra sayılır');
    for (const n of ['admin', 'admin2', 'owner']) await assert.rejects(act('admin', 'mail', letter([n], { item: 'hat_party' })), { status: 403 }); await act('admin', 'mail', letter(['admin2']));
    await assert.rejects(act('admin2', 'mailRevoke', { id: (await last('a')).id }), { status: 403 }); await act('admin', 'mailRevoke', { id: (await last('a')).id });
    await act('owner', 'perms', { list: ['mail', 'gift'], limit: 1000 }, { target: id.admin2 }); await act('admin2', 'mail', letter('all', { coins: 1 }));
    await assert.rejects(mail.claim(id.admin2, (await last('admin2')).id), /Kendi hazırladığın/); await mail.claim(id.a, (await last('a')).id);
    await act('owner', 'perms', { list: ['mail'], limit: 1000 }, { target: id.admin2 }); await assert.rejects(act('admin2', 'mail', letter(['a'], { coins: 1 })), { status: 403 }); await act('admin2', 'mail', letter(['a']));
    for (const bad of [{ to: [] }, { to: [999999] }, { to: ['1'] }, { title: '' }, { body: ' ' }, { coins: -1 }, { coins: 1.5 }, { coins: 100001 }, { item: 'yok' }, { item: '__proto__' }, { item: S.ITEMS.find((i) => i.rank).id }, { days: 0 }]) await assert.rejects(act('owner', 'mail', { ...letter(['a']), ...bad }), { status: 400 }, JSON.stringify(bad));
  });

  await t.test('kod: herkes bir kez, sınır aşılmaz, süre ve kapatma', async () => {
    const { code } = await act('owner', 'codeCreate', { code: 'yaz2027', coins: 50, item: 'hat_cap', max: 2, days: 3 }); assert.equal(code, 'YAZ2027');
    await assert.rejects(act('owner', 'codeCreate', { code: 'YAZ2027', coins: 1, max: 1, days: 1 }), /daha önce/);
    const b0 = await coins('b'), same = await Promise.allSettled([1, 2, 3].map(() => mail.redeem(id.b, ' yaz 2027'))); assert.equal(same.filter((x) => x.status === 'fulfilled').length, 1); assert.equal(await coins('b'), b0 + 50);
    const two = await Promise.allSettled([mail.redeem(id.a, 'YAZ2027'), mail.redeem(id.c, 'YAZ2027')]); assert.equal(two.filter((x) => x.status === 'fulfilled').length, 1, 'son hak bir kişiye'); assert.match(two.find((x) => x.reason).reason.message, /hakkı bitmiş/);
    assert.equal((await mail.codes())[0].state, 'full'); await assert.rejects(mail.redeem(id.a, 'YOKYOK'), { status: 404 }); for (const x of [null, {}, '', "' OR 1=1"]) await assert.rejects(mail.redeem(id.a, x), { status: 404 });
    const r = await act('owner', 'codeCreate', { coins: 5, max: 10, days: 1 }); assert.match(r.code, /^[A-Z2-9]{8}$/); clock.t += DAY + 1; await assert.rejects(mail.redeem(id.a, r.code), /süresi/); clock.t = T0 + 2000;
    await act('owner', 'codeClose', { id: (await mail.codes())[0].id }); await assert.rejects(mail.redeem(id.a, r.code), { status: 404 });
    for (const bad of [{ coins: 0 }, { max: 0 }, { days: 400 }, { code: 'ÇOK1' }, { code: 'AB' }]) await assert.rejects(act('owner', 'codeCreate', { coins: 5, max: 10, days: 1, ...bad }), { status: 400 });
    await coins('a'); await coins('c');
  });

  await t.test('hesap silinince mektup ve kod kaydı gider', async () => {
    await act('owner', 'mail', letter(['b'], { title: 'Kişiye özel' })); await members.remove(id.b);
    for (const x of ['mail_to', 'code_uses']) assert.equal((await db.q(`SELECT COUNT(*) AS n FROM ${x} WHERE user_id = ?`, [id.b]))[0].n, 0);
    assert.equal((await db.q("SELECT COUNT(*) AS n FROM mails WHERE title = 'Kişiye özel'"))[0].n, 0);
  });

  await t.test('haber kutusu', async () => {
    await act('admin', 'setting', { name: 'news', value: { text: 'Kış geldi', until: now() + DAY } }); assert.equal(settings.view().news.text, 'Kış geldi');
    clock.t += DAY + 1; assert.equal(settings.view().news.text, ''); clock.t = T0; await assert.rejects(act('admin', 'setting', { name: 'news', value: { text: 'x', until: now() - 1 } }), { status: 400 });
  });
});
