'use strict';
// Bilgisayardaki MySQL ya da MariaDB (XAMPP dahil) üzerinde veritabanını ve .env dosyasını hazırlar.
// Kök şifresi varsa MYSQL_ROOT_PASSWORD ortam değişkeninden okunur, hiçbir yere yazılmaz.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const mysql = require('mysql2/promise');
const { Db } = require('../server/db');

const FILE = path.join(__dirname, '..', '.env'), NAME = 'parkur_online', USER = 'parkur';
const host = process.env.DB_HOST || '127.0.0.1', port = Number(process.env.DB_PORT) || 3306;
const stop = (t) => { console.error(t); process.exit(1); };

(async () => {
  if (fs.existsSync(FILE)) stop('.env zaten var, dokunmadım. Yeniden kurmak istiyorsan önce onu başka bir yere taşı.');
  const root = await mysql.createConnection({ host, port, user: process.env.MYSQL_ROOT_USER || 'root', password: process.env.MYSQL_ROOT_PASSWORD || '' })
    .catch((e) => stop(e.code === 'ECONNREFUSED' ? `${host}:${port} adresinde MySQL çalışmıyor. XAMPP kullanıyorsan MySQL'i başlat.`
      : `MySQL'e bağlanamadım (${e.code}). Kök şifresi varsa MYSQL_ROOT_PASSWORD olarak ver.`));
  const [[old]] = await root.query('SELECT COUNT(*) AS n FROM mysql.user WHERE User = ?', [USER]);
  if (old.n) stop(`Bu MySQL'de "${USER}" adlı bir kullanıcı zaten var, dokunmadım. .env dosyasını .env.example'dan kendin doldur.`);
  const password = crypto.randomBytes(18).toString('base64url');
  await root.query(`CREATE DATABASE IF NOT EXISTS ${NAME} CHARACTER SET utf8mb4`);
  for (const h of ['localhost', '127.0.0.1']) {
    await root.query(`CREATE USER '${USER}'@'${h}' IDENTIFIED BY ${mysql.escape(password)}`);
    await root.query(`GRANT ALL PRIVILEGES ON ${NAME}.* TO '${USER}'@'${h}'`);
  }
  await root.end();
  const values = { DB_HOST: host, DB_PORT: port, DB_NAME: NAME, DB_USER: USER, DB_PASSWORD: password, YEREL_GIRIS: 1 };
  fs.writeFileSync(FILE, fs.readFileSync(FILE + '.example', 'utf8').replace(/^([A-Z_]+)=.*$/gm, (l, k) => (k in values ? `${k}=${values[k]}` : l)), { mode: 0o600 });
  const db = new Db({ host, port, database: NAME, user: USER, password });
  try { await db.migrate(); } finally { await db.close(); }
  console.log('Veritabanı ve .env hazır. Şimdi "npm start" yaz, http://localhost:3000 adresini aç.\nİlk giren hesap ana yönetici olur; başkalarıyla paylaşmadan önce kendin gir.');
})().catch((e) => stop('Kurulum tamamlanamadı: ' + (e.code || e.message)));
