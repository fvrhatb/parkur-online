'use strict';
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { UserError } = require('./db');

const COOKIE = 'parkur_s';
const { isBanned, banView, readPerms } = require('./admin');
const SESSION_MS = 30 * 86400e3;
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

function readCookie(header) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) {
      const v = part.slice(i + 1).trim();
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}

/** Gmail'de nokta ve + eki aynı hesabı gösterir. */
function normalEmail(e) {
  const [name, host] = String(e || '').trim().toLowerCase().split('@');
  if (!name || !host) return null;
  return host === 'gmail.com' ? `${name.split('+')[0].replace(/\./g, '')}@${host}` : `${name}@${host}`;
}

// Uygulamaya giriş kodu: tek kullanımlık, birkaç dakikalık, yalnızca bellekte.
// Kod, isteyen uygulamanın gizli anahtarına bağlıdır; ele geçse bile tek başına işe yaramaz.
const CODE_MS = 3 * 60000, LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DAY = /^\d{4}-\d\d-\d\d$/;
class AppCodes {
  constructor(now) { this.now = now; this.map = new Map(); }
  make(userId, key, days) {
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) throw new UserError('Bu bağlantı geçersiz. Uygulamadan yeniden dene.');
    const now = this.now();
    for (const [k, v] of this.map) if (v.end <= now || v.userId === userId) this.map.delete(k);
    if (this.map.size > 5000) throw new UserError('Şu an çok yoğun, birazdan tekrar dene.', 503);
    const code = Array.from({ length: 8 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
    const day = (d) => (typeof d === 'string' && DAY.test(d) ? d : null);
    this.map.set(hash(code), { userId, key, end: now + CODE_MS, days: { first: day(days?.first), last: day(days?.last) } });
    return code;
  }
  use(code, secret) {
    const k = hash(String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)), c = this.map.get(k);
    if (!c || c.end <= this.now() || typeof secret !== 'string' || hash(secret.slice(0, 100)) !== c.key) throw new UserError('Kod yanlış ya da süresi doldu. Yeniden "Giriş yap"a bas.', 401);
    this.map.delete(k);
    return c;
  }
}

class Auth {
  constructor({ db, clientId, ownerEmail = '', local = false, now = Date.now, google = new OAuth2Client() }) {
    this.codes = new AppCodes(now);
    this.local = local && !clientId;   // Google ayarlanınca yerel hesap kapanır
    Object.assign(this, { db, clientId, ownerEmail: normalEmail(ownerEmail), now, google });
  }

  /** Jetonu doğrular, { sub, owner } döndürür. E-posta yalnızca burada karşılaştırılır, saklanmaz. */
  async verifyGoogle(credential) {
    if (!this.clientId) throw new UserError('Google girişi henüz ayarlanmadı.', 503);
    if (typeof credential !== 'string' || credential.length > 4096) throw new UserError('Geçersiz giriş.', 401);
    try {
      const ticket = await this.google.verifyIdToken({ idToken: credential, audience: this.clientId });
      const { sub, email, email_verified: verified } = ticket.getPayload();
      if (!sub) throw new Error('sub yok');
      return { sub, owner: !!this.ownerEmail && verified === true && normalEmail(email) === this.ownerEmail };
    } catch (e) {
      console.warn('[giriş] jeton reddedildi:', String(e.message).slice(0, 80));
      throw new UserError('Google girişi doğrulanamadı. Tekrar dene.', 401);
    }
  }

  /** Üyeyi bulur ya da oluşturur, yeni oturum anahtarı döndürür. */
  async login(sub, owner = false) {
    const now = new Date(this.now());
    await this.db.q(
      'INSERT INTO users (google_sub, color, created_at, seen_at) VALUES (?, 0, ?, ?) ON DUPLICATE KEY UPDATE seen_at = VALUES(seen_at)',
      [sub, now, now],
    );
    const [u] = await this.db.q('SELECT id FROM users WHERE google_sub = ?', [sub]);
    let demoted = [];              // sahipliği yeni devredilen hesaplar
    if (owner) {
      await this.db.tx(async (q) => {
        demoted = (await q("SELECT id FROM users WHERE role = 'owner' AND id <> ? FOR UPDATE", [u.id])).map((r) => r.id);
        await q("UPDATE users SET role = NULL, perms = NULL, coin_limit = NULL WHERE role = 'owner' AND id <> ?", [u.id]);
        await q("UPDATE users SET role = 'owner', banned_until = NULL, ban_reason = NULL, banned_by = NULL WHERE id = ?", [u.id]);
      });
    }
    return { token: await this.issue(u.id), userId: u.id, demoted };
  }
  /** Google kurmadan üyelik: hesap, tarayıcının ürettiği gizli anahtara bağlıdır. Boş kurulumda ilk giren ana yönetici olur. */
  async loginLocal(key) {
    if (!this.local) throw new UserError('Bulunamadı.', 404);
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) throw new UserError('Yerel hesap anahtarı geçersiz.');
    const [{ n }] = await this.db.q('SELECT COUNT(*) AS n FROM users');
    return this.login('yerel-' + hash(key).slice(0, 48), Number(n) === 0);
  }
  /** Üye için yeni oturum açar. */
  async issue(userId) {
    const token = crypto.randomBytes(32).toString('base64url'), now = this.now();
    await this.db.q('INSERT INTO sessions VALUES (?, ?, ?)', [hash(token), userId, new Date(now + SESSION_MS)]);
    this.db.q('DELETE FROM sessions WHERE expires_at < ?', [new Date(now)]).catch(() => {});
    return token;
  }

  /** { userId, role, ban } ya da null. Yasaklı üyede ban dolu, role boştur. */
  async session(cookieHeader) {
    const token = readCookie(cookieHeader);
    if (!token) return null;
    const [s] = await this.db.q('SELECT u.id, u.role, u.perms, u.banned_until, u.ban_reason FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', [hash(token), new Date(this.now())]);
    if (!s) return null;
    const ban = isBanned(s, this.now()) ? banView(s) : null;
    return { userId: s.id, role: ban ? null : s.role, extra: readPerms(s.perms), ban };
  }
  async userId(cookieHeader) {
    const s = await this.session(cookieHeader);
    return s ? s.userId : null;
  }

  async logout(cookieHeader) {
    const token = readCookie(cookieHeader);
    if (token) await this.db.q('DELETE FROM sessions WHERE token_hash = ?', [hash(token)]);
  }

  setCookie(req, res, token) {
    res.cookie(COOKIE, token || '', {
      httpOnly: true, sameSite: 'lax', path: '/', secure: req.secure,
      ...(token ? { maxAge: SESSION_MS } : { expires: new Date(0) }),
    });
  }
}
module.exports = { Auth, readCookie, COOKIE };
