const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { fork } = require('node:child_process');
const { io } = require('socket.io-client');
const { Guard, clientIp } = require('../server/guard');
const { ErrorLog, browserOf } = require('../server/errors');
const { Rewards } = require('../server/rewards');

test('ziyaretçinin gerçek IP adresi bulunur, sahtesi sayılmaz', () => {
  const ip = (remoteAddress, xff) => clientIp({ headers: xff ? { 'x-forwarded-for': xff } : {}, socket: { remoteAddress } });
  assert.equal(ip('85.1.2.3'), '85.1.2.3');
  assert.equal(ip('85.1.2.3', '1.1.1.1'), '85.1.2.3', 'doğrudan bağlanan başlık uyduramaz');
  assert.equal(ip('127.0.0.1', '1.1.1.1, 85.1.2.3'), '85.1.2.3', 'aradaki sunucunun eklediği sonuncu geçerli');
  assert.equal(ip('::ffff:127.0.0.1', '85.1.2.3, 10.0.0.4'), '85.1.2.3');
  assert.equal(ip(undefined, '85.1.2.3'), '85.1.2.3', 'yerel soket (Passenger)');
  assert.equal(ip('::1'), ''); assert.equal(ip('127.0.0.1', 'saçma'), ''); assert.equal(ip('192.168.1.5'), '');
});
test('hız sınırı oyuncu ve IP başına, pencere bitince açılır', () => {
  const clock = { t: 0 }, g = new Guard({ now: () => clock.t, rules: { create: [2, 3, 1000] }, maxPerIp: 2 });
  assert.deepEqual([1, 2, 3].map(() => g.allow('create', 'a', '9.9.9.9')), [true, true, false]);
  assert.equal(g.allow('create', 'b', '9.9.9.9'), true); assert.equal(g.allow('create', 'c', '9.9.9.9'), false, 'IP sınırı');
  assert.equal(g.allow('create', 'c', '8.8.8.8'), true); assert.equal(g.allow('create', 'd', ''), true, 'IP bilinmiyorsa yalnızca kişi sınırı');
  clock.t = 1000; assert.equal(g.allow('create', 'a', '9.9.9.9'), true);
  assert.deepEqual([1, 2, 3].map(() => g.connect('5.5.5.5')), [true, true, false]);
  g.disconnect('5.5.5.5'); assert.equal(g.connect('5.5.5.5'), true); assert.ok(g.connect('') && g.connect('') && g.connect(''));
});
test('hata kaydı tekrarları sayar, kişisel bilgiyi atar, 50 ile sınırlı', async () => {
  const log = new ErrorLog(() => 5);
  log.add('tarayıcı', 'x is not a function ali@ornek.com', 'http://site.com/js/a.js?oda=ABCDE:12', 'Chrome 140'); log.add('tarayıcı', 'x is not a function ali@ornek.com', 'http://site.com/js/a.js?oda=ABCDE:12');
  assert.deepEqual((await log.list()).map(({ id, ...e }) => e), [{ side: 'tarayıcı', text: 'x is not a function (e-posta)', where: '/js/a.js:12', browser: 'Chrome 140', n: 2, at: 5 }]);
  for (let i = 0; i < 80; i++) log.add('sunucu', 'h' + i);
  const list = await log.list(); assert.equal(list.length, 50); assert.equal(list[0].text, 'h79');
  assert.equal(browserOf('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'), 'Chrome 140, Android');
  assert.equal(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18, iOS');
  assert.equal(browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/141.0.0.0'), 'Edge 141, Windows');
});
test('kapanışta bekleyen ödül yazılır, uzun beklemeler kısalır', async () => {
  let tries = 0;
  const S = { MAPS: [{ id: 'a' }], defaultConfig: () => ({ event: { until: 0 }, race: { cap: 1 } }), minRaceTime: () => 0, isEligible: () => true, roundCoins: () => 1 };
  const r = new Rewards({ db: {}, S, delays: [60000, 60000] });
  r.settleOne = async () => { if (++tries < 3) throw Object.assign(new Error('koptu'), { code: 'X' }); return { ok: 1 }; };
  const got = [];
  r.settle({ raceId: 'r', mapId: 'a', endedAt: 1, rows: [{ userId: 1, time: null }] }, (row, x) => got.push(x));
  await new Promise((f) => setTimeout(f, 20));
  assert.equal(await r.flush(3000), 0); assert.deepEqual([tries, got.length], [3, 1]);
});

test('sunucu: sınırlar, isim, paylaşım kartı, hata bildirimi ve düzgün kapanış', { timeout: 40000 }, async (t) => {
  const port = 3190 + Math.floor(Math.random() * 200), url = `http://127.0.0.1:${port}`;
  // DB_NAME boş: gerçek veritabanına asla bağlanmaz
  const child = fork(path.join(__dirname, '..', 'app.js'), [], { env: { ...process.env, PORT: port, DB_NAME: '', DB_USER: '', BOTS: '0', PUBLIC_ORIGIN: '' }, silent: true });
  t.after(() => child.kill());
  await new Promise((ok, no) => { child.stdout.on('data', (d) => /hazır: http/.test(d) && ok()); child.once('exit', () => no(new Error('açılmadı'))); });
  const s = io(url, { transports: ['websocket'], reconnection: false }), ask = (ev, d = {}) => s.emitWithAck(ev, d);
  t.after(() => s.disconnect());
  await new Promise((r) => s.once('connect', r));

  const a = await ask('create', { name: 'siktir', color: 1 }); assert.equal(a.renamed, true); assert.equal(a.room.players[0].name, 'Oyuncu');
  assert.equal((await ask('create', { name: 'Ali', color: 1 })).renamed, false); assert.equal((await ask('create', { name: '', color: 1 })).renamed, false);
  for (let i = 0; i < 3; i++) assert.ok((await ask('create', {})).id);
  assert.match((await ask('create', {})).error, /hızlı/);
  for (let i = 0; i < 10; i++) assert.match((await ask('join', { code: 'ZZZZZ' })).error, /açık bir oda yok/);
  assert.match((await ask('join', { code: 'ZZZZZ' })).error, /yanlış kod/);
  assert.match((await ask('report', { pid: 99, reason: 'cheat' })).error, /odada değil/);

  const html = await (await fetch(url + '/?oda=ABCDE')).text(); assert.ok(html.includes(`content="${url}/kapak.jpg"`) && !html.includes('%ADRES%'));
  for (const f of ['kapak.jpg', 'simge-192.png', 'simge-512.png', 'manifest.webmanifest']) assert.equal((await fetch(`${url}/${f}`)).status, 200, f);
  const post = (body) => fetch(url + '/api/error', { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body });
  assert.equal((await post(JSON.stringify({ text: 'deneme' }))).status, 200); assert.equal((await post('{"text":5}')).status, 200); assert.equal((await post('{bozuk')).status, 400);

  // Taşkın bağlantıyı keser, sunucu ayakta kalır
  const f = io(url, { transports: ['websocket'], reconnection: false, forceNew: true }); await new Promise((r) => f.once('connect', r));
  const cut = new Promise((r) => f.once('disconnect', r)); const storm = setInterval(() => { for (let i = 0; i < 3000; i++) f.emit('m', [0, 0, 0, 0, 0]); }, 30); await cut; clearInterval(storm);
  assert.equal((await (await fetch(url + '/health')).json()).ok, true);

  const said = new Promise((r) => s.once('announce', r)), gone = new Promise((r) => child.once('exit', r));
  child.send('shutdown');
  assert.match((await said).text, /yenileniyor/); assert.equal(await gone, 0);
});
