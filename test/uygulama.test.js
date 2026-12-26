'use strict';
// Windows uygulamasının Electron gerektirmeyen parçaları: ayar dosyası, Discord kanalı, güncelleme imzası.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { Store } = require('../masaustu/depo');
const { Discord } = require('../masaustu/discord');
const { genuine, signed, digest } = require('../masaustu/guncelle');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'parkur-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await wait(20); } return false; };

test('ayar dosyası: bozuk ve uydurma değerler alınmaz, kayıt geri okunur', () => {
  const dir = tmp(), f = path.join(dir, 'uygulama.json');
  fs.writeFileSync(f, '{bozuk'); assert.equal(new Store(dir).data.mode, 'window');
  fs.writeFileSync(f, JSON.stringify({ mode: 'uzay', fps: 999, tray: 'evet', meter: true, bounds: { x: 'a' }, clipFiles: [1, 'C:/a.mp4'], __proto__: { x: 1 } }));
  const s = new Store(dir);
  assert.deepEqual([s.data.mode, s.data.fps, s.data.tray, s.data.meter, s.data.bounds, s.data.clipFiles], ['window', 0, false, true, null, ['C:/a.mp4']]);
  assert.equal(s.allowed('clipFiles', []), false); assert.equal(s.allowed('constructor', 1), false); assert.equal(s.allowed('fps', 60), true);
  s.save({ fps: 60 }); assert.equal(new Store(dir).data.fps, 60);
  fs.rmSync(dir, { recursive: true });
});

test('güncelleme imzası: yalnızca benim imzaladığım, bu sürüme ait, bozulmamış dosya', async () => {
  const dir = tmp(), file = path.join(dir, 'a.exe'); fs.writeFileSync(file, crypto.randomBytes(5000));
  const k = crypto.generateKeyPairSync('ed25519'), pub = k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const make = async (over = {}, key = k.privateKey) => { const m = { version: '1.0.1', file: 'a.exe', size: 5000, sha256: await digest(file), ...over }; return { ...m, sig: crypto.sign(null, signed(m), key).toString('base64') }; };
  const good = await make();
  assert.equal(await genuine(pub, good, '1.0.1', file), true);
  assert.equal(await genuine(pub, good, '1.0.2', file), false, 'başka sürüm');
  assert.equal(await genuine(pub, { ...good, version: '1.0.2' }, '1.0.2', file), false, 'sürümü değiştirilmiş bilgi');
  assert.equal(await genuine(pub, await make({}, crypto.generateKeyPairSync('ed25519').privateKey), '1.0.1', file), false, 'başkasının imzası');
  assert.equal(await genuine(pub, { ...good, sig: undefined }, '1.0.1', file), false, 'imzasız');
  assert.equal(await genuine('', good, '1.0.1', file), false, 'anahtarsız uygulama kurmaz');
  assert.equal(await genuine(pub, null, '1.0.1', file), false);
  const b = fs.readFileSync(file); b[100] ^= 1; fs.writeFileSync(file, b);
  assert.equal(await genuine(pub, good, '1.0.1', file), false, 'bozulmuş dosya');
  fs.rmSync(dir, { recursive: true });
});

test('Discord: el sıkışır, durumu yollar, kapanınca siler ve yeniden bağlanır', async () => {
  const base = process.platform === 'win32' ? `\\\\?\\pipe\\parkur-deneme-${process.pid}-` : path.join(os.tmpdir(), `parkur-${process.pid}-`);
  const got = [], socks = new Set();
  const frame = (op, d) => { const b = Buffer.from(JSON.stringify(d)), h = Buffer.alloc(8); h.writeUInt32LE(op, 0); h.writeUInt32LE(b.length, 4); return Buffer.concat([h, b]); };
  const serve = () => new Promise((r) => { const s = net.createServer((c) => {
    socks.add(c); let buf = Buffer.alloc(0); c.on('error', () => {});
    c.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 8 && buf.length >= 8 + buf.readUInt32LE(4)) { const n = buf.readUInt32LE(4), op = buf.readUInt32LE(0), m = JSON.parse(buf.subarray(8, 8 + n)); buf = buf.subarray(8 + n); got.push([op, m]);
      if (op === 0) { const f = frame(1, { cmd: 'DISPATCH', evt: 'READY', data: {} }); c.write(f.subarray(0, 5)); setTimeout(() => c.write(f.subarray(5)), 30); } } });
  }); s.listen(base + 2, () => r(s)); });
  let srv = await serve();
  const d = new Discord('123', { base, retry: 150 });
  d.set({ details: 'Dönen Tepeler', state: '8 kişi', start: 1000 });
  d.enable(true);
  assert.ok(await until(() => got.length >= 2), 'durum geldi');
  assert.deepEqual(got[0], [0, { v: 1, client_id: '123' }]);
  assert.equal(got[1][1].cmd, 'SET_ACTIVITY'); assert.equal(got[1][1].args.activity.details, 'Dönen Tepeler'); assert.equal(got[1][1].args.activity.assets.large_image, 'logo');
  for (let i = 0; i < 10; i++) d.set({ details: 'Harita ' + i, state: 'x' });
  await wait(200); assert.equal(got.length, 2, 'art arda değişiklikler bekletilir');
  // Discord kapanıp açılır
  for (const c of socks) c.destroy(); await new Promise((r) => srv.close(r));
  await wait(100); got.length = 0; srv = await serve();
  assert.ok(await until(() => got.length >= 2), 'yeniden bağlandı'); assert.equal(got[1][1].args.activity.details, 'Harita 9');
  d.enable(false);
  assert.ok(await until(() => got.at(-1)[1].args?.activity === null), 'kapatınca durum silinir');
  for (const c of socks) c.destroy(); srv.close();
});
