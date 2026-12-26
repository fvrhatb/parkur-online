'use strict';
const { UserError } = require('./db');

/** Çevrimiçi üyeler: userId -> bağlı soketler. */
class Presence {
  constructor() { this.map = new Map(); }
  add(id, socket) { if (!this.map.has(id)) this.map.set(id, new Set()); this.map.get(id).add(socket); }
  remove(id, socket) { const s = this.map.get(id); if (s) { s.delete(socket); if (!s.size) this.map.delete(id); } }
  sockets(id) { return [...(this.map.get(id) || [])]; }
  emit(id, ev, data) { for (const s of this.sockets(id)) s.emit(ev, data); }
  status(id) {
    const s = this.sockets(id);
    return !s.length ? 'offline' : s.some((x) => x.data.inRoom) ? 'playing' : 'online';
  }
}

const HELLO_MS = 10 * 60e3, FRESH_MS = 60e3;
/** "Arkadaşın oyuna girdi" haberi. Yalnızca oyunu gerçekten açınca, üye başına 10 dakikada bir gider. */
class Hello {
  /** friends(id): karşılıklı arkadaşların kimlikleri. hidden(id): haber verilmesini istemiyor mu */
  constructor({ presence, friends, hidden, now = Date.now }) { Object.assign(this, { presence, friends, hidden, now, last: new Map(), gone: new Map() }); }
  left(id) { this.gone.set(id, this.now()); }
  async came(id, nick) {
    const now = this.now(), late = (m, ms) => now - (m.get(id) ?? -Infinity) >= ms;
    // Sayfa yenileme ve kısa kopma sayılmaz
    if (!late(this.last, HELLO_MS) || !late(this.gone, FRESH_MS)) return 0;
    this.last.set(id, now);
    if (this.last.size > 5000) for (const m of [this.last, this.gone]) for (const [k, t] of m) if (now - t > HELLO_MS) m.delete(k);
    if (await this.hidden(id)) return 0;
    let n = 0;
    for (const f of await this.friends(id)) if (this.presence.status(f) !== 'offline') { this.presence.emit(f, 'friendOn', { nick }); n++; }
    return n;
  }
}

class Friends {
  constructor({ db, S, presence, now = Date.now }) { Object.assign(this, { db, S, presence, now }); }

  async list(id) {
    const rows = await this.db.q(`
      SELECT u.id, u.nick, u.tag, u.crowns, f.status, 'out' AS dir FROM friendships f JOIN users u ON u.id = f.other_id WHERE f.user_id = ?
      UNION ALL
      SELECT u.id, u.nick, u.tag, u.crowns, f.status, 'in' FROM friendships f JOIN users u ON u.id = f.user_id WHERE f.other_id = ? AND f.status = 'pending'`, [id, id]);
    const out = { friends: [], incoming: [], outgoing: [], blocked: [] };
    for (const r of rows) {
      const p = { id: r.id, nick: r.nick, tag: r.tag, level: this.S.levelOf(r.crowns) };
      if (r.status === 'friend') out.friends.push({ ...p, status: this.presence.status(r.id) });
      else if (r.status === 'blocked') out.blocked.push(p);
      else (r.dir === 'in' ? out.incoming : out.outgoing).push(p);
    }
    const order = { online: 0, playing: 1, offline: 2 };
    out.friends.sort((a, b) => order[a.status] - order[b.status] || a.nick.localeCompare(b.nick, 'tr'));
    return out;
  }

  /** Karşılıklı arkadaşlar: iki yönde de 'friend' olanlar; engelleyen zaten listede kalmaz. */
  async ids(id) { return (await this.db.q("SELECT a.other_id AS id FROM friendships a JOIN friendships b ON b.user_id = a.other_id AND b.other_id = a.user_id AND b.status = 'friend' WHERE a.user_id = ? AND a.status = 'friend'", [id])).map((r) => r.id); }
  /** Girişinin haber verilmesini istemiyor: ayarı kapalı ya da gizli gezen yetkili. */
  async shy(id) {
    const [u] = await this.db.q('SELECT u.incognito, p.data FROM users u LEFT JOIN user_prefs p ON p.user_id = u.id WHERE u.id = ?', [id]);
    if (!u || u.incognito) return true;
    try { return (typeof u.data === 'string' ? JSON.parse(u.data) : u.data)?.hello === false; } catch { return false; }
  }

  async byTag(text) {
    const m = /^\s*(.+?)\s*#\s*(\d{4})\s*$/.exec(String(text || ''));
    if (!m) throw new UserError('Takma ad#1234 biçiminde yaz.');
    const [u] = await this.db.q('SELECT id FROM users WHERE nick = ? AND tag = ?', [m[1].slice(0, 40), m[2]]);
    if (!u) throw new UserError('Böyle bir oyuncu bulunamadı.', 404);
    return u.id;
  }

  /** İki üyenin satırlarını sabit sırayla kilitler. */
  pair(a, b, fn) {
    if (!Number.isInteger(b) || b <= 0) throw new UserError('Geçersiz oyuncu.');
    if (a === b) throw new UserError('Kendini ekleyemezsin.');
    return this.db.tx(async (q) => {
      const users = await q('SELECT id FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE', [a, b]);
      if (users.length < 2) throw new UserError('Böyle bir oyuncu bulunamadı.', 404);
      const rows = await q('SELECT user_id, status FROM friendships WHERE (user_id = ? AND other_id = ?) OR (user_id = ? AND other_id = ?)', [a, b, b, a]);
      const st = (id) => (rows.find((r) => r.user_id === id) || {}).status;
      return fn(q, st(a), st(b));
    });
  }
  put(q, a, b, status) { return q('REPLACE INTO friendships VALUES (?, ?, ?, ?)', [a, b, status, new Date(this.now())]); }
  async room(q, id) {
    const [{ n }] = await q("SELECT COUNT(*) AS n FROM friendships WHERE user_id = ? AND status IN ('friend', 'pending')", [id]);
    if (n >= this.S.MAX_FRIENDS) throw new UserError(`En fazla ${this.S.MAX_FRIENDS} arkadaş eklenebilir.`);
  }

  async request(a, b) {
    const r = await this.pair(a, b, async (q, mine, theirs) => {
      if (mine === 'friend') throw new UserError('Zaten arkadaşsınız.');
      if (mine === 'blocked') throw new UserError('Önce engeli kaldır.');
      // Karşı taraf engellediyse bunu belli etme
      if (theirs === 'blocked') return 'silent';
      if (mine === 'pending') throw new UserError('İstek zaten gönderildi.');
      await this.room(q, a);
      if (theirs === 'pending') {
        await this.put(q, a, b, 'friend'); await this.put(q, b, a, 'friend');
        return 'friend';
      }
      await this.put(q, a, b, 'pending');
      return 'pending';
    });
    if (r !== 'silent') this.presence.emit(b, 'social', { kind: r === 'friend' ? 'accepted' : 'request' });
    return r === 'friend' ? 'friend' : 'pending';
  }
  async accept(a, b) {
    await this.pair(a, b, async (q, mine, theirs) => {
      if (theirs !== 'pending') throw new UserError('Bu istek artık yok.', 404);
      await this.room(q, a);
      await this.put(q, a, b, 'friend'); await this.put(q, b, a, 'friend');
    });
    this.presence.emit(b, 'social', { kind: 'accepted' });
  }
  /** Arkadaşlığı, gelen ya da giden isteği veya engeli kaldırır. */
  async remove(a, b) {
    await this.pair(a, b, async (q, mine, theirs) => {
      await q('DELETE FROM friendships WHERE user_id = ? AND other_id = ?', [a, b]);
      if (theirs !== 'blocked') await q('DELETE FROM friendships WHERE user_id = ? AND other_id = ?', [b, a]);
    });
    this.presence.emit(b, 'social', { kind: 'changed' });
  }
  async block(a, b) {
    await this.pair(a, b, async (q, mine, theirs) => {
      if (theirs && theirs !== 'blocked') await q('DELETE FROM friendships WHERE user_id = ? AND other_id = ?', [b, a]);
      await this.put(q, a, b, 'blocked');
    });
    this.onBlock?.(a, b);
    this.presence.emit(b, 'social', { kind: 'changed' });
  }
  /** Aralarında, hangi yönde olursa olsun, engel bulunan üyeler. */
  async blocks(id, others) {
    if (!others.length) return [];
    const r = await this.db.q("SELECT user_id, other_id FROM friendships WHERE status = 'blocked' AND ((user_id = ? AND other_id IN (?)) OR (other_id = ? AND user_id IN (?)))", [id, others, id, others]);
    return r.map((x) => (x.user_id === id ? x.other_id : x.user_id));
  }
  async areFriends(a, b) {
    const r = await this.db.q("SELECT 1 FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'friend'", [a, b]);
    return r.length > 0;
  }
}
module.exports = { Presence, Hello, Friends };
