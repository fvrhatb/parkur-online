const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { cfg, load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Settings } = require('../server/settings');
const { Admin } = require('../server/admin');
const { Mail } = require('../server/mail');
const { Cups } = require('../server/cups');
const { Schedule } = require('../server/schedule');
const T0 = Date.parse('2026-12-25T10:00:00Z'), H = 3600e3, DAY = 24 * H;

test('çakışmalar', async () => {
  const S = await load(), x = (kind, startsAt, payload, o = {}) => ({ kind, startsAt, payload, ...o }), ev = x('event', T0, { hours: 24 }, { id: 1 });
  assert.equal(S.clashes(x('event', T0 + 23 * H, { hours: 1 }), [ev]).length, 1); assert.equal(S.clashes(x('event', T0 + 24 * H, { hours: 1 }), [ev]).length, 0); assert.equal(S.clashes({ ...ev }, [ev]).length, 0, 'kendisiyle çakışmaz');
  assert.equal(S.clashes(x('gift', T0, {}), [x('gift', T0, {})]).length, 0); assert.equal(S.clashes(x('maintenance', T0 + H, { minutes: 30 }), [ev]).length, 1); assert.equal(S.clashes(x('sale', T0, { hours: 5 }), [ev]).length, 0);
  assert.equal(S.clashes(x('event', T0 + 21 * DAY + H, { hours: 1 }), [x('event', T0, { hours: 3 }, { weekly: true })]).length, 1, 'haftalık işin sonraki tekrarı');
  assert.equal(S.clashes(x('event', T0 - 14 * DAY, { hours: 3 }, { weekly: true }), [x('event', T0 + H, { hours: 1 })])[0].at, T0 + H);
});

test('takvim', { skip: cfg ? false : 'TEST_DB_* tanımlı değil' }, async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: T0 }, now = () => clock.t; db.ready = true;
  await db.q('DELETE FROM schedule'); await db.q('DELETE FROM mails');
  const auth = new Auth({ db, clientId: 'x', now }), mail = new Mail({ db, S, now }), members = new Members({ db, S, mail, now }), settings = new Settings({ db, S, now }), cups = new Cups({ db, S, rewards: {}, now });
  await settings.load(); await cups.load();
  const plan = new Schedule({ db, S, settings, cups, mail, now }), said = [], live = new Proxy({ announce: (x) => said.push(x), cupsChanged: () => cups.load(), status: () => 'offline' }, { get: (o, k) => o[k] || (() => {}) });
  const admin = new Admin({ db, S, members, settings, cups, mail, plan, live, now }), id = {};
  for (const n of ['owner', 'admin']) { id[n] = (await auth.login('t-' + n, n === 'owner')).userId; await members.setNick(id[n], 'Kişi ' + (n === 'owner' ? 1 : 2)); }
  const act = (who, action, params, target) => admin.act(id[who], { action, params, target, key: crypto.randomUUID() }), save = (who, kind, at, payload, o = {}) => act(who, 'planSave', { kind, startsAt: at, payload, ...o });
  await act('owner', 'role', { role: 'admin' }, id.admin);
  const go = async (ms) => { clock.t += ms; await plan.tick(); }, wait = async () => (await plan.list()).wait, logs = async (a) => (await db.q('SELECT COUNT(*) AS n FROM admin_log WHERE action = ?', [a]))[0].n;

  await t.test('zamanı gelince bir kez çalışır', async () => {
    await save('admin', 'event', T0 + H, { hours: 5 }); await plan.tick(); assert.equal(S.cfg.event.until, 0); assert.equal((await wait()).length, 1);
    await go(H); assert.equal(S.cfg.event.until, T0 + 6 * H); assert.equal((await wait()).length, 0); assert.equal((await plan.list()).old[0].result, 'done'); assert.equal(await logs('setting'), 1);
    await db.q("UPDATE schedule SET state = 'wait'"); plan.next = 0; await go(1000);
    assert.equal(await logs('setting'), 1, 'iş yazıldıktan sonra kapanan sunucu ikinci kez yapmaz'); assert.equal((await wait()).length, 0);
  });
  await t.test('kaçırılan ve geç başlayan', async () => {
    const a = clock.t; await save('admin', 'announce', a + H, { text: 'Kupa başlıyor' }); await save('admin', 'sale', a + H, { hours: 3, pct: 20, items: [] });
    await go(2 * H); assert.equal(said.length, 0); assert.equal((await plan.list()).old.find((x) => x.kind === 'announce').result, 'missed');
    assert.equal(S.cfg.sale.until, a + 4 * H, 'süresi geçmemiş iş açılınca başlar, bitişi değişmez');
    const id0 = S.ITEMS.find((i) => i.price && !S.showcase(S.dayKey(clock.t), S.cfg, clock.t).some((x) => x.id === i.id)).id; assert.equal(S.priceOf(id0, S.dayKey(clock.t), S.cfg, clock.t), Math.floor((S.cfg.prices[id0] * 80) / 100)); assert.equal(S.priceOf(id0, S.dayKey(clock.t), S.cfg, a + 4 * H), S.cfg.prices[id0]);
  });
  await t.test('haftalık iş ilerler, atlanan haftalar birikmez', async () => {
    const a = clock.t; await save('admin', 'announce', a + H, { text: 'Haftalık duyuru' }, { weekly: true });
    await go(H); assert.equal(said.length, 1); let [w] = await wait(); assert.equal(w.startsAt, a + H + 7 * DAY); assert.equal(w.result, 'done');
    await go(24 * DAY); [w] = await wait(); assert.equal(said.length, 1); assert.equal(w.result, 'missed'); assert.equal(w.startsAt, a + H + 28 * DAY);
    await act('admin', 'planCancel', { id: w.id }); assert.equal((await wait()).length, 0); await assert.rejects(act('admin', 'planCancel', { id: w.id }), { status: 404 });
  });
  await t.test('izin: işin kendi izni ister, izni düşenin işi çalışmaz', async () => {
    const a = clock.t; await assert.rejects(save('admin', 'gift', a + H, { title: 'Hediye', body: 'Merhaba', coins: 5, days: 7 }), { status: 403 });
    await save('owner', 'gift', a + H, { title: 'Hediye', body: 'Merhaba', coins: 5, days: 7 }); const [g] = await wait(); await assert.rejects(act('admin', 'planCancel', { id: g.id }), { status: 403 }); await assert.rejects(act('admin', 'planSave', { id: g.id, kind: 'announce', startsAt: a + H, payload: { text: 'Merhaba' } }), { status: 403 });
    await save('admin', 'news', a + H, { days: 2, text: 'Yeni haber' }); await act('owner', 'perms', { list: ['plan'], limit: 0 }, id.admin); await go(H);
    const { old } = await plan.list(); assert.equal(old.find((x) => x.kind === 'news').result, 'fail'); assert.match(old.find((x) => x.kind === 'news').info, /izni kalmadı/); assert.equal(S.cfg.news.text, '');
    assert.equal(old.find((x) => x.kind === 'gift').result, 'done'); assert.equal((await mail.inbox(id.admin))[0].coins, 5); await act('owner', 'role', { role: null }, id.admin); await act('owner', 'role', { role: 'admin' }, id.admin);
  });
  await t.test('turnuva bir gün önceden açılır; bakım kendiliğinden biter; değiştirme', async () => {
    const a = clock.t, z = { name: 'Cuma Kupası', minutes: 60, best: 3, prizes: { first: 10, second: 5, third: 1, join: 0 } };
    await save('admin', 'cup', a + 3 * DAY, z, { weekly: true }); await go(DAY); assert.equal(cups.open.length, 0); await go(DAY); assert.equal(cups.open[0].startsAt, a + 3 * DAY); assert.equal((await wait())[0].startsAt, a + 10 * DAY);
    await act('admin', 'planCancel', { id: (await wait())[0].id }); const b = clock.t; await save('admin', 'maintenance', b + H, { minutes: 30, text: 'Güncelleme' }); const [m] = await wait();
    await act('admin', 'planSave', { id: m.id, kind: 'maintenance', startsAt: b + 2 * H, payload: { minutes: 20, text: '' } }); await go(H); assert.equal(S.cfg.maintenance.on, false); await go(H); assert.equal(S.cfg.maintenance.on, true); await go(19 * 60000); assert.equal(S.cfg.maintenance.on, true); await go(61000); assert.equal(S.cfg.maintenance.on, false);
    await settings.load(); assert.equal(S.cfg.maintenance.on, false);
  });
  await t.test('bozuk veri, ayarlar', async () => {
    const a = clock.t + H; for (const [k, at, p, o] of [['yok', a, {}], ['constructor', a, {}], ['event', a - 2 * H, { hours: 1 }], ['event', a, { hours: 0 }], ['event', a, null], ['sale', a, { hours: 1, pct: 99, items: [] }], ['sale', a, { hours: 1, pct: 9, items: ['yok'] }], ['season', a, { id: 'yok', weeks: 4 }], ['season', a, { id: S.SEASONS[0].id, weeks: 4 }, { weekly: true }], ['announce', a, { text: ' ' }], ['gift', a, { title: '', body: 'Selam', days: 3 }], ['cup', a, { name: 'K', minutes: 60, best: 3 }], ['event', a, { hours: 200 }, { weekly: true }], ['event', a + 200 * DAY, { hours: 1 }]]) await assert.rejects(save('owner', k, at, p, o), { status: 400 }, k + JSON.stringify(p));
    const set = (name, value) => act('admin', 'setting', { name, value });
    await set('mapRate', { seker: 'high', kapi: 'normal' }); assert.deepEqual(S.cfg.mapRate, { seker: 'high' }); await assert.rejects(set('mapRate', { seker: 'çok' }), { status: 400 }); await assert.rejects(set('mapRate', { yok: 'low' }), { status: 400 });
    await set('twists', { on: true, off: ['ay'] }); await assert.rejects(set('twists', { on: true, off: ['x'] }), { status: 400 }); await assert.rejects(set('rules', { bots: 61, raceSec: 120 }), { status: 400 });
    const ids = S.ITEMS.filter((i) => i.price && !i.tintOf).slice(-3).map((i) => i.id); await set('pins', { items: ids, until: clock.t + DAY }); assert.deepEqual(S.showcase('2027-01-01', S.cfg, clock.t).slice(0, 3).map((x) => x.id), ids); assert.equal(S.showcase('2027-01-01', S.cfg, clock.t).length, 6);
    assert.notDeepEqual(S.showcase('2027-01-01', S.cfg, clock.t + 2 * DAY).slice(0, 3).map((x) => x.id), ids); clock.t += 2 * DAY; assert.deepEqual(settings.view().pins.items, []);
    const old = JSON.parse((await db.q("SELECT old_value FROM admin_log WHERE action = 'setting' AND new_value LIKE '%\"seker\"%' LIMIT 1"))[0].old_value); await set('mapRate', old.mapRate); assert.deepEqual(S.cfg.mapRate, {}, 'kayıttaki eski değer geri yazılır');
    await settings.load(); assert.deepEqual(S.cfg.twists, { on: true, off: ['ay'] });
  });
  await t.test('kuran silinince işi de silinir', async () => { await save('admin', 'announce', clock.t + H, { text: 'Merhaba' }); await members.remove(id.admin); assert.equal((await wait()).length, 0); });
});

test('harita sıklığı ve tur süresi', async () => {
  const S = await load(), of = (rate) => { let n = 0, s = 7; const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 4000; i++) if (S.MAPS[S.pickMap(S.MAPS, { kind: 'final', rate, random })].id === 'zirve') n++; return n / 4000; };
  const a = of({}), hi = of({ zirve: 'high' }), lo = of({ zirve: 'low' }); assert.ok(hi > a * 1.5 && lo < a * 0.6, [lo, a, hi].join(' '));
  assert.equal(S.pickTwist(S.MAPS[0], { mode: 'all', off: Object.keys(S.TWISTS), random: () => 0 }), null);
  const { Room } = require('../server/Room'), out = { room() {}, player() {}, kick() {} }; S.cfg = { ...S.defaultConfig(), rules: { bots: 0, raceSec: 90 } };
  const room = new Room({ code: 'AAAAA', S, out }); for (const n of ['a', 'b']) room.add({ name: n, color: 1 }); room.start(room.hostId); assert.equal(room.endsAt - room.startAt, 90000);
});
