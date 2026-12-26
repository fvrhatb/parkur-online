'use strict';
// Süreç hataları ve düzgün kapanış.
const BURST = 5, WINDOW_MS = 60000, LIMIT_MS = 12000;

/** begin: hemen, finish: bekleyen işler. İkisi de en çok bir kez çalışır. */
function onShutdown({ begin, finish }) {
  let going = false;
  const stop = async (code, why = 'hata') => {
    if (going) return;
    going = true;
    console.log(`[kapanış] ${new Date().toISOString()} ${why}, ${Math.round(process.uptime())} sn çalıştı, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    setTimeout(() => process.exit(code), LIMIT_MS).unref();
    try { begin(); await finish(); } catch (e) { console.error('[kapanış]', e); }
    process.exit(code);
  };
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => stop(0, sig));
  process.on('message', (msg) => { if (msg === 'shutdown') stop(0, 'kapat iletisi'); });

  // Tek bir hata bütün odaları kapatmasın. Hatalar art arda gelirse süreç temiz başlasın.
  let seen = [];
  const caught = (what) => (e) => {
    console.error(`[${what}]`, e);
    const now = Date.now();
    seen = [...seen.filter((t) => now - t < WINDOW_MS), now];
    if (seen.length >= BURST) stop(1);
  };
  process.on('uncaughtException', caught('beklenmeyen hata'));
  process.on('unhandledRejection', caught('yakalanmayan söz'));
}
module.exports = { onShutdown };
