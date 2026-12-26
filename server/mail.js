'use strict';
// Posta kutusu, hediyeler ve promosyon kodları. Ödeme her zaman defterdeki (wallet_tx) tekrar korumasıyla yapılır.
const crypto = require('crypto');
const { UserError } = require('./db');

const DAY = 86400e3, GIFT_MAX = 100_000, LIST_MAX = 200, USES_MAX = 100_000, MAX_COINS = 10_000_000;
const CODE = /^[A-Z0-9]{4,16}$/;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // birbirine benzeyen harf ve rakam yok
const line = (v, max) => String(v ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const whole = (v, min, max, what) => { if (!Number.isInteger(v) || v < min || v > max) throw new UserError(`${what} ${min.toLocaleString('tr')} ile ${max.toLocaleString('tr')} arasında tam sayı olmalı.`); return v; };

class Mail {
  constructor({ db, S, now = Date.now }) { Object.assign(this, { db, S, now }); }

  /** Hediyenin geçerliliği; yetkiye bağlı parçalar gönderilemez. */
  gift({ coins = 0, item = null }) {
    whole(coins, 0, GIFT_MAX, 'Hediye coini');
    if (item) { const it = typeof item === 'string' && Object.hasOwn(this.S.ITEM, item) ? this.S.ITEM[item] : null; if (!it || it.rank) throw new UserError('Bu parça hediye edilemez.'); }
    return { coins, item: item || null };
  }

  // ---- Yetkili tarafı (verilen işlem içinde) ----
  /** p: { to: 'all' | [üye no], title, body, coins, item, days }. { id, users } döner; herkese gidende users null. */
  async send(q, byId, p) {
    const title = line(p.title, 60), body = para(p.body, 600), { coins, item } = this.gift(p), at = new Date(this.now()), days = whole(p.days ?? 30, 1, 90, 'Gün');
    if (title.length < 3) throw new UserError('Mektuba bir başlık yaz.');
    if (body.length < 3) throw new UserError('Mektubu yaz.');
    let users = null, people;
    if (p.to === 'all') [{ n: people }] = await q('SELECT COUNT(*) AS n FROM users WHERE nick IS NOT NULL');
    else {
      const ids = Array.isArray(p.to) ? [...new Set(p.to)] : [];
      if (!ids.length || ids.some((x) => !Number.isInteger(x) || x <= 0)) throw new UserError('En az bir kişi seç.');
      if (ids.length > LIST_MAX) throw new UserError(`Tek seferde en çok ${LIST_MAX} kişi seçilebilir.`);
      users = (await q('SELECT id FROM users WHERE id IN (?) AND nick IS NOT NULL', [ids])).map((r) => r.id);
      if (users.length !== ids.length) throw new UserError('Seçilenlerden biri artık üye değil.');
      people = users.length;
    }
    const r = await q('INSERT INTO mails (audience, title, body, coins, item, people, by_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [users ? (people === 1 ? 'one' : 'list') : 'all', title, body, coins, item, people, byId, at, new Date(this.now() + days * DAY)]);
    if (users) await q('INSERT INTO mail_to (mail_id, user_id) VALUES ?', [users.map((u) => [r.insertId, u])]);
    return { id: r.insertId, title, users, people, coins, item };
  }
  /** Alınmamış hediyeyi ve mektubu geri çeker. byId verilirse yalnızca kendi gönderdiği. */
  async revoke(q, id, byId = null) {
    const [m] = await q('SELECT * FROM mails WHERE id = ? FOR UPDATE', [Number.isInteger(id) ? id : 0]);
    if (!m) throw new UserError('Mektup bulunamadı.', 404);
    if (byId !== null && m.by_id !== byId) throw new UserError('Yalnızca kendi gönderdiğin mektubu geri çekebilirsin.', 403);
    if (m.revoked_at) throw new UserError('Bu mektup zaten geri çekilmiş.');
    await q('UPDATE mails SET revoked_at = ? WHERE id = ?', [new Date(this.now()), id]);
    return m;
  }
  /** Son 50 mektup; kaç kişi okudu, kaç kişi aldı. */
  async list({ all, byId }) {
    const rows = await this.db.q(`SELECT m.*, b.nick AS by_nick, b.tag AS by_tag, (SELECT COUNT(*) FROM mail_to t WHERE t.mail_id = m.id AND t.read_at IS NOT NULL) AS seen,
        (SELECT COUNT(*) FROM mail_to t WHERE t.mail_id = m.id AND t.claimed_at IS NOT NULL) AS claimed,
        IF(m.audience = 'one', (SELECT CONCAT(u.nick, '#', u.tag) FROM mail_to t JOIN users u ON u.id = t.user_id WHERE t.mail_id = m.id LIMIT 1), NULL) AS who
      FROM mails m LEFT JOIN users b ON b.id = m.by_id ${all ? '' : 'WHERE m.by_id = ?'} ORDER BY m.id DESC LIMIT 50`, [byId]);
    const now = this.now();
    return rows.map((m) => ({ ...m, state: m.revoked_at ? 'revoked' : m.expires_at.getTime() <= now ? 'expired' : 'live' }));
  }

  async createCode(q, byId, p) {
    const { coins, item } = this.gift(p), max = whole(p.max, 1, USES_MAX, 'Kullanım sınırı'), days = whole(p.days, 1, 365, 'Gün'), at = new Date(this.now());
    if (!coins && !item) throw new UserError('Koda bir hediye seç.');
    const code = p.code ? String(p.code).trim().toUpperCase() : Array.from({ length: 8 }, () => ABC[crypto.randomInt(ABC.length)]).join('');
    if (!CODE.test(code)) throw new UserError('Kod 4 ile 16 arası harf ve rakamdan oluşmalı. Türkçe harf kullanma.');
    try {
      await q('INSERT INTO codes (code, coins, item, max_uses, by_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [code, coins, item, max, byId, at, new Date(this.now() + days * DAY)]);
    } catch (e) { if (e.code === 'ER_DUP_ENTRY') throw new UserError('Bu kod daha önce kullanılmış, başka bir tane yaz.'); throw e; }
    return { code, coins, item, max };
  }
  async closeCode(q, id) {
    const [c] = await q('SELECT * FROM codes WHERE id = ? FOR UPDATE', [Number.isInteger(id) ? id : 0]);
    if (!c) throw new UserError('Kod bulunamadı.', 404);
    if (c.closed_at) throw new UserError('Bu kod zaten kapalı.');
    await q('UPDATE codes SET closed_at = ? WHERE id = ?', [new Date(this.now()), id]);
    return c;
  }
  async codes() {
    const now = this.now();
    return (await this.db.q('SELECT c.*, b.nick AS by_nick, b.tag AS by_tag FROM codes c LEFT JOIN users b ON b.id = c.by_id ORDER BY c.id DESC LIMIT 100'))
      .map((c) => ({ ...c, state: c.closed_at ? 'closed' : c.expires_at.getTime() <= now ? 'expired' : c.used >= c.max_uses ? 'full' : 'live' }));
  }

  // ---- Oyuncu tarafı ----
  /** Üyenin görebildiği mektuplar: kendine yazılanlar ve üyeyken herkese gidenler. */
  get where() {
    return `FROM mails m JOIN users u ON u.id = ? LEFT JOIN mail_to t ON t.mail_id = m.id AND t.user_id = u.id
      WHERE m.expires_at > ? AND t.hidden_at IS NULL AND (m.revoked_at IS NULL OR t.claimed_at IS NOT NULL) AND (t.mail_id IS NOT NULL OR (m.audience = 'all' AND m.created_at >= u.created_at))`;
  }
  async inbox(id) {
    const rows = await this.db.q(`SELECT m.id, m.title, m.body, m.coins, m.item, m.created_at AS at, m.expires_at AS until, t.read_at, t.claimed_at ${this.where} ORDER BY m.id DESC LIMIT 50`, [id, new Date(this.now())]);
    return rows.map(({ read_at: r, claimed_at: c, ...m }) => ({ ...m, read: !!r, claimed: !!c }));
  }
  /** Okunmamış mektup ya da alınmamış hediye sayısı. */
  async waiting(id) {
    const [{ n }] = await this.db.q(`SELECT COUNT(*) AS n ${this.where} AND (t.read_at IS NULL OR (t.claimed_at IS NULL AND (m.coins > 0 OR m.item IS NOT NULL)))`, [id, new Date(this.now())]);
    return n;
  }
  /** Mektubu üye için kilitler; ulaşamıyorsa hata verir. */
  async mine(q, id, mailId) {
    const [m] = await q(`SELECT m.*, t.claimed_at ${this.where} AND m.id = ? LOCK IN SHARE MODE`, [id, new Date(this.now()), Number.isInteger(mailId) ? mailId : 0]);
    if (!m) throw new UserError('Bu mektup artık yok.', 404);
    return m;
  }
  /** Ekrana gelen mektupların hepsi okundu sayılır. */
  async read(id) {
    const at = new Date(this.now());
    await this.db.q(`INSERT INTO mail_to (mail_id, user_id, read_at) SELECT m.id, u.id, ? ${this.where} AND t.read_at IS NULL ON DUPLICATE KEY UPDATE read_at = COALESCE(mail_to.read_at, VALUES(read_at))`, [at, id, at]);
  }
  async hide(id, mailId) {
    await this.db.tx(async (q) => {
      const m = await this.mine(q, id, mailId), at = new Date(this.now());
      if ((m.coins || m.item) && !m.claimed_at) throw new UserError('Önce hediyeni al.');
      await q('INSERT INTO mail_to (mail_id, user_id, read_at, hidden_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE hidden_at = VALUES(hidden_at)', [mailId, id, at, at]);
    });
  }
  /** Hediyeyi üyeye yazar; aynı kaynak ikinci kez ödenmez. */
  async pay(q, u, { coins, item }, source, ref) {
    const at = new Date(this.now());
    if (u.coins + coins > MAX_COINS) throw new UserError('Coin bakiyen üst sınırda, önce biraz harca.');
    if (coins) {
      const r = await q('INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, ?, ?, ?)', [u.id, coins, source, String(ref), at]);
      if (!r.affectedRows) throw new UserError('Bu hediyeyi zaten aldın.');
      await q('UPDATE users SET coins = coins + ? WHERE id = ?', [coins, u.id]);
    }
    const had = item ? !(await q('INSERT IGNORE INTO inventory VALUES (?, ?, ?, ?)', [u.id, item, source, at])).affectedRows : false;
    return { coins, item, had };
  }
  /** Kurucu dışındaki yetkili, kendi gönderdiği hediyeyi alamaz. */
  own(u, m) { if (m.by_id === u.id && u.role !== 'owner') throw new UserError('Kendi hazırladığın hediyeyi alamazsın.', 403); }
  claim(id, mailId) {
    return this.db.tx(async (q) => {
      const [u] = await q('SELECT id, coins, role FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      const m = await this.mine(q, id, mailId), at = new Date(this.now());
      if (!m.coins && !m.item) throw new UserError('Bu mektupta hediye yok.');
      if (m.claimed_at) throw new UserError('Bu hediyeyi zaten aldın.');
      this.own(u, m);
      await q('INSERT INTO mail_to (mail_id, user_id, read_at, claimed_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE claimed_at = VALUES(claimed_at), read_at = COALESCE(mail_to.read_at, VALUES(read_at))', [mailId, id, at, at]);
      return this.pay(q, u, m, 'mail', mailId);
    });
  }
  redeem(id, raw) {
    const code = String(raw ?? '').replace(/\s/g, '').toUpperCase();
    return this.db.tx(async (q) => {
      const [u] = await q('SELECT id, coins, role FROM users WHERE id = ? FOR UPDATE', [id]);
      if (!u) throw new UserError('Üye bulunamadı.', 404);
      const [c] = CODE.test(code) ? await q('SELECT * FROM codes WHERE code = ? FOR UPDATE', [code]) : [];
      if (!c || c.closed_at) throw new UserError('Böyle bir kod yok.', 404);
      const [had] = await q('SELECT 1 FROM code_uses WHERE code_id = ? AND user_id = ?', [c.id, id]);
      if (had) throw new UserError('Bu kodu zaten kullandın.');
      if (c.expires_at.getTime() <= this.now()) throw new UserError('Bu kodun süresi dolmuş.');
      if (c.used >= c.max_uses) throw new UserError('Bu kodun hakkı bitmiş.');
      this.own(u, c);
      await q('INSERT INTO code_uses VALUES (?, ?, ?)', [c.id, id, new Date(this.now())]);
      await q('UPDATE codes SET used = used + 1 WHERE id = ?', [c.id]);
      return this.pay(q, u, c, 'code', c.id);
    });
  }
}
module.exports = { Mail, GIFT_MAX, LIST_MAX };
