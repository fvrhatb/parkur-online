// Tarayıcıda oluşan hatalar yönetim panelinin Hatalar bölümüne gider (sayfa başına en çok 5).
const sent = new Set();
function report(text, where = '') {
  text = String(text || '').slice(0, 300);
  if (!text || sent.has(text) || sent.size >= 5 || /^(ResizeObserver|Script error)/.test(text)) return;
  sent.add(text);
  fetch('/api/error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, where: String(where).slice(0, 160) }), keepalive: true }).catch(() => {});
}
const at = (e) => e?.stack?.split('\n').find((l) => /\.js/.test(l))?.trim() || '';
addEventListener('error', (e) => report(e.message, e.filename ? `${e.filename}:${e.lineno}` : at(e.error)));
addEventListener('unhandledrejection', (e) => report(e.reason?.message || e.reason, at(e.reason)));
