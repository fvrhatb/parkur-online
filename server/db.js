'use strict';
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

/** Kullanıcıya gösterilebilir hata. */
class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

class Db {
  constructor(cfg) {
    this.pool = mysql.createPool({
      ...cfg, charset: 'utf8mb4', timezone: 'Z', connectionLimit: 5, maxIdle: 2, idleTimeout: 60000,
      connectTimeout: 8000, enableKeepAlive: true, supportBigNumbers: true, decimalNumbers: true,
    });
    this.ready = false;
  }

  async q(sql, params = [], conn = this.pool) {
    const [rows] = await conn.query(sql, params);
    return rows;
  }

  async tx(fn) {
    for (let attempt = 1; ; attempt++) {
      const conn = await this.pool.getConnection();
      try {
        await conn.beginTransaction();
        const out = await fn((sql, p) => this.q(sql, p, conn));
        await conn.commit();
        return out;
      } catch (e) {
        await conn.rollback().catch(() => {});
        if ((e.code === 'ER_LOCK_DEADLOCK' || e.code === 'ER_LOCK_WAIT_TIMEOUT') && attempt < 4) continue;
        throw e;
      } finally {
        conn.release();
      }
    }
  }

  /** Uygulanmamış migration dosyalarını sırayla çalıştırır. */
  async migrate() {
    const conn = await this.pool.getConnection();
    try {
      const [[lock]] = await conn.query("SELECT GET_LOCK('parkur_migrate', 20) AS ok");
      if (!lock.ok) throw new Error('Migration kilidi alınamadı');
      await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(80) PRIMARY KEY, applied_at DATETIME NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
      const [rows] = await conn.query('SELECT name FROM schema_migrations');
      const done = new Set(rows.map((r) => r.name)), dir = path.join(__dirname, 'migrations'), applied = [];
      for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
        if (done.has(f)) continue;
        for (const stmt of fs.readFileSync(path.join(dir, f), 'utf8').split(/;\s*(?:\r?\n|$)/)) {
          if (!stmt.trim()) continue;
          // Önceki açılış tam bu adımda kesildiyse sütun zaten eklenmiştir; tek ALTER ya bütünüyle uygulanır ya hiç
          await conn.query(stmt).catch((e) => { if (e.code !== 'ER_DUP_FIELDNAME') throw e; });
        }
        await conn.query('INSERT INTO schema_migrations VALUES (?, UTC_TIMESTAMP())', [f]);
        applied.push(f);
      }
      return applied;
    } finally {
      await conn.query("SELECT RELEASE_LOCK('parkur_migrate')").catch(() => {});
      conn.release();
    }
  }
  close() { return this.pool.end(); }
}

function configFromEnv(prefix = 'DB_') {
  const e = process.env, get = (k) => e[prefix + k];
  if (!get('NAME') || !get('USER')) return null;
  return { host: get('HOST') || 'localhost', port: Number(get('PORT')) || 3306, user: get('USER'), password: get('PASSWORD') || '', database: get('NAME') };
}

module.exports = { Db, UserError, configFromEnv };
