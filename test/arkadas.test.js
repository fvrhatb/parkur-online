// Masaüstü arkadaşı: davranışı, kare düzeninin denetimi ve "arkadaşın oyuna girdi" haberi.
const test = require('node:test');
const assert = require('node:assert');
const { Brain } = require('../masaustu/beyin');
const { Presence, Hello, Friends } = require('../server/social');
const { load, openDb } = require('./helper');

const A = { left: 0, right: 1920, top: 0, floor: 1040 };
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

test('kendi başına gezer, uyur ve ekrandan taşmaz', () => {
  const b = new Brain({ area: () => A, rnd: seeded(7) }), seen = new Set();
  for (let i = 0; i < 36000; i++) { b.step(0.1, { x: 0, y: 0 }); seen.add(b.act); assert.ok(b.x > 30 && b.x < 1890 && b.y === 1040); }
  for (const k of ['idle', 'walk', 'sit', 'yawn', 'sleep']) assert.ok(seen.has(k), k);
  const calm = new Brain({ area: () => A, rnd: seeded(7), calm: true });
  for (let i = 0; i < 9000; i++) { calm.step(0.1, { x: 0, y: 0 }); assert.notEqual(calm.act, 'walk'); }
});

test('tıklama ile fırlatma ayrılır, fırlayan yere iner', () => {
  const b = new Brain({ area: () => A, rnd: seeded(3) });
  b.grab({ x: b.x, y: 1000 }); b.step(0.016, { x: b.x0 + 2, y: 1001 });
  assert.equal(b.drop({ x: b.x0 + 2, y: 1001 }), true); assert.equal(b.act, 'wave'); assert.equal(b.y, 1040);
  b.grab({ x: b.x, y: 1000 }); for (let i = 0; i < 6; i++) b.step(0.016, { x: b.x0 - i * 40, y: 1000 - i * 60 });
  assert.equal(b.drop({ x: b.x0 - 200, y: 700 }), false); assert.ok(b.vx < 0 && b.vy < 0 && b.air);
  let n = 0; while (b.air && n++ < 2000) b.step(0.016, { x: 0, y: 0 });
  assert.equal(b.y, 1040); assert.ok(b.x >= 40 && b.x <= 1880); assert.equal(b.act, 'hit');
});

test('görev çubuğu taşınınca yeni yere iner ya da çıkar', () => {
  const a = { ...A }, b = new Brain({ area: () => a, rnd: seeded(3) });
  a.floor = 990; b.step(0.1, { x: 0, y: 0 }); assert.equal(b.y, 990);
  a.floor = 1080; for (let i = 0; i < 100 && b.y !== 1080; i++) b.step(0.03, { x: 0, y: 0 });
  assert.equal(b.y, 1080);
});

test('giriş haberi: seyrek, yalnızca çevrimiçi arkadaşa, istemeyenden gitmez', async () => {
  const clock = { t: 1e12 }, got = [], p = new Presence(), hide = new Set();
  for (const id of [2, 3]) p.add(id, { data: {}, emit: (ev, d) => got.push([id, ev, d.nick]) });
  const h = new Hello({ presence: p, friends: async () => [2, 4], hidden: async (id) => hide.has(id), now: () => clock.t });
  assert.equal(await h.came(1, 'Ada'), 1); assert.deepEqual(got, [[2, 'friendOn', 'Ada']]);
  clock.t += 5 * 60e3; assert.equal(await h.came(1, 'Ada'), 0, '10 dakika dolmadı');
  clock.t += 6 * 60e3; h.left(1); clock.t += 5000; assert.equal(await h.came(1, 'Ada'), 0, 'sayfa yenileme');
  clock.t += 61e3; assert.equal(await h.came(1, 'Ada'), 1);
  hide.add(1); clock.t += 11 * 60e3; assert.equal(await h.came(1, 'Ada'), 0);
});

test('haber verilecek arkadaşlar ve istemeyenler veritabanından', async (t) => {
  const S = await load(), db = await openDb(t), { Auth } = require('../server/auth'), { Members } = require('../server/members');
  const auth = new Auth({ db, clientId: 'x' }), m = new Members({ db, S }), f = new Friends({ db, S, presence: new Presence() });
  const [a, b, c] = await Promise.all(['f1', 'f2', 'f3'].map(async (x) => (await auth.login(x)).userId));
  await f.request(a, b); await f.request(b, a); await f.request(a, c);
  assert.deepEqual((await f.ids(a)).map(Number), [Number(b)]);
  assert.equal(await f.shy(a), false);
  await m.setPrefs(a, { hello: false }); assert.equal(await f.shy(a), true);
});
