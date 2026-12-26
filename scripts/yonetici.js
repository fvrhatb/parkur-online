'use strict';
// Bir üyeyi ana yönetici yapar: npm run yonetici -- "TakmaAd#1234"
const { loadEnv } = require('../server/env');
const { Db, configFromEnv } = require('../server/db');
loadEnv();
const cfg = configFromEnv(), m = /^(.+)#(\d{4})$/.exec(process.argv[2] || '');
if (!cfg || !m) { console.error(cfg ? 'Kullanım: npm run yonetici -- "TakmaAd#1234"' : '.env içinde veritabanı tanımlı değil.'); process.exit(1); }
const db = new Db(cfg);
db.tx(async (q) => {
  const [u] = await q('SELECT id FROM users WHERE nick = ? AND tag = ?', [m[1], m[2]]);
  if (!u) throw new Error('Böyle bir üye yok.');
  await q("UPDATE users SET role = NULL, perms = NULL, coin_limit = NULL WHERE role = 'owner' AND id <> ?", [u.id]);
  await q("UPDATE users SET role = 'owner' WHERE id = ?", [u.id]);
}).then(() => console.log('Tamam. Oyunda sayfayı yenile, profilinde Yönetim paneli düğmesi çıkar.'))
  .catch((e) => { console.error('Hata:', e.code || e.message); process.exitCode = 1; }).finally(() => db.close());
