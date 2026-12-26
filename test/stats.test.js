const test = require('node:test');
const assert = require('node:assert/strict');
const { cfg, load, openDb } = require('./helper');
const { Stats } = require('../server/stats');

test('istatistik: yeni, dönen, harita ve süre sayıları', { skip: !cfg }, async (t) => {
  const db = await openDb(t), S = await load();
  db.ready = true;
  let now = Date.parse('2026-03-01T10:00:00Z');
  const st = new Stats({ db, S, now: () => now }), D = 86400e3;
  const a = st.player({ phone: true }), b = st.player({});
  assert.equal(a, '2026-03-01');
  assert.equal(st.player({ first: a, last: a }), a, 'aynı gün ikinci kez sayılmaz');
  st.race({ mapId: 'seker', rows: [{ bot: false, time: 30000, qualified: true }, { bot: false, time: null, qualified: false }, { bot: true, time: 1, qualified: true }] });
  st.quit({ map: { id: 'seker' } });
  st.race({ lesson: true, rows: [{ bot: false, time: 100 }] });
  st.spent(120000);
  st.told('uydurma'); st.told('firstShow');
  now += D; st.player({ first: a, last: a });
  st.player({ first: '2030-01-01', last: null });       // gelecekteki tarih: yeni sayılır
  st.player({ first: "x' OR 1", last: 5 });
  now += 6 * D; st.player({ first: b, last: '2026-03-02' });
  now += 2 * D;
  const v = await st.view();
  assert.equal(v.total.play, 6); assert.equal(v.total.new, 4); assert.equal(v.total.phone, 1); assert.equal(v.total.sec, 120);
  assert.equal(v.total.lessonEnd, 1); assert.equal(v.total.firstShow, 1); assert.equal(v.total.uydurma, undefined);
  assert.deepEqual(v.d1, { n: 1, of: 4 }); assert.deepEqual(v.d7, { n: 1, of: 4 });
  assert.deepEqual(v.maps.seker, { play: 2, pass: 1, quit: 1 });
  // Yazma hatasında sayı kaybolmaz, sonrakinde eklenir
  const q = db.q; st.add('play', 2); db.q = async () => { throw new Error('kopuk'); };
  await assert.rejects(st.save()); db.q = q; st.add('play');
  assert.equal((await st.view()).total.play, 9);
});

test('istatistik: saatlik kalabalık Türkiye saatine yazılır', async () => {
  const S = await load(), st = new Stats({ db: {}, S, now: () => Date.parse('2026-03-01T21:30:00Z') });
  st.tick(() => 7);
  assert.deepEqual([...st.buf], [['2026-03-02 h00', 7], ['2026-03-02 s00', 1]]);
});

test('istatistik: önceki dönem, modlar, coin hareketi ve satışlar', { skip: !cfg }, async (t) => {
  const db = await openDb(t), S = await load(), D = 86400e3;
  db.ready = true;
  let now = Date.parse('2026-05-20T10:00:00Z');
  const st = new Stats({ db, S, now: () => now }), end = now, turn = { mapId: 'seker', rows: [{ bot: false, time: 30000, qualified: true }, { bot: true, time: 31000, qualified: true }] };
  now = end - 8 * D; st.player({}); st.race(turn, { open: true }); now = end - 7 * D; st.player({}); st.player({});
  now = end; st.player({}); st.race(turn, { comp: { kind: 'ranked' } }); st.race(turn, { quick: true, open: true }); st.race({ ...turn, practice: true }, {}); st.race(turn, {}); st.add('bye:yer'); st.add('bye:yer');
  const { insertId: u } = await db.q("INSERT INTO users (google_sub, nick, created_at, seen_at) VALUES ('g-stat', 'Sayaç', NOW(), NOW())");
  for (const [d, src, ref, at] of [[50, 'race', 'a', end], [-30, 'shop', 'hat_cap:1', end], [-20, 'shop', 'hat_cap:2', end], [40, 'race', 'b', end - 8 * D]]) await db.q('INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [u, d, src, ref, new Date(at)]);
  const v = await st.full(7);
  assert.equal(v.days.length, 7); assert.equal(v.total.play, 1); assert.equal(v.prev.total.play, 3, 'önceki 7 gün');
  assert.deepEqual(v.modes, { ranked: 1, quick: 1, alone: 1, private: 1 }); assert.deepEqual(v.prev.modes, { open: 1 });
  assert.deepEqual(v.coins, { race: { in: 50, out: 0 }, shop: { in: 0, out: 50 } }); assert.deepEqual(v.coinsOld, { race: { in: 40, out: 0 } });
  assert.deepEqual(v.bye, { yer: 2 });
  assert.deepEqual(v.sales, [{ id: 'hat_cap', n: 2, coins: 50 }]);
  assert.equal((await st.full(999)).span, 30);
  // Hatalar kalıcıdır; tekrar olursa yeniden açılır, 14 gün sonra silinir
  const { ErrorLog } = require('../server/errors'), log = new ErrorLog(() => now); log.db = db;
  log.add('sunucu', 'patladı', 'a.js:1'); log.add('sunucu', 'patladı', 'a.js:1');
  let [e] = await log.list(); assert.equal(e.n, 2); assert.equal(e.done, false);
  const again = new ErrorLog(() => now); again.db = db; assert.equal((await again.list()).length, 1, 'yeniden başlayınca durur');
  await db.q('UPDATE errors SET done_at = NOW()'); assert.equal((await again.list())[0].done, true);
  again.add('sunucu', 'patladı', 'a.js:1'); [e] = await again.list(); assert.equal(e.n, 3); assert.equal(e.done, false);
  now += 15 * D; assert.equal((await again.list()).length, 0);
  const q = db.q; db.q = async () => { throw new Error('kopuk'); }; again.add('sunucu', 'yeni', ''); assert.equal((await again.list())[0].text, 'yeni'); db.q = q;
  assert.equal((await again.list()).length, 1, 'kopukluktaki hata sonra yazılır');
});
