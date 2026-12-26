'use strict';
// Hatalar 14 gün saklanır. Aynı hata tek satırda sayılır; kişisel bilgi tutulmaz.
const crypto = require('crypto');
const MAX = 50, KEEP = 500, DAYS = 14;

const scrub = (s, n) => String(s ?? '').replace(/\p{C}/gu, ' ').replace(/https?:\/\/[^/\s)]+/g, '').replace(/[?#][^\s:)]*/g, '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(e-posta)').trim().slice(0, n);
/** Tarayıcı kimliğinden yalnızca ad, ana sürüm ve sistem. */
function browserOf(ua = '') {
  const b = /(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/.exec(ua.replace(/Chrome(?=.*(Edg|OPR|SamsungBrowser)\/)/, ''));
  const name = b ? { Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' }[b[1]] || b[1] : 'Bilinmeyen';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return `${name}${b ? ' ' + b[2] : ''}${os ? ', ' + os : ''}`;
}
class ErrorLog {
  constructor(now = Date.now) { Object.assign(this, { now, map: new Map(), buf: new Map(), db: null, sweptAt: 0, saving: null }); }
  add(side, text, where = '', browser = '') {
    const msg = scrub(text, 300), at = scrub(where, 160), key = side + msg + at;
    if (!msg) return;
    for (const m of [this.map, this.buf]) {
      const old = m.get(key);
      m.delete(key);
      m.set(key, { id: crypto.createHash('sha1').update(key).digest('hex'), side, text: msg, where: at, browser: (browser || old?.browser || '').slice(0, 60), n: (old?.n || 0) + 1, at: this.now() });
      if (m.size > MAX) m.delete(m.keys().next().value);
    }
  }
  /** Biriken hataları veritabanına ekler; tekrar görülen hata yeniden açılır. Burada console.error kullanılmaz, yoksa kendini besler. */
  async save() {
    if (this.saving) await this.saving.catch(() => {});
    if (!this.db?.ready) return;
    const part = this.buf, now = this.now();
    this.buf = new Map();
    this.saving = (async () => {
      if (part.size) await this.db.q('INSERT INTO errors (id, side, msg, loc, browser, n, first_at, last_at) VALUES ? ON DUPLICATE KEY UPDATE n = n + VALUES(n), last_at = VALUES(last_at), browser = VALUES(browser), done_at = NULL',
        [[...part.values()].map((e) => [e.id, e.side, e.text, e.where, e.browser, e.n, new Date(e.at), new Date(e.at)])]);
      if (now - this.sweptAt > 3600e3) {
        this.sweptAt = now;
        const [old] = await this.db.q('SELECT last_at FROM errors ORDER BY last_at DESC LIMIT 1 OFFSET ?', [KEEP]);
        await this.db.q('DELETE FROM errors WHERE last_at < ?', [new Date(Math.max(now - DAYS * 86400e3, old ? old.last_at.getTime() : 0))]);
      }
    })();
    try { await this.saving; } catch { for (const [k, e] of part) if (!this.buf.has(k)) this.buf.set(k, e); } finally { this.saving = null; }
  }
  /** Panel listesi; veritabanı yoksa bellektekiler. */
  async list() {
    await this.save();
    if (this.db?.ready) try {
      return (await this.db.q('SELECT * FROM errors ORDER BY done_at IS NOT NULL, last_at DESC LIMIT 100')).map((e) => ({ id: e.id, side: e.side, text: e.msg, where: e.loc, browser: e.browser, n: e.n, at: e.last_at.getTime(), first: e.first_at.getTime(), done: !!e.done_at }));
    } catch { /* bellektekiler gösterilir */ }
    return [...this.map.values()].reverse();
  }
  /** console.error ile yazılan sunucu hataları panelde de görünsün. */
  watchConsole() {
    const old = console.error;
    console.error = (...a) => {
      old(...a);
      const e = a.find((x) => x instanceof Error);
      this.add('sunucu', a.map((x) => (x instanceof Error ? x.message : typeof x === 'object' ? '' : x)).join(' '), e?.stack?.split('\n')[1] || '');
    };
  }
}
module.exports = { ErrorLog, browserOf };
