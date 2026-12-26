// Windows uygulaması: giriş kodu, taşınan ayarlar, hediye, sorun bildirimi, sürüm kodu.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { load, openDb } = require('./helper');
const { Auth } = require('../server/auth');
const { Members } = require('../server/members');
const { Settings } = require('../server/settings');
const { Feedback } = require('../server/reports');
const { Release, buildCode, appOf } = require('../server/release');
const { Stats } = require('../server/stats');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

test('giriş kodu tek kullanımlıktır ve gizli anahtara bağlıdır', () => {
  const clock = { t: 1e12 }, { codes } = new Auth({ db: null, clientId: 'x', now: () => clock.t }), secret = 'gizli-anahtar', key = sha(secret);
  const use = (c, s = secret) => codes.use(c, s), bad = (fn) => assert.throws(fn, (e) => e.status === 401);
  const a = codes.make(7, key, { first: '2026-12-01', last: '<script>' });
  assert.match(a, /^[A-Z2-9]{8}$/);
  bad(() => use(a, 'baska')); bad(() => use(a, null)); bad(() => use('YANLIS22')); bad(() => use(undefined));
  assert.deepEqual([use(`${a.slice(0, 4)}-${a.slice(4).toLowerCase()}`)].map((x) => [x.userId, x.days]), [[7, { first: '2026-12-01', last: null }]]);
  bad(() => use(a));
  const b = codes.make(7, key), c = codes.make(7, key);
  bad(() => use(b));                         // yeni kod eskisini düşürür
  clock.t += 3 * 60000; bad(() => use(c));   // süresi doldu
  for (const k of ['', 'abc', null, key.toUpperCase()]) assert.throws(() => codes.make(7, k));
});

test('sürüm kodu ve uygulama kimliği', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parkur-'));
  for (const d of ['public', 'shared', 'indir']) fs.mkdirSync(path.join(dir, d));
  fs.writeFileSync(path.join(dir, 'public', 'a.js'), '1'); fs.writeFileSync(path.join(dir, 'shared', 'b.js'), '1');
  const one = buildCode(dir); assert.match(one, /^[0-9a-f]{12}$/); assert.equal(buildCode(dir), one);
  fs.writeFileSync(path.join(dir, 'shared', 'b.js'), '2'); assert.notEqual(buildCode(dir), one);
  assert.equal(appOf('Mozilla/5.0 Chrome/150 ParkurOnline/1.2.3 Safari'), '1.2.3');
  for (const x of [undefined, '', 'Chrome/150', 'ParkurOnline/1.2', 'ParkurOnline/1.2.3333']) assert.equal(appOf(x), null);
  const clock = { t: 0 }, r = new Release(path.join(dir, 'indir'), () => clock.t), f = path.join(dir, 'indir', 'surum.json');
  assert.equal(r.view(), null);
  fs.writeFileSync(f, JSON.stringify({ version: '1.0.1', file: 'Kur-1.0.1.exe', size: 5, sha256: 'aa', store: 'https://kotu.example/' }));
  assert.equal(r.view(), null, '30 saniye boyunca eskisi'); clock.t = 31000; assert.equal(r.view(), null, 'exe yoksa yayında değildir');
  fs.writeFileSync(path.join(dir, 'indir', 'Kur-1.0.1.exe'), 'x'); clock.t = 62000;
  assert.deepEqual(r.view(), { version: '1.0.1', file: 'Kur-1.0.1.exe', size: 5, sha256: 'aa', store: null });
  // Özel kurulum ekranı varsa oyuncuya o verilir
  fs.writeFileSync(path.join(dir, 'indir', 'Ozel.exe'), 'x'); fs.writeFileSync(f, JSON.stringify({ version: '1.0.1', file: 'Kur-1.0.1.exe', size: 5, sha256: 'aa', setup: { file: 'Ozel.exe', size: 9, sha256: 'bb' } })); clock.t = 93000;
  assert.deepEqual(r.view(), { version: '1.0.1', file: 'Ozel.exe', size: 9, sha256: 'bb', store: null });
  fs.writeFileSync(f, JSON.stringify({ version: '1.0.1', file: '../app.exe' })); clock.t = 124000; assert.equal(r.view(), null);
  fs.rmSync(dir, { recursive: true });
});

test('ayarlar, hediye ve sorun bildirimi', async (t) => {
  const S = await load(), db = await openDb(t), clock = { t: Date.parse('2026-12-25T10:00:00Z') }, now = () => clock.t;
  const settings = new Settings({ db, S, now }), members = new Members({ db, S, now }), auth = new Auth({ db, clientId: 'x', now }), fb = new Feedback({ db, now });
  const { userId: id } = await auth.login('g1'), token = await auth.issue(id);
  assert.equal((await auth.session('parkur_s=' + token)).userId, id);

  await t.test('ayarlar hesapta taşınır, bozuklar atılır', async () => {
    assert.equal((await members.me(id)).prefs, null);
    await members.setPrefs(id, { sfx: 0.5, sens: 99, muted: true, quality: 'ultra', keys: { jump: 'KeyZ', yok: 'KeyA', dive: '<b>' }, wheel: Array(20).fill('emo_a') });
    assert.deepEqual((await members.me(id)).prefs, { sfx: 0.5, wheel: Array(8).fill('emo_a'), keys: { jump: 'KeyZ' } });
    await members.setPrefs(id, { music: 0 }); assert.deepEqual((await members.me(id)).prefs, { music: 0 });
    for (const x of [null, 'a', [1]]) await assert.rejects(members.setPrefs(id, x));
  });
  await t.test('hediye bir kez verilir', async () => {
    await members.appGift(id); await members.appGift(id);
    assert.equal((await db.q("SELECT * FROM inventory WHERE user_id = ? AND item_id = 'hat_dj'", [id])).length, 1);
    await assert.rejects(members.buy(id, 'hat_dj', 0), 'satın alınamaz');
  });
  await t.test('sorun bildirimi', async () => {
    await fb.add({ userId: id, text: ' Kapı\nda   takıldım\u0000 ', info: 'x'.repeat(900) }); await fb.add({ userId: null, text: 'Ses gelmiyor', info: { a: 1 } });
    for (const x of ['', 'abc', null, { a: 1 }]) await assert.rejects(fb.add({ userId: id, text: x }));
    let L = await fb.list(); assert.equal(L.length, 2); assert.equal(L[1].text, 'Kapı\nda takıldım'); assert.equal(L[1].info.length, 400); assert.equal(L[0].info, '');
    clock.t += 61 * 86400e3; await fb.add({ userId: id, text: 'Yeni sorun' }); L = await db.q('SELECT text FROM feedback'); assert.deepEqual(L.map((x) => x.text), ['Yeni sorun'], '60 gün sonra silinir');
  });
  await t.test('panel ayarları', async () => {
    const set = async (k, v) => { const r = await db.tx((q) => settings.write(q, k, v, id)); settings.apply(k, r.after); };
    await set('app', { min: '1.2.0' }); assert.deepEqual(settings.view().app, { min: '1.2.0' });
    for (const min of ['1.2', 'a.b.c', '', null]) await assert.rejects(set('app', { min }));
    assert.equal(settings.view().whatsnew, null);
    await set('whatsnew', { title: 'Kış', text: 'Bir\n\n  İki ' }); assert.deepEqual(settings.view().whatsnew, { id: clock.t, title: 'Kış', text: 'Bir\nİki' });
    await assert.rejects(set('whatsnew', { title: 'Boş', text: ' ' }));
    const again = new Settings({ db, S, now: () => clock.t + 5 }); await again.load(); assert.equal(again.view().whatsnew.id, clock.t, 'yeniden başlayınca kimlik değişmez');
    await set('whatsnew', { title: '', text: '' }); assert.equal(settings.view().whatsnew, null);
  });
  await t.test('uygulamadan oynayanlar sayılır', async () => {
    db.ready = true; const st = new Stats({ db, S, now }); st.player({ app: '1.0.0' }); st.player({ app: '1.0.1' }); st.player({}); await st.save();
    const v = await st.view(7); assert.equal(v.total.app, 2); assert.deepEqual(v.apps, { '1.0.0': 1, '1.0.1': 1 });
  });
  await t.test('hesap silinince hepsi gider', async () => {
    await members.remove(id);
    for (const tb of ['user_prefs', 'inventory', 'sessions', 'feedback']) assert.equal((await db.q('SELECT * FROM ' + tb)).length, 0, tb);
  });
});
