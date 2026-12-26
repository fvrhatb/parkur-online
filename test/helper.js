// Veritabanı testleri aynı boş veritabanını kullanır; dosyalar kilitle sıraya girer.
const assert = require('node:assert');
const { loadEnv } = require('../server/env');
const { Db, configFromEnv } = require('../server/db');
loadEnv();
const cfg = configFromEnv('TEST_DB_');

const load = async () => ({
  ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
  ...(await import('../shared/obstacles.js')), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')),
  ...(await import('../shared/cosmetics.js')), ...(await import('../shared/progression.js')),
  ...(await import('../shared/growth.js')), ...(await import('../shared/seasons.js')), ...(await import('../shared/league.js')), ...(await import('../shared/clubs.js')), ...(await import('../shared/staff.js')), ...(await import('../shared/trials.js')), ...(await import('../shared/plan.js')), ...(await import('../shared/prefs.js')),
});
async function openDb(t) {
  assert.match(cfg.database, /_test$/, 'Güvenlik: test veritabanının adı _test ile bitmeli');
  const db = new Db(cfg), lock = await db.pool.getConnection();
  const [[got]] = await lock.query("SELECT GET_LOCK('parkur_test', 60) AS ok");
  assert.equal(got.ok, 1);
  t.after(async () => { await lock.query("SELECT RELEASE_LOCK('parkur_test')"); lock.release(); await db.close(); });
  await db.migrate();
  assert.deepEqual(await db.migrate(), [], 'ikinci kez uygulanmaz');
  for (const tb of ['feedback', 'schedule', 'errors', 'mails', 'codes', 'users', 'clubs', 'admin_log', 'settings', 'reports', 'daily_stats', 'tournaments']) await db.q('DELETE FROM ' + tb);
  return db;
}
module.exports = { cfg, load, openDb };
