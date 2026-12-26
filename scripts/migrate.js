'use strict';
// Tabloları kurar/günceller. Sunucu açılışta bunu kendisi de yapar.
const { loadEnv } = require('../server/env');
const { Db, configFromEnv } = require('../server/db');
loadEnv();
const cfg = configFromEnv();
if (!cfg) { console.error('.env içinde DB_NAME ve DB_USER tanımlı değil.'); process.exit(1); }
const db = new Db(cfg);
db.migrate()
  .then((a) => console.log(a.length ? 'Uygulandı: ' + a.join(', ') : 'Veritabanı zaten güncel.'))
  .catch((e) => { console.error('Hata:', e.code || e.message); process.exitCode = 1; })
  .finally(() => db.close());
